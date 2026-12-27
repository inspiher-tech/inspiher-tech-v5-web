import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { OperatorAuthService } from "@/server/auth/OperatorAuthService";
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
import type {
  CheckinApiResponse,
  CheckinOperatorSession,
  CheckinOverviewResponse,
  CheckinSource,
} from "@/types/checkin";
import { InvalidQrTokenError, QrTokenService } from "./QrTokenService";

const MAX_AUTH_BODY_BYTES = 4 * 1024;
const MAX_CHECKIN_BODY_BYTES = 8 * 1024;

const NO_STORE_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
  "X-Content-Type-Options": "nosniff",
};

const CheckinPostSchema = z.object({
  input: z.string().trim().min(1, "Pass token or code is required.").max(1024),
  source: z
    .enum(["qr_url", "qr_camera", "qr_legacy", "manual_code", "manual_button"])
    .optional(),
});

const LookupQuerySchema = z
  .string()
  .trim()
  .min(2, "Enter at least 2 characters (pass code, team code, name, or email).")
  .max(120, "Search query is too long.");

export class CheckinGateway {
  private readonly authService: OperatorAuthService;
  private readonly sessionService: SessionTokenService;
  private readonly qrService: QrTokenService;
  private readonly repository: RegistrationRepository;
  private readonly loginIpLimiter: RateLimiter;
  private readonly loginUserLimiter: RateLimiter;
  private readonly checkinSessionLimiter: RateLimiter;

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
  }

  public async handleLoginPost(request: NextRequest): Promise<Response> {
    try {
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
      const session = await this.requireAuthenticatedSession();
      this.enforceSessionScanLimit(session);

      if (!this.repository.isConfigured()) {
        throw new ConfigurationError(
          "Database storage is not configured on the server."
        );
      }

      const rawQuery = request.nextUrl.searchParams.get("q");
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
                "Enter a pass code (INSPT-0001#1), team code (INSPT-0001), name, or email.",
            },
            400
          );
        }
        lookupMatches = await this.repository.lookupTeamsByQuery(
          validatedQuery.data
        );
        lookupTeam = lookupMatches[0] ?? null;
      }

      const overview = await this.repository.getCheckinOverview();
      const body: CheckinOverviewResponse = {
        ok: true,
        stats: overview.stats,
        recentScans: overview.recentScans,
        ...(rawQuery !== null ? { lookupTeam, lookupMatches } : {}),
      };
      return this.jsonWithNoStore(body, 200);
    } catch (error) {
      return this.toErrorResponse(error);
    }
  }

  public async handleCheckinPost(request: NextRequest): Promise<Response> {
    try {
      const session = await this.requireAuthenticatedSession();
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

        await this.repository.logInvalidCheckinAttempt({
          memberCode: invalidErr.attemptedCode,
          operatorUsername: session.sub,
          operatorDisplayName: session.name,
          source: (parsedBody.data.source ?? "qr_camera") as CheckinSource,
        });

        const overview = await this.repository.getCheckinOverview();
        return this.jsonWithNoStore(
          {
            ok: false,
            status: "INVALID_PASS",
            message: invalidErr.message,
            stats: overview.stats,
            recentScans: overview.recentScans,
          } satisfies CheckinApiResponse,
          400
        );
      }

      const dbResult = await this.repository.performMemberCheckin({
        memberCode: verifiedTarget.memberCode,
        operatorUsername: session.sub,
        operatorDisplayName: session.name,
        source: verifiedTarget.source,
      });

      const overview = await this.repository.getCheckinOverview();

      if (dbResult.status === "NOT_FOUND") {
        return this.jsonWithNoStore(
          {
            ok: false,
            status: "NOT_FOUND",
            message: `No registered attendee found for pass ${dbResult.memberCode}.`,
            stats: overview.stats,
            recentScans: overview.recentScans,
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

