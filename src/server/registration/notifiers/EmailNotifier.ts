import nodemailer from "nodemailer";
import QRCode from "qrcode";
import type { NormalizedRegistrationData } from "@/lib/registrationValidation";
import { ServerEnvConfig } from "@/server/config/env";
import type { RegistrationMemberRole } from "@/types/registration";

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
  readonly status: "sent" | "partial" | "failed";
  readonly message: string;
}

const QR_CID_PREFIX = "inspiher-ticket-qr";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export class EmailNotifier {
  public async sendIndividualMemberPasses(options: {
    readonly teamCode: string;
    readonly registration: NormalizedRegistrationData;
    readonly memberTickets: readonly MemberTicketEmailPayload[];
  }): Promise<EmailDispatchResult> {
    const smtp = ServerEnvConfig.getSmtpConfig();
    const deliveredRoles = new Set<RegistrationMemberRole>();

    if (!smtp) {
      const issues = ServerEnvConfig.getSmtpDiagnosticIssues();
      console.warn(
        "[registration] SMTP dispatch skipped: missing or invalid SMTP configuration",
        { teamCode: options.teamCode, issues }
      );
      return {
        allSent: false,
        deliveredCount: 0,
        deliveredRoles,
        status: "failed",
        message:
          "Team saved atomically in database. Email dispatch skipped because SMTP credentials are not configured yet.",
      };
    }

    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: {
        user: smtp.user,
        pass: smtp.appPassword,
      },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
    });

    try {
      for (const ticket of options.memberTickets) {
        try {
          const qrPngBuffer = await QRCode.toBuffer(ticket.qrPayload, {
            type: "png",
            width: 340,
            margin: 2,
            errorCorrectionLevel: "M",
            color: {
              dark: "#0f051c",
              light: "#f5ecff",
            },
          });

          const cid = `${QR_CID_PREFIX}-${ticket.memberOrder}@sltc`;
          const html = this.buildMemberHtmlEmail({
            teamCode: options.teamCode,
            registration: options.registration,
            ticket,
            cid,
          });
          const text = this.buildMemberPlainText({
            teamCode: options.teamCode,
            registration: options.registration,
            ticket,
          });

          await transporter.sendMail({
            from: smtp.from,
            to: ticket.personalEmail,
            subject: `InspiHER{Tech} V5.0 Pass · ${ticket.memberCode} (${options.registration.teamName})`,
            text,
            html,
            attachments: [
              {
                filename: `${ticket.memberCode.replace("#", "-")}.png`,
                content: qrPngBuffer,
                contentType: "image/png",
                cid,
              },
            ],
          });

          deliveredRoles.add(ticket.role);
        } catch (error) {
          const smtpErr = error as {
            readonly code?: string;
            readonly command?: string;
            readonly responseCode?: number;
          };
          console.error("[registration] Member SMTP dispatch failed", {
            teamCode: options.teamCode,
            memberCode: ticket.memberCode,
            code: smtpErr.code ?? "UNKNOWN",
            command: smtpErr.command ?? null,
            responseCode: smtpErr.responseCode ?? null,
            reason:
              error instanceof Error ? error.message : "unknown_smtp_error",
          });
        }
      }
    } finally {
      transporter.close();
    }

    const deliveredCount = deliveredRoles.size;
    const totalCount = options.memberTickets.length;

    if (deliveredCount === totalCount) {
      return {
        allSent: true,
        deliveredCount,
        deliveredRoles,
        status: "sent",
        message: `Individual QR attendance passes emailed to all ${totalCount} team members.`,
      };
    }

    if (deliveredCount > 0) {
      return {
        allSent: false,
        deliveredCount,
        deliveredRoles,
        status: "partial",
        message: `Team saved. ${deliveredCount} of ${totalCount} member emails delivered; remaining members can use their pass codes below.`,
      };
    }

    return {
      allSent: false,
      deliveredCount: 0,
      deliveredRoles,
      status: "failed",
      message:
        "Registration confirmed in database, but email delivery failed transiently. Please save your Team & Member QR Passes below.",
    };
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
          IEEE WIE SLTC · FINAL DAY ATTENDANCE &amp; CERTIFICATE PASS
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
      `InspiHER{Tech} V5.0 — Individual Attendance Pass`,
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

