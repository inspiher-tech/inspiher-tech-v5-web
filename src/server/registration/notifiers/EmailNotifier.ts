import crypto from "node:crypto";
import QRCode from "qrcode";
import { Resend } from "resend";
import type { NormalizedRegistrationData } from "@/lib/registrationValidation";
import {
  SECONDARY_SUPPORT_EMAIL,
  ServerEnvConfig,
  type EmailServerConfig,
} from "@/server/config/env";
import type {
  MemberEmailDeliveryStatus,
  RegistrationMemberRole,
} from "@/types/registration";
import {
  buildMemberPassHtmlEmail,
  buildMemberPassPlainText,
} from "./PassEmailTemplate";

export interface MemberTicketEmailPayload {
  readonly role: RegistrationMemberRole;
  readonly roleLabel: string;
  readonly memberOrder: 1 | 2 | 3;
  readonly memberCode: string;
  readonly preferredName: string;
  readonly personalEmail: string;
  readonly campusId: string;
  readonly qrPayload: string;
}

export interface EmailDispatchResult {
  readonly allSent: boolean;
  readonly deliveredCount: number;
  readonly deliveredRoles: ReadonlySet<RegistrationMemberRole>;
  readonly memberStatuses: Readonly<
    Partial<Record<RegistrationMemberRole, MemberEmailDeliveryStatus>>
  >;
  readonly memberSentAt: Readonly<
    Partial<Record<RegistrationMemberRole, string>>
  >;
  readonly status: "sent" | "partial" | "failed";
  readonly message: string;
}

export interface SinglePassDispatchResult {
  readonly ok: boolean;
  readonly status: "sent" | "failed";
  readonly sentAtIso: string | null;
  readonly attemptId: string;
  readonly message: string;
  readonly code?: string;
}

type SendOutcome =
  | { readonly ok: true; readonly id: string }
  | {
      readonly ok: false;
      readonly code: string;
      readonly statusCode: number | null;
      readonly retryable: boolean;
      readonly fatal: boolean;
    };

const QR_CID_PREFIX = "inspiher-ticket-qr";
const MAX_SEND_ATTEMPTS = 3;
const RETRY_DELAYS_MS = [350, 1000] as const;
const TOTAL_DISPATCH_BUDGET_MS = 32_000;
const SINGLE_RESEND_BUDGET_MS = 18_000;
const PER_REQUEST_TIMEOUT_MS = 8_000;
// Resend free tier allows a few requests per second; keep a small gap between members.
const INTER_MEMBER_GAP_MS = 220;

// Errors that will fail for every member, so there is no point trying the rest.
const FATAL_ERROR_CODES = new Set([
  "missing_api_key",
  "invalid_api_key",
  "restricted_api_key",
  "suspended_api_key",
  "invalid_from_address",
  "invalid_access",
  "daily_quota_exceeded",
  "monthly_quota_exceeded",
]);

const RETRYABLE_ERROR_CODES = new Set([
  "rate_limit_exceeded",
  "concurrent_idempotent_requests",
  "application_error",
  "internal_server_error",
  "service_unavailable",
  "dns_lookup_failed",
]);

const EMAIL_SHAPE_REGEX = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

