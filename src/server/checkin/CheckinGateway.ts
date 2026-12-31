import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { OperatorAuthService } from "@/server/auth/OperatorAuthService";
import {
  getOperatorPermissions,
  resolveOperatorRole,
} from "@/server/auth/OperatorRoles";
import { SessionTokenService } from "@/server/auth/SessionTokenService";
import { ServerEnvConfig } from "@/server/config/env";
import {
  ConfigurationError,
  PayloadTooLargeError,
  RateLimitError,
  RegistrationHttpError,
  ValidationError,
} from "@/server/registration/errors";
import { RateLimiter } from "@/server/registration/RateLimiter";
import { RegistrationRepository } from "@/server/registration/repositories/RegistrationRepository";
import { assertTrustedOrigin } from "@/server/security/requestGuards";
import type {
  BatchCheckinMemberResult,
  CheckinApiResponse,
  CheckinOperatorSession,
  CheckinOverviewResponse,
  CheckinSource,
} from "@/types/checkin";
import {
  InvalidQrTokenError,
  QrTokenService,
  normalizeCodePrefix,
} from "./QrTokenService";

const MAX_AUTH_BODY_BYTES = 4 * 1024;
const MAX_CHECKIN_BODY_BYTES = 8 * 1024;

const NO_STORE_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
  "X-Content-Type-Options": "nosniff",
};

const CheckinSourceEnum = z.enum([
  "qr_url",
  "qr_camera",
  "qr_legacy",
  "manual_code",
  "manual_button",
]);

const CheckinPostSchema = z.union([
  z.object({
    input: z.string().trim().min(1, "Pass token or code is required.").max(1024),
    source: CheckinSourceEnum.optional(),
    mode: z.enum(["verify", "commit"]).optional(),
  }),
  z.object({
    memberCodes: z
      .array(z.string().trim().min(1).max(32))
      .min(1, "Select at least one member to check in.")
      .max(3, "You can check in at most 3 members per team at once."),
    source: CheckinSourceEnum.optional(),
  }),
]);

const LookupQuerySchema = z
  .string()
  .trim()
  .min(1, "Enter a team number, pass code, name, or email.")
  .max(80, "Search query is too long.")
  .refine((val) => /^\d{1,6}$/.test(val) || val.length >= 2, {
    message: "Enter a team number (e.g. 0006) or at least 2 characters.",
  });

export class CheckinGateway {
  private readonly authService: OperatorAuthService;
  private readonly sessionService: SessionTokenService;
  private readonly qrService: QrTokenService;
  private readonly repository: RegistrationRepository;
  private readonly loginIpLimiter: RateLimiter;
  private readonly loginUserLimiter: RateLimiter;
  private readonly checkinSessionLimiter: RateLimiter;
  private readonly lookupSessionLimiter: RateLimiter;

  public constructor() {
    this.authService = new OperatorAuthService();
    this.sessionService = new SessionTokenService();
    this.qrService = new QrTokenService();
    this.repository = new RegistrationRepository();
    this.loginIpLimiter = new RateLimiter({
      maxRequests: 5,
      windowMs: 15 * 60 * 1000,
    });
    this.loginUserLimiter = new RateLimiter({
      maxRequests: 5,
      windowMs: 15 * 60 * 1000,
    });
    this.checkinSessionLimiter = new RateLimiter({
      maxRequests: 60,
      windowMs: 60 * 1000,
    });
    this.lookupSessionLimiter = new RateLimiter({
      maxRequests: 180,
      windowMs: 60 * 1000,
    });
  }

