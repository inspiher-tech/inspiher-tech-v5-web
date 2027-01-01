import type { NormalizedRegistrationData } from "@/lib/registrationValidation";
import type { MemberTicketEmailPayload } from "./EmailNotifier";

export interface PassEmailTemplateInput {
  readonly teamCode: string;
  readonly registration: NormalizedRegistrationData;
  readonly ticket: MemberTicketEmailPayload;
  readonly cid: string;
  readonly supportEmail: string;
  readonly secondarySupportEmail?: string;
}

const FONT_SANS =
  "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const FONT_MONO =
  "'SFMono-Regular',Consolas,'Liberation Mono',Menlo,Courier,monospace";

/**
 * Escapes all dynamic user-supplied values against HTML injection (XSS / attribute breakout).
 */
export function escapeEmailHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeCid(cid: string): string {
  return cid.replace(/[^A-Za-z0-9._-]/g, "");
}

function sanitizeMailtoEmail(email: string): string {
  return email.trim().replace(/[\s<>"']/g, "");
}

/**
 * Builds the executive, responsive, light-and-dark-mode-safe HTML pass email.
 * - Table-based layout (role="presentation", max-width: 600px, width: 100%)
 * - Inline CSS only + safe @media (max-width: 520px) mobile stacking rules
 * - Zero external fonts, zero external images, zero tracking pixels
 * - Strict #FFFFFF padded quiet-zone around a square unclipped QR image
 */
export function buildMemberPassHtmlEmail(
  input: PassEmailTemplateInput
): string {
  const { teamCode, registration, ticket } = input;
  const safeCid = sanitizeCid(input.cid);
  const safeSupportEmail = escapeEmailHtml(input.supportEmail);
  const safeSupportHref = sanitizeMailtoEmail(input.supportEmail);
  const rawSecondary = input.secondarySupportEmail?.trim() ?? "";
  const showSecondary =
    rawSecondary.length > 0 &&
    rawSecondary.toLowerCase() !== input.supportEmail.trim().toLowerCase();
  const secondaryLinkHtml = showSecondary
    ? ` or <a href="mailto:${sanitizeMailtoEmail(rawSecondary)}" style="color:#6D28D9;text-decoration:underline;font-weight:600;">${escapeEmailHtml(rawSecondary)}</a>`
    : "";

  const safeMemberCode = escapeEmailHtml(ticket.memberCode);
  const safeTeamCode = escapeEmailHtml(teamCode);
  const safeTeamName = escapeEmailHtml(registration.teamName);
  const safePreferredName = escapeEmailHtml(ticket.preferredName);
  const safeRoleLabel = escapeEmailHtml(ticket.roleLabel);
  const safeUniversity = escapeEmailHtml(registration.universityName);
  const safeCampusId = escapeEmailHtml(ticket.campusId);

  const preheaderText = `Your InspiHER{Tech} V5.0 pass ${ticket.memberCode} for team ${registration.teamName}. Present the attached QR on Final Competition Day.`;
  const safePreheader = escapeEmailHtml(preheaderText);

  const rosterRows = registration.members
    .map((member, index) => {
      const code = `${teamCode}#${member.memberOrder}`;
      const isRecipient = member.role === ticket.role;
      const isLast = index === registration.members.length - 1;
      const rowBg = isRecipient ? "#F5F0FF" : "#FFFFFF";
      const borderBottom = isLast ? "0" : "1px solid #EAE5F3";

      const youPill = isRecipient
        ? ` <span style="display:inline-block;margin-left:6px;padding:1px 6px;border-radius:999px;background-color:#7226FF;color:#FFFFFF;font-family:${FONT_SANS};font-size:9px;font-weight:700;letter-spacing:0.06em;vertical-align:middle;">YOU</span>`
        : "";

      return `<tr class="roster-row" style="background-color:${rowBg};">
        <td class="roster-cell" style="padding:11px 12px;border-bottom:${borderBottom};font-family:${FONT_MONO};font-size:12px;font-weight:700;color:#6D28D9;word-break:break-word;overflow-wrap:anywhere;vertical-align:top;">
          <span class="m-label" style="display:none;font-family:${FONT_SANS};font-size:10px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#6B6180;margin-right:6px;">PASS:</span>${escapeEmailHtml(code)}${youPill}
        </td>
        <td class="roster-cell" style="padding:11px 10px;border-bottom:${borderBottom};font-family:${FONT_SANS};font-size:11px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;color:#4B3D63;word-break:break-word;overflow-wrap:anywhere;vertical-align:top;">
          <span class="m-label" style="display:none;font-family:${FONT_SANS};font-size:10px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#6B6180;margin-right:6px;">ROLE:</span>${escapeEmailHtml(member.roleLabel)}
        </td>
        <td class="roster-cell" style="padding:11px 10px;border-bottom:${borderBottom};font-family:${FONT_SANS};font-size:13px;font-weight:600;color:#1A102B;word-break:break-word;overflow-wrap:anywhere;vertical-align:top;">
          <span class="m-label" style="display:none;font-family:${FONT_SANS};font-size:10px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#6B6180;margin-right:6px;">CERTIFICATE NAME:</span>${escapeEmailHtml(member.preferredName)}
        </td>
        <td class="roster-cell" style="padding:11px 12px;border-bottom:${borderBottom};font-family:${FONT_MONO};font-size:12px;color:#4B3D63;word-break:break-word;overflow-wrap:anywhere;vertical-align:top;">
          <span class="m-label" style="display:none;font-family:${FONT_SANS};font-size:10px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#6B6180;margin-right:6px;">CAMPUS ID:</span>${escapeEmailHtml(member.campusId)}
        </td>
      </tr>`;
    })
    .join("\n");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <meta name="x-apple-disable-message-reformatting" />
  <meta name="color-scheme" content="light dark" />
  <meta name="supported-color-schemes" content="light dark" />
  <title>InspiHER{Tech} V5.0 Pass &middot; ${safeMemberCode}</title>
  <style type="text/css">
    @media only screen and (max-width: 520px) {
      .outer-pad { padding: 14px 10px !important; }
      .header-pad { padding: 22px 18px 20px !important; }
      .section-pad { padding: 18px 16px !important; }
      .pass-pad { padding: 16px !important; }
      .stack-col { display: block !important; width: 100% !important; max-width: 100% !important; box-sizing: border-box !important; }
      .qr-col { padding: 16px 0 0 0 !important; text-align: center !important; }
      .qr-frame { margin: 0 auto !important; }
      .ticket-code { font-size: 24px !important; }
      .roster-thead { display: none !important; mso-hide: all !important; }
      .roster-row { display: block !important; border-bottom: 1px solid #EAE5F3 !important; padding: 10px 12px !important; }
      .roster-row:last-child { border-bottom: 0 !important; }
      .roster-cell { display: block !important; width: 100% !important; padding: 3px 0 !important; border-bottom: 0 !important; }
      .m-label { display: inline !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#F4F3F8;font-family:${FONT_SANS};color:#1A102B;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:#F4F3F8;">
    ${safePreheader}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;
  </div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;border-collapse:collapse;background-color:#F4F3F8;">
    <tr>
      <td align="center" class="outer-pad" style="padding:28px 16px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;margin:0 auto;border-collapse:separate;border-spacing:0;background-color:#FFFFFF;border:1px solid #E4DFEE;border-radius:16px;overflow:hidden;">
          <!-- Brand accent bar -->
          <tr>
            <td style="height:4px;line-height:4px;font-size:4px;background-color:#7226FF;">&nbsp;</td>
          </tr>
          <!-- Crisp compact dark header -->
          <tr>
            <td class="header-pad" style="padding:26px 28px 24px;background-color:#160828;">
              <div style="font-family:${FONT_MONO};font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#D8B4FE;margin:0 0 10px;">
                InspiHER{Tech} V5.0 &middot; IEEE WIE SLTC
              </div>
              <h1 style="margin:0;font-family:${FONT_SANS};font-size:23px;line-height:1.25;font-weight:700;color:#FFFFFF;word-break:break-word;overflow-wrap:anywhere;">
                Hello ${safePreferredName}, you&rsquo;re registered.
              </h1>
              <p style="margin:8px 0 0;font-family:${FONT_SANS};font-size:14px;line-height:1.55;color:#D5C9E8;word-break:break-word;overflow-wrap:anywhere;">
                Confirmed as <strong style="color:#FFFFFF;">${safeRoleLabel}</strong> for team <strong style="color:#FFFFFF;">${safeTeamName}</strong>. Keep this pass ready for Final Competition Day.
              </p>
            </td>
          </tr>
          <!-- Primary Pass Card -->
          <tr>
            <td class="section-pad" style="padding:24px 28px 12px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;border-collapse:separate;border-spacing:0;background-color:#FAF9FC;border:1px solid #DDD6EC;border-radius:12px;">
                <tr>
                  <td class="pass-pad" style="padding:20px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;border-collapse:collapse;">
                      <tr>
                        <td class="stack-col" style="vertical-align:top;padding-right:16px;">
                          <div style="font-family:${FONT_MONO};font-size:10px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#6B6180;margin:0 0 4px;">
                            MEMBER TICKET CODE
                          </div>
                          <div class="ticket-code" style="font-family:${FONT_MONO};font-size:26px;line-height:1.15;font-weight:700;letter-spacing:0.03em;color:#6D28D9;margin:0 0 14px;word-break:break-all;">
                            ${safeMemberCode}
                          </div>
                          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;border-collapse:collapse;">
                            <tr>
                              <td style="padding:3px 0;font-family:${FONT_SANS};font-size:12px;color:#6B6180;width:112px;vertical-align:top;">Team Code</td>
                              <td style="padding:3px 0;font-family:${FONT_MONO};font-size:12px;font-weight:700;color:#1A102B;word-break:break-word;overflow-wrap:anywhere;">${safeTeamCode}</td>
                            </tr>
                            <tr>
                              <td style="padding:3px 0;font-family:${FONT_SANS};font-size:12px;color:#6B6180;vertical-align:top;">Team Name</td>
                              <td style="padding:3px 0;font-family:${FONT_SANS};font-size:12px;font-weight:600;color:#1A102B;word-break:break-word;overflow-wrap:anywhere;">${safeTeamName}</td>
                            </tr>
                            <tr>
                              <td style="padding:3px 0;font-family:${FONT_SANS};font-size:12px;color:#6B6180;vertical-align:top;">Role</td>
                              <td style="padding:3px 0;font-family:${FONT_SANS};font-size:12px;font-weight:600;color:#1A102B;word-break:break-word;overflow-wrap:anywhere;">${safeRoleLabel}</td>
                            </tr>
                            <tr>
                              <td style="padding:3px 0;font-family:${FONT_SANS};font-size:12px;color:#6B6180;vertical-align:top;">Certificate Name</td>
                              <td style="padding:3px 0;font-family:${FONT_SANS};font-size:12px;font-weight:600;color:#1A102B;word-break:break-word;overflow-wrap:anywhere;">${safePreferredName}</td>
                            </tr>
                            <tr>
                              <td style="padding:3px 0;font-family:${FONT_SANS};font-size:12px;color:#6B6180;vertical-align:top;">Campus ID</td>
                              <td style="padding:3px 0;font-family:${FONT_MONO};font-size:12px;color:#1A102B;word-break:break-word;overflow-wrap:anywhere;">${safeCampusId}</td>
                            </tr>
                            <tr>
                              <td style="padding:3px 0;font-family:${FONT_SANS};font-size:12px;color:#6B6180;vertical-align:top;">University</td>
                              <td style="padding:3px 0;font-family:${FONT_SANS};font-size:12px;color:#1A102B;word-break:break-word;overflow-wrap:anywhere;">${safeUniversity}</td>
                            </tr>
                          </table>
                        </td>
                        <td class="stack-col qr-col" width="168" align="center" style="width:168px;vertical-align:middle;text-align:center;">
                          <table role="presentation" cellspacing="0" cellpadding="0" border="0" class="qr-frame" style="margin:0 0 0 auto;border-collapse:separate;border-spacing:0;background-color:#FFFFFF;border:1px solid #DDD6EC;border-radius:10px;">
                            <tr>
                              <td align="center" style="padding:10px;background-color:#FFFFFF;border-radius:10px;">
                                <img src="cid:${safeCid}" width="144" height="144" alt="QR Attendance Pass for ${safeMemberCode}" style="display:block;width:144px;height:144px;border:0;outline:none;text-decoration:none;border-radius:0;background-color:#FFFFFF;" />
                              </td>
                            </tr>
                          </table>
                          <div style="font-family:${FONT_MONO};font-size:10px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#6B6180;margin-top:8px;">
                            SCAN AT DESK
                          </div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Team Roster -->
          <tr>
            <td class="section-pad" style="padding:12px 28px 12px;">
              <div style="font-family:${FONT_MONO};font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#6D28D9;margin:0 0 8px;">
                TEAM ROSTER (${registration.teamSize} MEMBERS)
              </div>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;table-layout:fixed;border-collapse:collapse;border:1px solid #E4DFEE;border-radius:10px;overflow:hidden;">
                <thead class="roster-thead">
                  <tr style="background-color:#F4F1FA;">
                    <th align="left" width="27%" style="width:27%;padding:9px 12px;border-bottom:1px solid #DDD6EC;font-family:${FONT_SANS};font-size:10px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#4B3D63;">Pass</th>
                    <th align="left" width="20%" style="width:20%;padding:9px 10px;border-bottom:1px solid #DDD6EC;font-family:${FONT_SANS};font-size:10px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#4B3D63;">Role</th>
                    <th align="left" width="32%" style="width:32%;padding:9px 10px;border-bottom:1px solid #DDD6EC;font-family:${FONT_SANS};font-size:10px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#4B3D63;">Certificate Name</th>
                    <th align="left" width="21%" style="width:21%;padding:9px 12px;border-bottom:1px solid #DDD6EC;font-family:${FONT_SANS};font-size:10px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#4B3D63;">Campus ID</th>
                  </tr>
                </thead>
                <tbody>
                  ${rosterRows}
                </tbody>
              </table>
            </td>
          </tr>
          <!-- Final Day Check-In Mini-Checklist -->
          <tr>
            <td class="section-pad" style="padding:8px 28px 20px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;border-collapse:collapse;background-color:#FAF9FC;border:1px solid #EAE5F3;border-left:3px solid #7226FF;">
                <tr>
                  <td style="padding:14px 16px;">
                    <div style="font-family:${FONT_MONO};font-size:10px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#4B3D63;margin:0 0 8px;">
                      FINAL DAY CHECK-IN
                    </div>
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;border-collapse:collapse;">
                      <tr>
                        <td width="16" style="width:16px;padding:2px 0;font-family:${FONT_SANS};font-size:12px;font-weight:700;color:#7226FF;vertical-align:top;">&bull;</td>
                        <td style="padding:2px 0;font-family:${FONT_SANS};font-size:12px;line-height:1.5;color:#3E3352;">Bring this individual QR pass (or your saved Team PDF) for verification at the registration desk.</td>
                      </tr>
                      <tr>
                        <td width="16" style="width:16px;padding:2px 0;font-family:${FONT_SANS};font-size:12px;font-weight:700;color:#7226FF;vertical-align:top;">&bull;</td>
                        <td style="padding:2px 0;font-family:${FONT_SANS};font-size:12px;line-height:1.5;color:#3E3352;">Keep your screen brightness high when scanning and save this email offline in case mobile signal is weak.</td>
                      </tr>
                      <tr>
                        <td width="16" style="width:16px;padding:2px 0;font-family:${FONT_SANS};font-size:12px;font-weight:700;color:#7226FF;vertical-align:top;">&bull;</td>
                        <td style="padding:2px 0;font-family:${FONT_SANS};font-size:12px;line-height:1.5;color:#3E3352;word-break:break-word;overflow-wrap:anywhere;">Official certificates will be issued under <strong style="color:#1A102B;">${safePreferredName}</strong>.</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td class="section-pad" style="padding:16px 28px 22px;background-color:#FAF9FC;border-top:1px solid #EAE5F3;">
              <p style="margin:0;font-family:${FONT_SANS};font-size:12px;line-height:1.55;color:#5A4E70;">
                Need delegate support? Reply to this email or write to <a href="mailto:${safeSupportHref}" style="color:#6D28D9;text-decoration:underline;font-weight:600;">${safeSupportEmail}</a>${secondaryLinkHtml}.
              </p>
              <p style="margin:6px 0 0;font-family:${FONT_MONO};font-size:10px;line-height:1.45;color:#7D7194;">
                InspiHER{Tech} V5.0 &middot; IEEE WIE Student Branch Affinity Group of SLTC
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Builds the matching plain-text email fallback with every pass detail and roster row.
 */
export function buildMemberPassPlainText(
  input: PassEmailTemplateInput
): string {
  const { teamCode, registration, ticket, supportEmail, secondarySupportEmail } =
    input;
  const trimmedSecondary = secondarySupportEmail?.trim() ?? "";
  const secondaryPlainSuffix =
    trimmedSecondary.length > 0 &&
    trimmedSecondary.toLowerCase() !== supportEmail.trim().toLowerCase()
      ? ` or ${trimmedSecondary}`
      : "";
  const rosterLines = registration.members.map((member) => {
    const code = `${teamCode}#${member.memberOrder}`;
    const youTag = member.role === ticket.role ? " [YOU]" : "";
    return `  - ${code}${youTag} | ${member.roleLabel} | ${member.preferredName} | ID: ${member.campusId}`;
  });

  return [
    "InspiHER{Tech} V5.0 — IEEE WIE SLTC",
    "Official Final Day Attendance & Certificate Pass",
    "--------------------------------------------------",
    `Hello ${ticket.preferredName}, you're registered.`,
    "",
    `Member Ticket Code : ${ticket.memberCode}`,
    `Team Code          : ${teamCode}`,
    `Team Name          : ${registration.teamName}`,
    `Role               : ${ticket.roleLabel}`,
    `Certificate Name   : ${ticket.preferredName}`,
    `Campus ID          : ${ticket.campusId}`,
    `University         : ${registration.universityName}`,
    "",
    `TEAM ROSTER (${registration.teamSize} MEMBERS):`,
    ...rosterLines,
    "",
    "FINAL DAY CHECK-IN:",
    "- Bring this individual QR pass (attached PNG) or your saved Team PDF to the registration desk.",
    "- Keep your screen brightness high when scanning and save this email offline.",
    `- Official certificates will be issued under: ${ticket.preferredName}`,
    "",
    `Need delegate support? Reply to this email or contact ${supportEmail}${secondaryPlainSuffix}.`,
    "IEEE WIE Student Branch Affinity Group of SLTC",
  ].join("\n");
}