function getEmailDomain(email: string): string {
  const atIndex = email.indexOf("@");
  return atIndex >= 0 ? email.slice(atIndex + 1).toLowerCase() : "unknown";
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Strip ASCII control characters so user-supplied names can never inject mail headers.
function toHeaderSafe(value: string): string {
  return value.replace(/[\u0000-\u001F\u007F]+/g, " ").trim().slice(0, 180);
}

function toIdempotencyKey(teamCode: string, memberCode: string): string {
  return `inspiher-pass/${teamCode}/${memberCode}`
    .replace(/[^A-Za-z0-9/_#-]/g, "-")
    .slice(0, 200);
}

function toResendIdempotencyKey(memberCode: string, attemptId: string): string {
  return `resend-${memberCode.replace("#", "-")}-${attemptId}`
    .replace(/[^A-Za-z0-9_-]/g, "-")
    .slice(0, 200);
}

export class EmailNotifier {
  private client: Resend | null = null;
  private clientKey: string | null = null;

  private getClient(config: EmailServerConfig): Resend {
    if (!this.client || this.clientKey !== config.apiKey) {
      this.client = new Resend(config.apiKey);
      this.clientKey = config.apiKey;
    }
    return this.client;
  }

  public async sendIndividualMemberPasses(options: {
    readonly teamCode: string;
    readonly registration: NormalizedRegistrationData;
    readonly memberTickets: readonly MemberTicketEmailPayload[];
  }): Promise<EmailDispatchResult> {
    const deliveredRoles = new Set<RegistrationMemberRole>();
    const memberStatuses: Partial<
      Record<RegistrationMemberRole, MemberEmailDeliveryStatus>
    > = {};
    const memberSentAt: Partial<Record<RegistrationMemberRole, string>> = {};

    const teamCode = options.teamCode.trim();
    if (!teamCode || options.memberTickets.length === 0) {
      console.warn("[registration] Email dispatch skipped: invalid dispatch input", {
        hasTeamCode: Boolean(teamCode),
        ticketCount: options.memberTickets.length,
      });
      return {
        allSent: false,
        deliveredCount: 0,
        deliveredRoles,
        memberStatuses,
        memberSentAt,
        status: "failed",
        message:
          "Team saved, but pass email dispatch could not start due to invalid ticket data.",
      };
    }

    const config = ServerEnvConfig.getEmailConfig();

    for (const ticket of options.memberTickets) {
      memberStatuses[ticket.role] = "pending";
    }

    if (!config) {
      for (const ticket of options.memberTickets) {
        memberStatuses[ticket.role] = "failed";
      }
      console.warn(
        "[registration] Email dispatch skipped: missing or invalid Resend configuration",
        {
          teamCode: options.teamCode,
          issues: ServerEnvConfig.getEmailDiagnosticIssues(),
        }
      );
      return {
        allSent: false,
        deliveredCount: 0,
        deliveredRoles,
        memberStatuses,
        memberSentAt,
        status: "failed",
        message:
          "Team saved atomically in database. Email dispatch skipped because the email service is not configured yet.",
      };
    }

    const client = this.getClient(config);
    const dispatchStartedAt = Date.now();
    const seenRecipients = new Set<string>();
    let fatalCode: string | null = null;

    for (const [index, ticket] of options.memberTickets.entries()) {
      const recipient = ticket.personalEmail.trim().toLowerCase();

      if (fatalCode) {
        memberStatuses[ticket.role] = "failed";
        continue;
      }

      if (!EMAIL_SHAPE_REGEX.test(recipient) || seenRecipients.has(recipient)) {
        memberStatuses[ticket.role] = "failed";
        console.warn("[registration] Member email skipped: invalid or duplicate recipient", {
          teamCode: options.teamCode,
          memberCode: ticket.memberCode,
          recipientDomain: getEmailDomain(recipient),
        });
        continue;
      }
      seenRecipients.add(recipient);

      if (Date.now() - dispatchStartedAt >= TOTAL_DISPATCH_BUDGET_MS) {
        memberStatuses[ticket.role] = "failed";
        console.warn("[registration] Email dispatch budget exhausted", {
          teamCode: options.teamCode,
          memberCode: ticket.memberCode,
        });
        continue;
      }

      if (index > 0) {
        await sleep(INTER_MEMBER_GAP_MS);
      }

      let qrPngBuffer: Buffer;
      try {
        qrPngBuffer = await QRCode.toBuffer(ticket.qrPayload, {
          type: "png",
          width: 360,
          margin: 4,
          errorCorrectionLevel: "M",
          color: {
            dark: "#000000",
            light: "#FFFFFF",
          },
        });
      } catch {
        memberStatuses[ticket.role] = "failed";
        console.error("[registration] Member QR generation failed", {
          teamCode,
          memberCode: ticket.memberCode,
          code: "qr_generation_failed",
        });
        continue;
      }

      const cid = `${QR_CID_PREFIX}-${ticket.memberOrder}`;
      const html = buildMemberPassHtmlEmail({
        teamCode,
        registration: options.registration,
        ticket,
        cid,
        supportEmail: config.replyTo,
        secondarySupportEmail: SECONDARY_SUPPORT_EMAIL,
      });
      const text = buildMemberPassPlainText({
        teamCode,
        registration: options.registration,
        ticket,
        cid,
        supportEmail: config.replyTo,
        secondarySupportEmail: SECONDARY_SUPPORT_EMAIL,
      });

      const outcome = await this.sendWithRetry({
        client,
        dispatchStartedAt,
        budgetMs: TOTAL_DISPATCH_BUDGET_MS,
        idempotencyKey: toIdempotencyKey(teamCode, ticket.memberCode),
        payload: {
          from: config.from,
          replyTo: config.replyTo,
          to: [recipient],
          subject: toHeaderSafe(
            `InspiHER{Tech} V5.0 Pass · ${ticket.memberCode} (${options.registration.teamName})`
          ),
          text,
          html,
          headers: {
            "X-Entity-Ref-ID": ticket.memberCode,
          },
          attachments: [
            {
              filename: `${ticket.memberCode.replace("#", "-")}.png`,
              content: qrPngBuffer,
              contentType: "image/png",
              contentId: cid,
            },
          ],
        },
      });

      if (outcome.ok) {
        deliveredRoles.add(ticket.role);
        memberStatuses[ticket.role] = "sent";
        memberSentAt[ticket.role] = new Date().toISOString();
        continue;
      }

      memberStatuses[ticket.role] = "failed";
      if (outcome.fatal) {
        fatalCode = outcome.code;
      }
      console.error("[registration] Member email dispatch failed", {
        teamCode: options.teamCode,
        memberCode: ticket.memberCode,
        recipientDomain: getEmailDomain(recipient),
        code: outcome.code,
        statusCode: outcome.statusCode,
      });
    }

    const deliveredCount = deliveredRoles.size;
    const totalCount = options.memberTickets.length;

    if (deliveredCount === totalCount) {
      return {
        allSent: true,
        deliveredCount,
        deliveredRoles,
        memberStatuses,
        memberSentAt,
        status: "sent",
        message: `Individual QR attendance passes emailed to all ${totalCount} team members.`,
      };
    }

    if (deliveredCount > 0) {
      return {
        allSent: false,
        deliveredCount,
        deliveredRoles,
        memberStatuses,
        memberSentAt,
        status: "partial",
        message: `Team saved. ${deliveredCount} of ${totalCount} member emails delivered; remaining members can save their pass codes below.`,
      };
    }

    return {
      allSent: false,
      deliveredCount: 0,
      deliveredRoles,
      memberStatuses,
      memberSentAt,
      status: "failed",
      message:
        "Registration confirmed in database, but email delivery failed transiently. Please save your Team & Member QR Passes below.",
    };
  }

  public async sendSingleMemberPass(options: {
    readonly teamCode: string;
    readonly registration: NormalizedRegistrationData;
    readonly ticket: MemberTicketEmailPayload;
  }): Promise<SinglePassDispatchResult> {
    const attemptId = crypto.randomUUID();
    const teamCode = options.teamCode.trim();
    const recipient = options.ticket.personalEmail.trim().toLowerCase();

    const config = ServerEnvConfig.getEmailConfig();
    if (!config) {
      console.warn(
        "[registration] Pass resend skipped: missing or invalid Resend configuration",
        {
          teamCode,
          memberCode: options.ticket.memberCode,
          issues: ServerEnvConfig.getEmailDiagnosticIssues(),
        }
      );
      return {
        ok: false,
        status: "failed",
        sentAtIso: null,
        attemptId,
        code: "email_not_configured",
        message: "Email service is not configured on this server.",
      };
    }

    if (!teamCode || !EMAIL_SHAPE_REGEX.test(recipient)) {
      return {
        ok: false,
        status: "failed",
        sentAtIso: null,
        attemptId,
        code: "invalid_recipient",
        message: "Stored member email address is invalid.",
      };
    }

    let qrPngBuffer: Buffer;
    try {
      qrPngBuffer = await QRCode.toBuffer(options.ticket.qrPayload, {
        type: "png",
        width: 360,
        margin: 4,
        errorCorrectionLevel: "M",
        color: {
          dark: "#000000",
          light: "#FFFFFF",
        },
      });
    } catch {
      return {
        ok: false,
        status: "failed",
        sentAtIso: null,
        attemptId,
        code: "qr_generation_failed",
        message: "Failed to generate QR PNG attachment for pass resend.",
      };
    }

    const cid = `${QR_CID_PREFIX}-${options.ticket.memberOrder}`;
    const html = buildMemberPassHtmlEmail({
      teamCode,
      registration: options.registration,
      ticket: options.ticket,
      cid,
      supportEmail: config.replyTo,
      secondarySupportEmail: SECONDARY_SUPPORT_EMAIL,
    });
    const text = buildMemberPassPlainText({
      teamCode,
      registration: options.registration,
      ticket: options.ticket,
      cid,
      supportEmail: config.replyTo,
      secondarySupportEmail: SECONDARY_SUPPORT_EMAIL,
    });

    const client = this.getClient(config);
    const dispatchStartedAt = Date.now();
    // Fresh attempt-scoped idempotency key ensures Resend dispatches a new email on resend.
    const outcome = await this.sendWithRetry({
      client,
      dispatchStartedAt,
      budgetMs: SINGLE_RESEND_BUDGET_MS,
      idempotencyKey: toResendIdempotencyKey(options.ticket.memberCode, attemptId),
      payload: {
        from: config.from,
        replyTo: config.replyTo,
        to: [recipient],
        subject: toHeaderSafe(
          `InspiHER{Tech} V5.0 Pass · ${options.ticket.memberCode} (${options.registration.teamName})`
        ),
        text,
        html,
        headers: {
          "X-Entity-Ref-ID": options.ticket.memberCode,
        },
        attachments: [
          {
            filename: `${options.ticket.memberCode.replace("#", "-")}.png`,
            content: qrPngBuffer,
            contentType: "image/png",
            contentId: cid,
          },
        ],
      },
    });

    if (outcome.ok) {
      return {
        ok: true,
        status: "sent",
        sentAtIso: new Date().toISOString(),
        attemptId,
        message: `Pass ${options.ticket.memberCode} resent successfully.`,
      };
    }

    console.error("[registration] Member pass resend failed", {
      teamCode,
      memberCode: options.ticket.memberCode,
      recipientDomain: getEmailDomain(recipient),
      code: outcome.code,
      statusCode: outcome.statusCode,
      attemptId,
    });
    return {
      ok: false,
      status: "failed",
      sentAtIso: null,
      attemptId,
      code: outcome.code,
      message: `Failed to resend pass ${options.ticket.memberCode} (${outcome.code}).`,
    };
  }

  private async sendWithRetry(options: {
    readonly client: Resend;
    readonly dispatchStartedAt: number;
    readonly budgetMs?: number;
    readonly idempotencyKey: string;
    readonly payload: Parameters<Resend["emails"]["send"]>[0];
  }): Promise<SendOutcome> {
    const budgetMs = options.budgetMs ?? TOTAL_DISPATCH_BUDGET_MS;
    let last: SendOutcome = {
      ok: false,
      code: "not_attempted",
      statusCode: null,
      retryable: false,
      fatal: false,
    };

    for (let attempt = 1; attempt <= MAX_SEND_ATTEMPTS; attempt += 1) {
      if (attempt > 1 && Date.now() - options.dispatchStartedAt >= budgetMs) {
        break;
      }

      last = await this.sendOnce(options);
      if (last.ok || !last.retryable || attempt === MAX_SEND_ATTEMPTS) {
        return last;
      }
      await sleep(RETRY_DELAYS_MS[attempt - 1] ?? 1200);
    }

    return last;
  }

  private async sendOnce(options: {
    readonly client: Resend;
    readonly idempotencyKey: string;
    readonly payload: Parameters<Resend["emails"]["send"]>[0];
  }): Promise<SendOutcome> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PER_REQUEST_TIMEOUT_MS);

    try {
      // The same idempotency key is reused on retries, so Resend never sends a member twice.
      const { data, error } = await options.client.emails.send(options.payload, {
        idempotencyKey: options.idempotencyKey,
        signal: controller.signal,
      });

      if (data?.id) {
        return { ok: true, id: data.id };
      }

      const code = error?.name ?? "unknown_error";
      const statusCode = error?.statusCode ?? null;
      return {
        ok: false,
        code,
        statusCode,
        fatal: FATAL_ERROR_CODES.has(code),
        retryable:
          RETRYABLE_ERROR_CODES.has(code) ||
          statusCode === null ||
          statusCode === 429 ||
          statusCode >= 500,
      };
    } catch (error) {
      const aborted = controller.signal.aborted;
      return {
        ok: false,
        code: aborted
          ? "request_timeout"
          : error instanceof Error && error.name
            ? error.name
            : "network_error",
        statusCode: null,
        retryable: true,
        fatal: false,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