  public async handleLoginPost(request: NextRequest): Promise<Response> {
    try {
      assertTrustedOrigin(request);
      this.assertJsonRequest(request, MAX_AUTH_BODY_BYTES);
      const clientIp = this.extractClientIp(request);

      const ipCheck = this.loginIpLimiter.checkAndRecord(`login-ip:${clientIp}`);
      if (!ipCheck.allowed) {
        throw new RateLimitError(ipCheck.retryAfterSeconds);
      }

      const raw = await this.parseJsonBody(request, MAX_AUTH_BODY_BYTES);
      const creds = this.authService.validateLoginPayload(raw);
      if (!creds) {
        return this.jsonWithNoStore(
          {
            ok: false,
            code: "VALIDATION_ERROR",
            message: "Enter both username and password.",
          },
          400
        );
      }

      const userCheck = this.loginUserLimiter.checkAndRecord(
        `login-user:${creds.username}`
      );
      if (!userCheck.allowed) {
        throw new RateLimitError(userCheck.retryAfterSeconds);
      }

      const operator = await this.authService.verifyCredentials(creds);
      if (!operator) {
        return this.jsonWithNoStore(
          {
            ok: false,
            code: "INVALID_CREDENTIALS",
            message: "Invalid operator username or password.",
          },
          401
        );
      }

      const issued = this.sessionService.issueSessionToken(operator);
      const cookieStore = await cookies();
      cookieStore.set(issued.cookieName, issued.token, {
        httpOnly: true,
        sameSite: "lax",
        secure: this.isHttpsRequest(request),
        path: "/",
        maxAge: issued.ttlSeconds,
        expires: new Date(Date.now() + issued.ttlSeconds * 1000),
      });

      const rawNext =
        raw && typeof raw === "object" && !Array.isArray(raw)
          ? (raw as { readonly next?: unknown }).next
          : undefined;
      const redirectTo = SessionTokenService.sanitizeNextPath(rawNext);

      return this.jsonWithNoStore(
        {
          ok: true,
          operator: {
            username: operator.username,
            displayName: operator.displayName,
            role: operator.role,
            permissions: getOperatorPermissions(operator.role),
          },
          redirectTo,
        },
        200
      );
    } catch (error) {
      return this.toErrorResponse(error);
    }
  }

  public async handleLogoutPost(request: NextRequest): Promise<Response> {
    try {
      assertTrustedOrigin(request);
      const cookieName = ServerEnvConfig.getSessionCookieName();
      if (cookieName) {
        const cookieStore = await cookies();
        cookieStore.set(cookieName, "", {
          httpOnly: true,
          sameSite: "lax",
          secure: this.isHttpsRequest(request),
          path: "/",
          maxAge: 0,
        });
      }
      return this.jsonWithNoStore({ ok: true }, 200);
    } catch (error) {
      return this.toErrorResponse(error);
    }
  }

