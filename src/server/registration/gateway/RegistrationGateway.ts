import type { NextRequest } from "next/server";
import {
  REGISTRATION_LOCKED_MESSAGE,
  isRegistrationOpenAt,
} from "@/data/site";
import { ServerEnvConfig } from "@/server/config/env";
import type {
  ConfirmedMemberSummary,
  RegistrationApiErrorResponse,
  RegistrationApiSuccessResponse,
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
  }

  public async handleCheckEmailPost(request: NextRequest): Promise<Response> {
    try {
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
        preferredTeamCode: "",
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

      const leaderTicketQr = memberTickets[0]?.qrPayload ?? persisted.qrPayload;
      const teamQrDataUrl = await this.codeGenerator.buildTeamQrDataUrl(
        leaderTicketQr
      );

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

      await this.repository.updateEmailStatus(
        persisted.id,
        emailDispatch.status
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

  private assertRegistrationsOpen(): void {
    const previewBypass =
      process.env.NODE_ENV !== "production" &&
      process.env.ALLOW_PREVIEW_REGISTRATION === "true";
    if (!previewBypass && !isRegistrationOpenAt(Date.now())) {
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

