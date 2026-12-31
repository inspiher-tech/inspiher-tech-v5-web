import type { NextRequest } from "next/server";
import {
  REGISTRATION_CLOSED_MESSAGE,
  REGISTRATION_LOCKED_MESSAGE,
  getRegistrationWindowStateAt,
} from "@/data/site";
import {
  getOperatorPermissions,
  resolveOperatorRole,
} from "@/server/auth/OperatorRoles";
import { checkinGateway } from "@/server/checkin/CheckinGateway";
import { ServerEnvConfig } from "@/server/config/env";
import {
  assertHoneypotEmpty,
  assertTrustedOrigin,
} from "@/server/security/requestGuards";
import type {
  ConfirmedMemberSummary,
  RegistrationApiErrorResponse,
  RegistrationApiSuccessResponse,
  ResendPassSuccessResponse,
} from "@/types/registration";
import {
  ConfigurationError,
  PayloadTooLargeError,
  RateLimitError,
  RegistrationHttpError,
  ServiceUnavailableError,
  ValidationError,
} from "../errors";
import { TeamCodeGenerator } from "../generators/TeamCodeGenerator";
import {
  EmailNotifier,
  type MemberTicketEmailPayload,
} from "../notifiers/EmailNotifier";
import { RateLimiter } from "../RateLimiter";
import { RegistrationRepository } from "../repositories/RegistrationRepository";
import { EmailAvailabilityService } from "../services/EmailAvailabilityService";
import { RegistrationValidator } from "../validators/RegistrationValidator";

const MAX_REGISTER_BODY_BYTES = 24 * 1024;
const MAX_CHECK_EMAIL_BODY_BYTES = 2 * 1024;
const MAX_RESEND_BODY_BYTES = 4 * 1024;
const MEMBER_CODE_REGEX = /^INSPT-\d{4,}#[1-3]$/;

const NO_STORE_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
  "X-Content-Type-Options": "nosniff",
};

interface RawEmailCheckBody {
  readonly email?: unknown;
}

export class RegistrationGateway {
  private readonly validator: RegistrationValidator;
  private readonly repository: RegistrationRepository;
  private readonly codeGenerator: TeamCodeGenerator;
  private readonly emailAvailabilityService: EmailAvailabilityService;
  private readonly emailNotifier: EmailNotifier;
  private readonly registerIpLimiter: RateLimiter;
  private readonly registerEmailLimiter: RateLimiter;
  private readonly emailCheckIpLimiter: RateLimiter;
  private readonly resendSessionLimiter: RateLimiter;
  private readonly resendMemberLimiter: RateLimiter;

  public constructor() {
    this.validator = new RegistrationValidator();
    this.repository = new RegistrationRepository();
    this.codeGenerator = new TeamCodeGenerator(this.repository);
    this.emailAvailabilityService = new EmailAvailabilityService(
      this.validator,
      this.repository
    );
    this.emailNotifier = new EmailNotifier();
    this.registerIpLimiter = new RateLimiter({
      maxRequests: 10,
      windowMs: 10 * 60 * 1000,
    });
    this.registerEmailLimiter = new RateLimiter({
      maxRequests: 4,
      windowMs: 10 * 60 * 1000,
    });
    this.emailCheckIpLimiter = new RateLimiter({
      maxRequests: 40,
      windowMs: 5 * 60 * 1000,
    });
    this.resendSessionLimiter = new RateLimiter({
      maxRequests: 20,
      windowMs: 5 * 60 * 1000,
    });
    this.resendMemberLimiter = new RateLimiter({
      maxRequests: 3,
      windowMs: 10 * 60 * 1000,
    });
  }