  public async handleCheckinGet(request: NextRequest): Promise<Response> {
    try {
      const secFetchSite = request.headers
        .get("sec-fetch-site")
        ?.trim()
        .toLowerCase();
      if (secFetchSite === "cross-site") {
        return this.jsonWithNoStore(
          {
            ok: false,
            code: "FORBIDDEN",
            message: "Cross-site requests are not permitted.",
          },
          403
        );
      }

      const session = await this.requireAuthenticatedSession();
      const role = resolveOperatorRole(session.sub, session.role);
      const perms = getOperatorPermissions(role);
      const rawQuery = request.nextUrl.searchParams.get("q");
      const mode = request.nextUrl.searchParams.get("mode");

      if (mode === "reports") {
        if (!perms.canViewReports) {
          return this.jsonWithNoStore(
            {
              ok: false,
              code: "FORBIDDEN",
              message: "This account does not have access to reports.",
            },
            403
          );
        }
        this.enforceSessionLookupLimit(session);
        if (!this.repository.isConfigured()) {
          throw new ConfigurationError(
            "Database storage is not configured on the server."
          );
        }
        const [exportSummary, attendanceSummary] = await Promise.all([
          perms.canExportRegistrations
            ? this.repository.getRegistrationExportSummary()
            : Promise.resolve(undefined),
          perms.canExportAttendance
            ? this.repository.getAttendanceReportSummary()
            : Promise.resolve(undefined),
        ]);
        const reportBody: CheckinOverviewResponse = {
          ok: true,
          ...(exportSummary ? { exportSummary } : {}),
          ...(attendanceSummary ? { attendanceSummary } : {}),
        };
        return this.jsonWithNoStore(reportBody, 200);
      }

      if (
        !perms.canViewDesk &&
        !perms.canViewOwnActivity &&
        !perms.canViewAllActivity
      ) {
        return this.jsonWithNoStore(
          {
            ok: false,
            code: "FORBIDDEN",
            message: "This account does not have access to the check-in desk.",
          },
          403
        );
      }

      this.enforceSessionLookupLimit(session);

      if (!this.repository.isConfigured()) {
        throw new ConfigurationError(
          "Database storage is not configured on the server."
        );
      }

      if (mode === "directory") {
        if (!perms.canLookup) {
          return this.jsonWithNoStore(
            {
              ok: false,
              code: "FORBIDDEN",
              message:
                "This account is not permitted to perform attendee lookups.",
            },
            403
          );
        }
        const dir = await this.repository.getLookupDirectory(500);
        const dirBody: CheckinOverviewResponse = {
          ok: true,
          lookupMatches: dir.teams,
          directoryTruncated: dir.truncated,
        };
        return this.jsonWithNoStore(dirBody, 200);
      }

      if (rawQuery !== null && rawQuery.trim() !== "" && !perms.canLookup) {
        return this.jsonWithNoStore(
          {
            ok: false,
            code: "FORBIDDEN",
            message: "This account is not permitted to perform attendee lookups.",
          },
          403
        );
      }
      if (mode === "suggest" && !perms.canLookup) {
        return this.jsonWithNoStore(
          {
            ok: false,
            code: "FORBIDDEN",
            message: "This account is not permitted to perform attendee lookups.",
          },
          403
        );
      }

      let lookupTeam = null;
      let lookupMatches: Awaited<ReturnType<RegistrationRepository["lookupTeamsByQuery"]>> = [];
      if (rawQuery !== null && rawQuery.trim() !== "") {
        const validatedQuery = LookupQuerySchema.safeParse(rawQuery);
        if (!validatedQuery.success) {
          return this.jsonWithNoStore(
            {
              ok: false,
              code: "VALIDATION_ERROR",
              message:
                "Enter a team number (0006), pass code, name, or email.",
            },
            400
          );
        }
        lookupMatches = await this.repository.lookupTeamsByQuery(
          validatedQuery.data
        );
        lookupTeam = lookupMatches[0] ?? null;
      }

      if (mode === "suggest") {
        const suggestBody: CheckinOverviewResponse = {
          ok: true,
          lookupTeam,
          lookupMatches,
        };
        return this.jsonWithNoStore(suggestBody, 200);
      }

      const [overview, myActivity] = await Promise.all([
        this.repository.getCheckinOverview(),
        perms.canViewAllActivity
          ? this.repository.getRecentConfirmedActivity(100)
          : this.repository.getOperatorActivity(session.sub, 50),
      ]);
      const body: CheckinOverviewResponse = {
        ok: true,
        stats: overview.stats,
        recentScans: overview.recentScans,
        myActivity,
        ...(rawQuery !== null ? { lookupTeam, lookupMatches } : {}),
      };
      return this.jsonWithNoStore(body, 200);
    } catch (error) {
      return this.toErrorResponse(error);
    }
  }

