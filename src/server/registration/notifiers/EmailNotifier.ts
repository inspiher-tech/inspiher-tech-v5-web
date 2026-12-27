import QRCode from "qrcode";
import { Resend } from "resend";
import type { NormalizedRegistrationData } from "@/lib/registrationValidation";
import {
  ServerEnvConfig,
  type EmailServerConfig,
} from "@/server/config/env";
import type {
  MemberEmailDeliveryStatus,
  RegistrationMemberRole,
} from "@/types/registration";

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
  readonly status: "sent" | "partial" | "failed";
  readonly message: string;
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
const RETRY_DELAYS_MS = [400, 1200] as const;
const TOTAL_DISPATCH_BUDGET_MS = 22_000;
const PER_REQUEST_TIMEOUT_MS = 10_000;
// Resend free tier allows a few requests per second; keep a small gap between members.
const INTER_MEMBER_GAP_MS = 250;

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

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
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
          width: 340,
          margin: 2,
          errorCorrectionLevel: "M",
          color: {
            dark: "#0f051c",
            light: "#f5ecff",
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
      const html = this.buildMemberHtmlEmail({
        teamCode,
        registration: options.registration,
        ticket,
        cid,
      });
      const text = this.buildMemberPlainText({
        teamCode,
        registration: options.registration,
        ticket,
      });

      const outcome = await this.sendWithRetry({
        client,
        dispatchStartedAt,
        idempotencyKey: toIdempotencyKey(teamCode, ticket.memberCode),
        payload: {
          from: config.from,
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
        status: "partial",
        message: `Team saved. ${deliveredCount} of ${totalCount} member emails delivered; remaining members can save their pass codes below.`,
      };
    }

    return {
      allSent: false,
      deliveredCount: 0,
      deliveredRoles,
      memberStatuses,
      status: "failed",
      message:
        "Registration confirmed in database, but email delivery failed transiently. Please save your Team & Member QR Passes below.",
    };
  }

  private async sendWithRetry(options: {
    readonly client: Resend;
    readonly dispatchStartedAt: number;
    readonly idempotencyKey: string;
    readonly payload: Parameters<Resend["emails"]["send"]>[0];
  }): Promise<SendOutcome> {
    let last: SendOutcome = {
      ok: false,
      code: "not_attempted",
      statusCode: null,
      retryable: false,
      fatal: false,
    };

    for (let attempt = 1; attempt <= MAX_SEND_ATTEMPTS; attempt += 1) {
      if (
        attempt > 1 &&
        Date.now() - options.dispatchStartedAt >= TOTAL_DISPATCH_BUDGET_MS
      ) {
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

  private buildMemberHtmlEmail(options: {
    readonly teamCode: string;
    readonly registration: NormalizedRegistrationData;
    readonly ticket: MemberTicketEmailPayload;
    readonly cid: string;
  }): string {
    const { teamCode, registration, ticket, cid } = options;

    const squadRows = registration.members
      .map((member) => {
        const code = `${teamCode}#${member.memberOrder}`;
        const isRecipient = member.role === ticket.role;
        return `
          <tr style="background:${isRecipient ? "rgba(114,38,255,0.16)" : "transparent"};">
            <td style="padding:10px 12px;border-bottom:1px solid #2e154e;color:#f042ff;font-family:monospace;font-size:12px;font-weight:700;">
              ${escapeHtml(code)}
            </td>
            <td style="padding:10px 12px;border-bottom:1px solid #2e154e;color:#d8b4fe;font-size:12px;text-transform:uppercase;">
              ${escapeHtml(member.roleLabel)}
            </td>
            <td style="padding:10px 12px;border-bottom:1px solid #2e154e;color:#f5ecff;font-size:14px;font-weight:600;">
              ${escapeHtml(member.preferredName)}
            </td>
            <td style="padding:10px 12px;border-bottom:1px solid #2e154e;color:#bfaed6;font-size:13px;">
              ${escapeHtml(member.campusId)}
            </td>
          </tr>`;
      })
      .join("");

    return `<!doctype html>
<html lang="en">
<body style="margin:0;padding:24px;background:#0f051c;font-family:'Space Grotesk',Arial,sans-serif;color:#f5ecff;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;margin:0 auto;background:#1b0a2e;border:1px solid rgba(216,180,254,0.22);border-radius:16px;overflow:hidden;">
    <tr>
      <td style="padding:28px 28px 20px;background:linear-gradient(135deg,#2a0f4d 0%,#1b0a2e 65%);border-bottom:1px solid rgba(216,180,254,0.16);">
        <div style="font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#f042ff;margin-bottom:8px;">
          IEEE WIE SLTC Â· FINAL DAY ATTENDANCE &amp; CERTIFICATE PASS
        </div>
        <h1 style="margin:0;font-size:24px;line-height:1.2;color:#f5ecff;">
          Hello ${escapeHtml(ticket.preferredName)}, you&rsquo;re registered!
        </h1>
        <p style="margin:10px 0 0;color:#bfaed6;font-size:14px;line-height:1.6;">
          You are confirmed as <strong style="color:#f5ecff;">${escapeHtml(ticket.roleLabel)}</strong> for squad <strong style="color:#f5ecff;">${escapeHtml(registration.teamName)}</strong> at InspiHER{Tech} V5.0.
        </p>
      </td>
    </tr>
    <tr>
      <td style="padding:24px 28px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0f051c;border:1px solid rgba(240,66,255,0.28);border-radius:12px;">
          <tr>
            <td style="padding:20px;vertical-align:middle;">
              <div style="font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#bfaed6;">
                YOUR MEMBER TICKET CODE
              </div>
              <div style="font-size:28px;font-weight:700;letter-spacing:0.06em;color:#f042ff;font-family:monospace;margin:6px 0 10px;">
                ${escapeHtml(ticket.memberCode)}
              </div>
              <div style="font-size:13px;color:#d8b4fe;line-height:1.6;">
                <strong>Team Code:</strong> ${escapeHtml(teamCode)}<br/>
                <strong>Certificate Name:</strong> ${escapeHtml(ticket.preferredName)}<br/>
                <strong>University:</strong> ${escapeHtml(registration.universityName)}
              </div>
            </td>
            <td style="padding:20px;text-align:right;vertical-align:middle;width:144px;">
              <img src="cid:${cid}" width="132" height="132" alt="Member QR Pass" style="display:block;border-radius:10px;border:4px solid #f5ecff;" />
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding:0 28px 24px;">
        <div style="font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:#b66dff;margin-bottom:10px;">
          YOUR TEAM ROSTER (${registration.teamSize} MEMBERS)
        </div>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;background:#140724;border-radius:10px;overflow:hidden;">
          <thead>
            <tr>
              <th align="left" style="padding:10px 12px;border-bottom:1px solid #3c1c66;font-size:11px;letter-spacing:0.12em;color:#bfaed6;text-transform:uppercase;">Pass</th>
              <th align="left" style="padding:10px 12px;border-bottom:1px solid #3c1c66;font-size:11px;letter-spacing:0.12em;color:#bfaed6;text-transform:uppercase;">Role</th>
              <th align="left" style="padding:10px 12px;border-bottom:1px solid #3c1c66;font-size:11px;letter-spacing:0.12em;color:#bfaed6;text-transform:uppercase;">Certificate Name</th>
              <th align="left" style="padding:10px 12px;border-bottom:1px solid #3c1c66;font-size:11px;letter-spacing:0.12em;color:#bfaed6;text-transform:uppercase;">Campus ID</th>
            </tr>
          </thead>
          <tbody>${squadRows}</tbody>
        </table>
        <p style="margin:14px 0 0;font-size:12px;color:#bfaed6;line-height:1.5;">
          Present this individual QR code on final competition day for attendance verification. Official certificates will be issued under <strong style="color:#f5ecff;">${escapeHtml(ticket.preferredName)}</strong>.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;
  }

  private buildMemberPlainText(options: {
    readonly teamCode: string;
    readonly registration: NormalizedRegistrationData;
    readonly ticket: MemberTicketEmailPayload;
  }): string {
    const { teamCode, registration, ticket } = options;
    return [
      `InspiHER{Tech} V5.0 â€” Individual Attendance Pass`,
      `Hello ${ticket.preferredName},`,
      `Member Ticket Code: ${ticket.memberCode}`,
      `Shared Team Code: ${teamCode}`,
      `Team Name: ${registration.teamName}`,
      `Role: ${ticket.roleLabel}`,
      `Certificate Name: ${ticket.preferredName}`,
      `University: ${registration.universityName}`,
      "",
      "Present the attached QR code at the venue on final competition day.",
    ].join("\n");
  }
}