  public async handleCheckEmailPost(request: NextRequest): Promise<Response> {
    try {
      assertTrustedOrigin(request);
      this.assertRegistrationsOpen();
      this.assertJsonRequest(request, MAX_CHECK_EMAIL_BODY_BYTES);
      this.enforceLimiter(
        this.emailCheckIpLimiter,
        `check-ip:${this.extractClientIp(request)}`
      );

      const body = await this.parseJsonBody(
        request,
        MAX_CHECK_EMAIL_BODY_BYTES
      );
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw new ValidationError("Request body must be a JSON object.", {});
      }
      assertHoneypotEmpty(body);

      const result = await this.emailAvailabilityService.checkAvailability(
        (body as RawEmailCheckBody).email
      );
      return Response.json(result, { status: 200, headers: NO_STORE_HEADERS });
    } catch (error) {
      return this.toErrorResponse(error);
    }
  }

  public async handleRegisterPost(request: NextRequest): Promise<Response> {
    const startedAt = Date.now();

    try {
      assertTrustedOrigin(request);
      this.assertRegistrationsOpen();
      this.assertJsonRequest(request, MAX_REGISTER_BODY_BYTES);
      this.enforceLimiter(
        this.registerIpLimiter,
        `reg-ip:${this.extractClientIp(request)}`
      );

      const payload = await this.parseJsonBody(
        request,
        MAX_REGISTER_BODY_BYTES
      );
      assertHoneypotEmpty(payload);
      const normalized = this.validator.validateAndNormalize(payload);

      const leaderEmail = normalized.members[0]?.personalEmail ?? "";
      for (const member of normalized.members) {
        this.enforceLimiter(
          this.registerEmailLimiter,
          `reg-email:${member.personalEmail}`
        );
      }

      await this.repository.assertNoConflicts(normalized);

      const appBaseUrl = ServerEnvConfig.resolveAppBaseUrl(request.headers);
      if (!appBaseUrl) {
        throw new ConfigurationError(
          "Unable to resolve application base URL for signed QR tickets."
        );
      }
      if (!ServerEnvConfig.getQrSigningSecret()) {
        throw new ConfigurationError(
          "QR signing secret is not configured. Add a 32+ character QR_SIGNING_SECRET on the server."
        );
      }

      // Allocate INSPT-XXXX strictly inside create_team_registration_tx so concurrent
      // requests never burn sequence numbers outside the transaction boundary.
      const persisted = await this.repository.createRegistrationAtomic({
        input: normalized,
      });

      const persistedMemberMap = new Map(
        persisted.members.map((m) => [m.role, m])
      );

      const memberTickets = await Promise.all(
        normalized.members.map(async (member) => {
          const persistedMember = persistedMemberMap.get(member.role);
          const derived = await this.codeGenerator.buildMemberTicket({
            appBaseUrl,
            teamCode: persisted.teamCode,
            member,
          });
          if (
            !persistedMember ||
            persistedMember.memberCode !== derived.memberCode ||
            persistedMember.memberOrder !== member.memberOrder
          ) {
            throw new Error(
              `Persisted member ticket mismatch for role ${member.role}.`
            );
          }
          return {
            member,
            memberCode: persistedMember.memberCode,
            qrPayload: derived.qrPayload,
            qrCodeDataUrl: derived.qrCodeDataUrl,
          };
        })
      );

      const teamQrTicket = await this.codeGenerator.buildTeamQrTicket({
        appBaseUrl,
        teamCode: persisted.teamCode,
      });
      const teamQrDataUrl = teamQrTicket.qrCodeDataUrl;

      const emailPayloads: MemberTicketEmailPayload[] = memberTickets.map(
        (entry) => ({
          role: entry.member.role,
          roleLabel: entry.member.roleLabel,
          memberOrder: entry.member.memberOrder,
          memberCode: entry.memberCode,
          preferredName: entry.member.preferredName,
          personalEmail: entry.member.personalEmail,
          campusId: entry.member.campusId,
          qrPayload: entry.qrPayload,
        })
      );

      const emailDispatch = await this.emailNotifier.sendIndividualMemberPasses({
        teamCode: persisted.teamCode,
        registration: normalized,
        memberTickets: emailPayloads,
      });

      await this.repository.updateEmailDeliveryStatuses(
        persisted.id,
        emailDispatch.status,
        memberTickets.map((entry) => ({
          memberCode: entry.memberCode,
          status:
            emailDispatch.memberStatuses[entry.member.role] ??
            (emailDispatch.deliveredRoles.has(entry.member.role)
              ? "sent"
              : "failed"),
          sentAtIso: emailDispatch.memberSentAt[entry.member.role] ?? null,
        }))
      );

      console.info("[registration] Atomic team + member passes persisted", {
        teamCode: persisted.teamCode,
        teamSize: normalized.teamSize,
        emailStatus: emailDispatch.status,
        deliveredCount: emailDispatch.deliveredCount,
        durationMs: Date.now() - startedAt,
      });

      const membersSummary: ConfirmedMemberSummary[] = memberTickets.map(
        (entry) => {
          const delivered = emailDispatch.deliveredRoles.has(entry.member.role);
          const memberEmailStatus =
            emailDispatch.memberStatuses[entry.member.role] ??
            (delivered ? "sent" : "pending");
          return {
            role: entry.member.role,
            roleLabel: entry.member.roleLabel,
            memberOrder: entry.member.memberOrder,
            memberCode: entry.memberCode,
            preferredName: entry.member.preferredName,
            personalEmail: entry.member.personalEmail,
            whatsappNumber: entry.member.whatsappNumber,
            campusId: entry.member.campusId,
            qrCodeDataUrl: entry.qrCodeDataUrl,
            qrPayload: entry.qrPayload,
            emailDelivered: delivered,
            emailStatus: memberEmailStatus,
          };
        }
      );

      const responseBody: RegistrationApiSuccessResponse = {
        ok: true,
        data: {
          teamCode: persisted.teamCode,
          teamName: normalized.teamName,
          teamSize: normalized.teamSize,
          universityName: normalized.universityName,
          leaderEmail,
          qrCodeDataUrl: teamQrDataUrl,
          qrPayload: persisted.qrPayload,
          members: membersSummary,
          emailSent: emailDispatch.allSent,
          emailStatus: emailDispatch.status,
          emailDeliveredCount: emailDispatch.deliveredCount,
          emailStatusMessage: emailDispatch.message,
          registeredAtIso: persisted.createdAtIso,
        },
      };

      return Response.json(responseBody, {
        status: 201,
        headers: NO_STORE_HEADERS,
      });
    } catch (error) {
      return this.toErrorResponse(error);
    }
  }

  public async handleResendPassPost(request: NextRequest): Promise<Response> {
    try {
      assertTrustedOrigin(request);
      this.assertJsonRequest(request, MAX_RESEND_BODY_BYTES);

      const session = await checkinGateway.getAuthenticatedSessionFromCookies();
      if (!session) {
        throw new RegistrationHttpError({
          message: "Operator authentication required.",
          statusCode: 401,
          code: "INVALID_REQUEST",
        });
      }

      const role = resolveOperatorRole(session.sub, session.role);
      if (!getOperatorPermissions(role).canResendPass) {
        throw new RegistrationHttpError({
          message: "This account is not permitted to resend registration passes.",
          statusCode: 403,
          code: "INVALID_REQUEST",
        });
      }

      this.enforceLimiter(
        this.resendSessionLimiter,
        `resend-session:${session.jti}`
      );

      const body = await this.parseJsonBody(request, MAX_RESEND_BODY_BYTES);
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        throw new ValidationError("Request body must be a JSON object.", {});
      }

      const rawMemberCode = (body as { readonly memberCode?: unknown }).memberCode;
      const memberCode =
        typeof rawMemberCode === "string"
          ? rawMemberCode.trim().toUpperCase()
          : "";
      if (!MEMBER_CODE_REGEX.test(memberCode)) {
        throw new ValidationError(
          "Provide a valid member pass code (e.g. INSPT-0001#1).",
          { memberCode: "Invalid member pass code format." }
        );
      }

      this.enforceLimiter(
        this.resendMemberLimiter,
        `resend-member:${memberCode}`
      );

      const context = await this.repository.getMemberPassContextByCode(memberCode);
      if (!context) {
        throw new RegistrationHttpError({
          message: `No registered member found for pass ${memberCode}.`,
          statusCode: 404,
          code: "INVALID_REQUEST",
        });
      }

      const appBaseUrl = ServerEnvConfig.resolveAppBaseUrl(request.headers);
      if (!appBaseUrl) {
        throw new ConfigurationError(
          "Unable to resolve application base URL for signed QR tickets."
        );
      }
      if (!ServerEnvConfig.getQrSigningSecret()) {
        throw new ConfigurationError(
          "QR signing secret is not configured. Add a 32+ character QR_SIGNING_SECRET on the server."
        );
      }

      const derived = await this.codeGenerator.buildMemberTicket({
        appBaseUrl,
        teamCode: context.teamCode,
        member: context.targetMember,
      });

      const dispatch = await this.emailNotifier.sendSingleMemberPass({
        teamCode: context.teamCode,
        registration: context.registration,
        ticket: {
          role: context.targetMember.role,
          roleLabel: context.targetMember.roleLabel,
          memberOrder: context.targetMember.memberOrder,
          memberCode: context.memberCode,
          preferredName: context.targetMember.preferredName,
          personalEmail: context.targetMember.personalEmail,
          campusId: context.targetMember.campusId,
          qrPayload: derived.qrPayload,
        },
      });

      const teamEmailStatus = await this.repository.recordMemberResendOutcome({
        teamId: context.teamId,
        memberCode: context.memberCode,
        status: dispatch.status,
        sentAtIso: dispatch.sentAtIso,
      });

      console.info("[registration] Operator pass resend completed", {
        teamCode: context.teamCode,
        memberCode: context.memberCode,
        operatorUsername: session.sub,
        status: dispatch.status,
        teamEmailStatus,
        attemptId: dispatch.attemptId,
      });

      if (!dispatch.ok) {
        const errBody: RegistrationApiErrorResponse = {
          ok: false,
          code: "SERVER_ERROR",
          message: dispatch.message,
        };
        return Response.json(errBody, { status: 502, headers: NO_STORE_HEADERS });
      }

      const okBody: ResendPassSuccessResponse = {
        ok: true,
        memberCode: context.memberCode,
        teamCode: context.teamCode,
        memberEmailStatus: dispatch.status,
        teamEmailStatus,
        attemptId: dispatch.attemptId,
        message: dispatch.message,
      };
      return Response.json(okBody, { status: 200, headers: NO_STORE_HEADERS });
    } catch (error) {
      return this.toErrorResponse(error);
    }
  }

  private assertRegistrationsOpen(): void {
    if (ServerEnvConfig.isPreviewRegistrationBypassEnabled()) return;

    const windowState = getRegistrationWindowStateAt(Date.now());
    if (windowState === "closed") {
      throw new ServiceUnavailableError(REGISTRATION_CLOSED_MESSAGE);
    }
    if (windowState !== "open") {
      throw new ServiceUnavailableError(REGISTRATION_LOCKED_MESSAGE);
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

  private enforceLimiter(limiter: RateLimiter, key: string): void {
    const check = limiter.checkAndRecord(key);
    if (!check.allowed) {
      throw new RateLimitError(check.retryAfterSeconds);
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

  private toErrorResponse(error: unknown): Response {
    if (error instanceof RegistrationHttpError) {
      const body: RegistrationApiErrorResponse = {
        ok: false,
        code: error.code,
        message: error.message,
        ...(error.fieldErrors ? { fieldErrors: error.fieldErrors } : {}),
      };
      const headers: HeadersInit = {
        ...NO_STORE_HEADERS,
        ...(error.retryAfterSeconds !== undefined
          ? { "Retry-After": String(error.retryAfterSeconds) }
          : {}),
      };
      return Response.json(body, { status: error.statusCode, headers });
    }

    const rawMessage = error instanceof Error ? error.message : "unknown_error";
    console.error("[registration] Unhandled server failure", {
      message: rawMessage.replace(/\S+@\S+/g, "[redacted]"),
    });

    const fallback: RegistrationApiErrorResponse = {
      ok: false,
      code: "SERVER_ERROR",
      message:
        "An unexpected server error occurred while processing your request. Please try again.",
    };
    return Response.json(fallback, { status: 500, headers: NO_STORE_HEADERS });
  }
}

export const registrationGateway = new RegistrationGateway();