  public async handleCheckinPost(request: NextRequest): Promise<Response> {
    try {
      assertTrustedOrigin(request);
      const session = await this.requireAuthenticatedSession();
      const role = resolveOperatorRole(session.sub, session.role);
      const perms = getOperatorPermissions(role);
      if (!perms.canViewDesk || !perms.canVerifyQr) {
        return this.jsonWithNoStore(
          {
            ok: false,
            status: "INVALID_PASS",
            message: "This account does not have check-in desk access.",
          } satisfies CheckinApiResponse,
          403
        );
      }

      this.enforceSessionScanLimit(session);
      this.assertJsonRequest(request, MAX_CHECKIN_BODY_BYTES);

      if (!this.repository.isConfigured()) {
        throw new ConfigurationError(
          "Database storage is not configured on the server."
        );
      }

      const raw = await this.parseJsonBody(request, MAX_CHECKIN_BODY_BYTES);
      const parsedBody = CheckinPostSchema.safeParse(raw);
      if (!parsedBody.success) {
        return this.jsonWithNoStore(
          {
            ok: false,
            status: "INVALID_PASS",
            message: "Invalid check-in request payload.",
          } satisfies CheckinApiResponse,
          400
        );
      }

      const loadActivity = () =>
        perms.canViewAllActivity
          ? this.repository.getRecentConfirmedActivity(100)
          : this.repository.getOperatorActivity(session.sub, 50);

      // Branch A: Batch member confirmation from Team Roster Check-In Card
      if ("memberCodes" in parsedBody.data) {
        if (!perms.canConfirmCheckin) {
          return this.jsonWithNoStore(
            {
              ok: false,
              status: "INVALID_PASS",
              message:
                "Read-only account: check-in confirmation is disabled for this role.",
            } satisfies CheckinApiResponse,
            403
          );
        }
        const uniqueCodes = Array.from(
          new Set(
            parsedBody.data.memberCodes.map((rawCode) =>
              normalizeCodePrefix(rawCode)
            )
          )
        );
        const invalidCode = uniqueCodes.find(
          (code) => !/^INSPT-\d{4,}#[1-3]$/.test(code)
        );
        if (invalidCode) {
          return this.jsonWithNoStore(
            {
              ok: false,
              status: "INVALID_PASS",
              message: `Invalid member pass code: ${invalidCode}`,
            } satisfies CheckinApiResponse,
            400
          );
        }

        const source: CheckinSource = parsedBody.data.source ?? "manual_button";
        const batchResults: BatchCheckinMemberResult[] = [];
        let checkedInNowCount = 0;
        let lastAttendee: CheckinApiResponse["attendee"];

        for (const memberCode of uniqueCodes) {
          const dbResult = await this.repository.performMemberCheckin({
            memberCode,
            operatorUsername: session.sub,
            operatorDisplayName: session.name,
            source,
          });
          if (dbResult.status === "NOT_FOUND") {
            batchResults.push({ memberCode, status: "NOT_FOUND" });
          } else {
            if (dbResult.status === "CHECKED_IN_NOW") {
              checkedInNowCount += 1;
            }
            lastAttendee = dbResult.attendee;
            batchResults.push({
              memberCode: dbResult.attendee.memberCode,
              status: dbResult.status,
              preferredName: dbResult.attendee.preferredName,
              roleLabel: dbResult.attendee.roleLabel,
              checkedInAtIso: dbResult.attendee.checkedInAtIso,
            });
          }
        }

        const teamCode = uniqueCodes[0]?.split("#")[0] ?? "";
        const [team, overview, myActivity] = await Promise.all([
          teamCode ? this.repository.lookupTeamByCode(teamCode) : Promise.resolve(null),
          this.repository.getCheckinOverview(),
          loadActivity(),
        ]);

        const checkedNames = batchResults
          .filter((r) => r.status === "CHECKED_IN_NOW")
          .map((r) => `${r.preferredName ?? r.memberCode} (${r.memberCode})`);
        const alreadyNames = batchResults
          .filter((r) => r.status === "ALREADY_CHECKED_IN")
          .map((r) => `${r.preferredName ?? r.memberCode} (${r.memberCode})`);

        let message = "";
        if (checkedNames.length > 0 && alreadyNames.length > 0) {
          message = `Checked in: ${checkedNames.join(", ")}. Already checked in: ${alreadyNames.join(", ")}.`;
        } else if (checkedNames.length > 0) {
          message = `Verified & checked in: ${checkedNames.join(", ")}.`;
        } else if (alreadyNames.length > 0) {
          message = `Already checked in: ${alreadyNames.join(", ")}.`;
        } else {
          message = "No matching members were found for check-in.";
        }

        const status =
          checkedInNowCount > 0
            ? "CHECKED_IN_NOW"
            : alreadyNames.length > 0
              ? "ALREADY_CHECKED_IN"
              : "NOT_FOUND";

        return this.jsonWithNoStore(
          {
            ok: status !== "NOT_FOUND",
            status,
            message,
            ...(lastAttendee && uniqueCodes.length === 1
              ? { attendee: lastAttendee }
              : {}),
            ...(team ? { team } : {}),
            batchResults,
            stats: overview.stats,
            recentScans: overview.recentScans,
            myActivity,
          } satisfies CheckinApiResponse,
          status === "NOT_FOUND" ? 404 : 200
        );
      }

      // Branch B: Single QR scan / signed URL / manual code
      let verifiedTarget;
      try {
        verifiedTarget = this.qrService.parseAndVerifyInput(
          parsedBody.data.input,
          parsedBody.data.source
        );
      } catch (err) {
        const invalidErr =
          err instanceof InvalidQrTokenError ? err : new InvalidQrTokenError();
        if (err instanceof ConfigurationError) {
          throw err;
        }

        // Guarantee zero DB mutation for read-only super-viewer accounts
        if (perms.canConfirmCheckin) {
          await this.repository.logInvalidCheckinAttempt({
            memberCode: invalidErr.attemptedCode,
            operatorUsername: session.sub,
            operatorDisplayName: session.name,
            source: (parsedBody.data.source ?? "qr_camera") as CheckinSource,
          });
        }

        const [overview, myActivity] = await Promise.all([
          this.repository.getCheckinOverview(),
          loadActivity(),
        ]);
        return this.jsonWithNoStore(
          {
            ok: false,
            status: "INVALID_PASS",
            message: invalidErr.message,
            stats: overview.stats,
            recentScans: overview.recentScans,
            myActivity,
          } satisfies CheckinApiResponse,
          400
        );
      }

      // Team Code QR ALWAYS returns the team roster card — never auto-checks in
      if (verifiedTarget.kind === "team") {
        const [team, overview, myActivity] = await Promise.all([
          this.repository.lookupTeamByCode(verifiedTarget.teamCode),
          this.repository.getCheckinOverview(),
          loadActivity(),
        ]);

        if (!team) {
          return this.jsonWithNoStore(
            {
              ok: false,
              status: "NOT_FOUND",
              message: `No registered team found for code ${verifiedTarget.teamCode}.`,
              stats: overview.stats,
              recentScans: overview.recentScans,
              myActivity,
            } satisfies CheckinApiResponse,
            404
          );
        }

        return this.jsonWithNoStore(
          {
            ok: true,
            status: "TEAM_ROSTER",
            message: `Loaded roster for ${team.teamCode} (${team.teamName}). Select members to confirm check-in.`,
            team,
            stats: overview.stats,
            recentScans: overview.recentScans,
            myActivity,
          } satisfies CheckinApiResponse,
          200
        );
      }

      // Verify-before-commit mode for individual QR scans (no silent auto-attend)
      if (parsedBody.data.mode === "verify") {
        const verifiedMember = await this.repository.lookupMemberByCode(
          verifiedTarget.memberCode
        );
        if (!verifiedMember) {
          return this.jsonWithNoStore(
            {
              ok: false,
              status: "NOT_FOUND",
              message: `No registered attendee found for pass ${verifiedTarget.memberCode}.`,
            } satisfies CheckinApiResponse,
            404
          );
        }

        if (verifiedMember.checkedIn) {
          return this.jsonWithNoStore(
            {
              ok: true,
              status: "ALREADY_CHECKED_IN",
              message: `${verifiedMember.attendee.preferredName} (${verifiedMember.attendee.memberCode}) is already checked in.`,
              attendee: verifiedMember.attendee,
            } satisfies CheckinApiResponse,
            200
          );
        }

        return this.jsonWithNoStore(
          {
            ok: true,
            status: "VERIFIED_MEMBER",
            message: `Verified ${verifiedMember.attendee.preferredName}. Tap Confirm Check-In to mark attendance.`,
            attendee: verifiedMember.attendee,
          } satisfies CheckinApiResponse,
          200
        );
      }

      if (!perms.canConfirmCheckin) {
        return this.jsonWithNoStore(
          {
            ok: false,
            status: "INVALID_PASS",
            message:
              "Read-only account: check-in confirmation is disabled for this role.",
          } satisfies CheckinApiResponse,
          403
        );
      }

      const dbResult = await this.repository.performMemberCheckin({
        memberCode: verifiedTarget.memberCode,
        operatorUsername: session.sub,
        operatorDisplayName: session.name,
        source: verifiedTarget.source,
      });

      const [overview, myActivity] = await Promise.all([
        this.repository.getCheckinOverview(),
        loadActivity(),
      ]);

      if (dbResult.status === "NOT_FOUND") {
        return this.jsonWithNoStore(
          {
            ok: false,
            status: "NOT_FOUND",
            message: `No registered attendee found for pass ${dbResult.memberCode}.`,
            stats: overview.stats,
            recentScans: overview.recentScans,
            myActivity,
          } satisfies CheckinApiResponse,
          404
        );
      }

      const responseBody: CheckinApiResponse = {
        ok: true,
        status: dbResult.status,
        message:
          dbResult.status === "CHECKED_IN_NOW"
            ? `${dbResult.attendee.preferredName} (${dbResult.attendee.memberCode}) verified & checked in.`
            : `${dbResult.attendee.preferredName} (${dbResult.attendee.memberCode}) was already checked in.`,
        attendee: dbResult.attendee,
        stats: overview.stats,
        recentScans: overview.recentScans,
        myActivity,
      };

      return this.jsonWithNoStore(responseBody, 200);
    } catch (error) {
      return this.toErrorResponse(error);
    }
  }

  public async getAuthenticatedSessionFromCookies(): Promise<CheckinOperatorSession | null> {
    const cookieName = ServerEnvConfig.getSessionCookieName();
    if (!cookieName) return null;
    const cookieStore = await cookies();
    const token = cookieStore.get(cookieName)?.value;
    return this.sessionService.verifySessionToken(token);
  }

  private async requireAuthenticatedSession(): Promise<CheckinOperatorSession> {
    const session = await this.getAuthenticatedSessionFromCookies();
    if (!session) {
      throw new RegistrationHttpError({
        message: "Authentication required. Please sign in to check-in desk.",
        statusCode: 401,
        code: "INVALID_REQUEST",
      });
    }
    return session;
  }

  private enforceSessionScanLimit(session: CheckinOperatorSession): void {
    const check = this.checkinSessionLimiter.checkAndRecord(
      `scan-session:${session.jti}`
    );
    if (!check.allowed) {
      throw new RateLimitError(check.retryAfterSeconds);
    }
  }

  private enforceSessionLookupLimit(session: CheckinOperatorSession): void {
    const check = this.lookupSessionLimiter.checkAndRecord(
      `lookup-session:${session.jti}`
    );
    if (!check.allowed) {
      throw new RateLimitError(check.retryAfterSeconds);
    }
  }

  private assertJsonRequest(request: NextRequest, maxBytes: number): void {
    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("application/json")) {
      throw new ValidationError("Content-Type must be application/json.", {});
    }

    const declaredLength = Number(request.headers.get("content-length") ?? "0");
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      throw new PayloadTooLargeError();
    }
  }

  private async parseJsonBody(
    request: NextRequest,
    maxBytes: number
  ): Promise<unknown> {
    const rawText = await request.text();
    if (Buffer.byteLength(rawText, "utf8") > maxBytes) {
      throw new PayloadTooLargeError();
    }

    try {
      return JSON.parse(rawText) as unknown;
    } catch {
      throw new ValidationError("Malformed JSON request body.", {});
    }
  }

  private extractClientIp(request: NextRequest): string {
    const vercelIp = request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
    if (vercelIp) return vercelIp;

    const cfIp = request.headers.get("cf-connecting-ip")?.trim();
    if (cfIp) return cfIp;

    const realIp = request.headers.get("x-real-ip")?.trim();
    if (realIp) return realIp;

    const forwardedFor = request.headers.get("x-forwarded-for");
    if (forwardedFor) {
      const firstHop = forwardedFor.split(",")[0]?.trim();
      if (firstHop) return firstHop;
    }
    return "unknown";
  }

  private isHttpsRequest(request: NextRequest): boolean {
    const host = (
      request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
      request.headers.get("host")?.trim() ||
      request.nextUrl.hostname
    ).toLowerCase();
    const isLocalHost =
      host.startsWith("localhost") ||
      host.startsWith("127.0.0.1") ||
      host.startsWith("[::1]");

    if (process.env.NODE_ENV === "production" && !isLocalHost) {
      return true;
    }

    const forwardedProto = request.headers
      .get("x-forwarded-proto")
      ?.split(",")[0]
      ?.trim()
      .toLowerCase();
    if (forwardedProto) {
      return forwardedProto === "https";
    }
    return request.nextUrl.protocol === "https:";
  }

  private jsonWithNoStore(
    body: unknown,
    status: number,
    extraHeaders?: Record<string, string>
  ): Response {
    return Response.json(body, {
      status,
      headers: {
        ...NO_STORE_HEADERS,
        ...extraHeaders,
      },
    });
  }

  private toErrorResponse(error: unknown): Response {
    if (error instanceof RegistrationHttpError) {
      const extraHeaders: Record<string, string> = {};
      if (error.retryAfterSeconds !== undefined) {
        extraHeaders["Retry-After"] = String(error.retryAfterSeconds);
      }
      return this.jsonWithNoStore(
        {
          ok: false,
          code: error.code,
          message: error.message,
          ...(error.retryAfterSeconds !== undefined
            ? { retryAfterSeconds: error.retryAfterSeconds }
            : {}),
        },
        error.statusCode,
        extraHeaders
      );
    }

    const rawMessage = error instanceof Error ? error.message : "unknown_error";
    console.error("[checkin] Unhandled server failure", {
      message: rawMessage.replace(/\S+@\S+/g, "[redacted]"),
    });

    return this.jsonWithNoStore(
      {
        ok: false,
        code: "SERVER_ERROR",
        message: "An unexpected server error occurred.",
      },
      500
    );
  }
}

export const checkinGateway = new CheckinGateway();

