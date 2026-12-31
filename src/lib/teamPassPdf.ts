import type { RegistrationConfirmationData } from "@/types/registration";

const A4_PDF_WIDTH_PT = 595.28;
const A4_PDF_HEIGHT_PT = 841.89;
const CANVAS_WIDTH = 1240;
const CANVAS_HEIGHT = 1754;

/**
 * Wraps a JPEG byte stream into a standards-compliant single-page PDF 1.4
 * binary with exact byte-offset xref table (zero external dependencies).
 */
export function buildSingleImagePdf(
  jpegBytes: Uint8Array,
  imageWidthPx: number,
  imageHeightPx: number
): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let currentOffset = 0;
  const objectOffsets: number[] = [0]; // object 0 is the free head

  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    currentOffset += bytes.byteLength;
  };
  const pushText = (text: string) => pushBytes(encoder.encode(text));

  const startObj = (id: number) => {
    objectOffsets[id] = currentOffset;
    pushText(`${id} 0 obj\n`);
  };
  const endObj = () => pushText("\nendobj\n");

  // PDF header with binary marker bytes
  pushText("%PDF-1.4\n");
  pushBytes(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  // 1: Catalog
  startObj(1);
  pushText("<< /Type /Catalog /Pages 2 0 R >>");
  endObj();

  // 2: Pages
  startObj(2);
  pushText("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  endObj();

  // 3: Page (A4 portrait)
  startObj(3);
  pushText(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_PDF_WIDTH_PT.toFixed(2)} ${A4_PDF_HEIGHT_PT.toFixed(2)}] ` +
      `/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`
  );
  endObj();

  // 4: Embedded JPEG XObject
  startObj(4);
  pushText(
    `<< /Type /XObject /Subtype /Image /Width ${Math.round(imageWidthPx)} /Height ${Math.round(imageHeightPx)} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.byteLength} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushText("\nendstream");
  endObj();

  // 5: Content stream drawing Im0 full-bleed across the A4 page
  const contentStream = `q\n${A4_PDF_WIDTH_PT.toFixed(2)} 0 0 ${A4_PDF_HEIGHT_PT.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`;
  const contentBytes = encoder.encode(contentStream);
  startObj(5);
  pushText(`<< /Length ${contentBytes.byteLength} >>\nstream\n`);
  pushBytes(contentBytes);
  pushText("endstream");
  endObj();

  // XRef table
  const xrefOffset = currentOffset;
  const totalObjects = objectOffsets.length;
  pushText(`xref\n0 ${totalObjects}\n`);
  pushText("0000000000 65535 f \n");
  for (let i = 1; i < totalObjects; i += 1) {
    const off = String(objectOffsets[i] ?? 0).padStart(10, "0");
    pushText(`${off} 00000 n \n`);
  }

  pushText(
    `trailer\n<< /Size ${totalObjects} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );

  const output = new Uint8Array(currentOffset);
  let cursor = 0;
  for (const chunk of chunks) {
    output.set(chunk, cursor);
    cursor += chunk.byteLength;
  }
  return output;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to decode QR pass image."));
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];

  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        if (lines.length === maxLines) {
          let last = lines[maxLines - 1] ?? "";
          while (last.length > 3 && ctx.measureText(`${last}…`).width > maxWidth) {
            last = last.slice(0, -1);
          }
          lines[maxLines - 1] = `${last}…`;
          return lines;
        }
      }
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

function fitTextSingleLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 3 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

function formatRegisteredDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Colombo",
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

async function dataUrlToJpegBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((b) => resolve(b), "image/jpeg", 0.94);
  });
  if (blob) {
    return new Uint8Array(await blob.arrayBuffer());
  }
  const dataUrl = canvas.toDataURL("image/jpeg", 0.94);
  const base64 = dataUrl.split(",")[1] ?? "";
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function generateTeamPassPdfBytes(
  confirmation: RegistrationConfirmationData
): Promise<Uint8Array> {
  const [teamQrImg, memberQrImgs] = await Promise.all([
    loadImage(confirmation.qrCodeDataUrl),
    Promise.all(confirmation.members.map((m) => loadImage(m.qrCodeDataUrl))),
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to initialize canvas for PDF generation.");
  }

  // Deep dark-violet canvas base
  ctx.fillStyle = "#0F051C";
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Subtle ambient radial glows (matching V5.0 theme)
  const topGlow = ctx.createRadialGradient(
    CANVAS_WIDTH - 120,
    80,
    20,
    CANVAS_WIDTH - 120,
    80,
    680
  );
  topGlow.addColorStop(0, "rgba(182, 109, 255, 0.28)");
  topGlow.addColorStop(0.55, "rgba(114, 38, 255, 0.12)");
  topGlow.addColorStop(1, "rgba(15, 5, 28, 0)");
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  const bottomGlow = ctx.createRadialGradient(
    140,
    CANVAS_HEIGHT - 120,
    20,
    140,
    CANVAS_HEIGHT - 120,
    620
  );
  bottomGlow.addColorStop(0, "rgba(240, 66, 255, 0.18)");
  bottomGlow.addColorStop(1, "rgba(15, 5, 28, 0)");
  ctx.fillStyle = bottomGlow;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Subtle grid lines
  ctx.strokeStyle = "rgba(216, 180, 254, 0.04)";
  ctx.lineWidth = 1;
  for (let x = 80; x < CANVAS_WIDTH; x += 80) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, CANVAS_HEIGHT);
    ctx.stroke();
  }
  for (let y = 80; y < CANVAS_HEIGHT; y += 80) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(CANVAS_WIDTH, y);
    ctx.stroke();
  }

  // Outer sleek frame
  drawRoundedRect(ctx, 42, 42, CANVAS_WIDTH - 84, CANVAS_HEIGHT - 84, 36);
  ctx.strokeStyle = "rgba(216, 180, 254, 0.18)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Top gradient bar
  const topBar = ctx.createLinearGradient(72, 42, CANVAS_WIDTH - 72, 42);
  topBar.addColorStop(0, "#7226FF");
  topBar.addColorStop(0.5, "#B66DFF");
  topBar.addColorStop(1, "#F042FF");
  ctx.fillStyle = topBar;
  drawRoundedRect(ctx, 88, 42, CANVAS_WIDTH - 176, 6, 3);
  ctx.fill();

  const padX = 88;
  const contentW = CANVAS_WIDTH - padX * 2;

  // Header
  ctx.fillStyle = "#B66DFF";
  ctx.font = '600 20px "Courier New", ui-monospace, monospace';
  ctx.fillText("INSPIHER{TECH} V5.0  ·  OFFICIAL TEAM PASS", padX, 118);

  ctx.fillStyle = "#F5ECFF";
  ctx.font = '700 62px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText("InspiHER{Tech}", padX, 188);
  const wordW = ctx.measureText("InspiHER{Tech} ").width;
  ctx.fillStyle = "#F042FF";
  ctx.fillText("V5.0", padX + wordW, 188);

  ctx.fillStyle = "#BFAED6";
  ctx.font = '400 24px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText(
    "An Agentic AI Coding Competition · IEEE WIE Student Branch Affinity Group of SLTC",
    padX,
    228
  );

  // Team Summary Card
  const teamCardY = 266;
  const teamCardH = 300;
  const teamGrad = ctx.createLinearGradient(
    padX,
    teamCardY,
    padX + contentW,
    teamCardY + teamCardH
  );
  teamGrad.addColorStop(0, "#2A0F4D");
  teamGrad.addColorStop(1, "#16072A");
  drawRoundedRect(ctx, padX, teamCardY, contentW, teamCardH, 28);
  ctx.fillStyle = teamGrad;
  ctx.fill();
  ctx.strokeStyle = "rgba(216, 180, 254, 0.28)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Dashed divider inside team card
  const teamDividerX = padX + contentW - 296;
  ctx.save();
  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = "rgba(216, 180, 254, 0.3)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(teamDividerX, teamCardY + 34);
  ctx.lineTo(teamDividerX, teamCardY + teamCardH - 34);
  ctx.stroke();
  ctx.restore();

  // Team card text (left)
  const teamTextMaxW = teamDividerX - padX - 66;
  ctx.fillStyle = "#BFAED6";
  ctx.font = '600 18px "Courier New", ui-monospace, monospace';
  ctx.fillText("OFFICIAL TEAM CODE", padX + 40, teamCardY + 58);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = '700 54px "Courier New", ui-monospace, monospace';
  ctx.fillText(confirmation.teamCode, padX + 40, teamCardY + 118);

  ctx.fillStyle = "#F5ECFF";
  ctx.font = '600 28px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText(
    fitTextSingleLine(
      ctx,
      `${confirmation.teamName}  (${confirmation.teamSize} Members)`,
      teamTextMaxW
    ),
    padX + 40,
    teamCardY + 174
  );

  ctx.fillStyle = "#D8B4FE";
  ctx.font = '400 22px system-ui, -apple-system, "Segoe UI", sans-serif';
  const uniLines = wrapTextLines(ctx, confirmation.universityName, teamTextMaxW, 2);
  uniLines.forEach((line, idx) => {
    ctx.fillText(line, padX + 40, teamCardY + 214 + idx * 28);
  });

  ctx.fillStyle = "#BFAED6";
  ctx.font = '400 18px "Courier New", ui-monospace, monospace';
  ctx.fillText(
    `Registered: ${formatRegisteredDate(confirmation.registeredAtIso)} SLST`,
    padX + 40,
    teamCardY + teamCardH - 26
  );

  // Team QR Box (right)
  const teamQrBoxSize = 228;
  const teamQrBoxX = teamDividerX + 34;
  const teamQrBoxY = teamCardY + (teamCardH - teamQrBoxSize) / 2;
  drawRoundedRect(ctx, teamQrBoxX, teamQrBoxY, teamQrBoxSize, teamQrBoxSize, 20);
  ctx.fillStyle = "#F5ECFF";
  ctx.fill();
  ctx.drawImage(
    teamQrImg,
    teamQrBoxX + 14,
    teamQrBoxY + 14,
    teamQrBoxSize - 28,
    teamQrBoxSize - 28
  );

  // Section header
  const membersStartLabelY = 626;
  ctx.fillStyle = "#B66DFF";
  ctx.font = '600 19px "Courier New", ui-monospace, monospace';
  ctx.fillText("INDIVIDUAL ATTENDEE PASSES", padX, membersStartLabelY);

  ctx.strokeStyle = "rgba(216, 180, 254, 0.2)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX + 332, membersStartLabelY - 6);
  ctx.lineTo(padX + contentW, membersStartLabelY - 6);
  ctx.stroke();

  // Member Cards
  const members = confirmation.members;
  const availableH = 856;
  const cardGap = 24;
  const memberCardH =
    members.length >= 3
      ? Math.floor((availableH - cardGap * 2) / 3)
      : Math.min(310, Math.floor((availableH - cardGap) / 2));

  let memberY = membersStartLabelY + 34;
  members.forEach((member, idx) => {
    const qrImg = memberQrImgs[idx];
    drawRoundedRect(ctx, padX, memberY, contentW, memberCardH, 24);
    ctx.fillStyle = "rgba(216, 180, 254, 0.055)";
    ctx.fill();
    ctx.strokeStyle = "rgba(216, 180, 254, 0.22)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Accent strip on left edge
    drawRoundedRect(ctx, padX, memberY + 26, 6, memberCardH - 52, 3);
    ctx.fillStyle = idx === 0 ? "#F042FF" : "#B66DFF";
    ctx.fill();

    const qrBoxSize = Math.min(204, memberCardH - 52);
    const qrBoxX = padX + contentW - qrBoxSize - 28;
    const qrBoxY = memberY + (memberCardH - qrBoxSize) / 2;

    // QR frame
    drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 16);
    ctx.fillStyle = "#F5ECFF";
    ctx.fill();
    if (qrImg) {
      ctx.drawImage(
        qrImg,
        qrBoxX + 10,
        qrBoxY + 10,
        qrBoxSize - 20,
        qrBoxSize - 20
      );
    }

    const textX = padX + 38;
    const textMaxW = qrBoxX - textX - 30;

    // Role & Pass Code row
    ctx.fillStyle = idx === 0 ? "#F042FF" : "#B66DFF";
    ctx.font = '700 18px "Courier New", ui-monospace, monospace';
    ctx.fillText(
      `#${member.memberOrder}  ${member.roleLabel.toUpperCase()}`,
      textX,
      memberY + 46
    );

    ctx.fillStyle = "#E9D5FF";
    ctx.font = '700 22px "Courier New", ui-monospace, monospace';
    const codeW = ctx.measureText(member.memberCode).width;
    ctx.fillText(member.memberCode, qrBoxX - 30 - codeW, memberY + 46);

    // Preferred Name
    ctx.fillStyle = "#FFFFFF";
    ctx.font = '700 34px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillText(
      fitTextSingleLine(ctx, member.preferredName, textMaxW),
      textX,
      memberY + 100
    );

    // Details
    ctx.fillStyle = "#BFAED6";
    ctx.font = '400 21px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillText(
      fitTextSingleLine(ctx, `Campus ID:  ${member.campusId}`, textMaxW),
      textX,
      memberY + 146
    );
    ctx.fillText(
      fitTextSingleLine(ctx, `Email:  ${member.personalEmail}`, textMaxW),
      textX,
      memberY + 180
    );
    ctx.fillText(
      fitTextSingleLine(ctx, `WhatsApp:  ${member.whatsappNumber}`, textMaxW),
      textX,
      memberY + 214
    );

    memberY += memberCardH + cardGap;
  });

  // Footer Instructions Box
  const footBoxY = 1528;
  const footBoxH = 148;
  drawRoundedRect(ctx, padX, footBoxY, contentW, footBoxH, 22);
  ctx.fillStyle = "rgba(114, 38, 255, 0.12)";
  ctx.fill();
  ctx.strokeStyle = "rgba(216, 180, 254, 0.2)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = "#7BE0B0";
  ctx.font = '600 18px "Courier New", ui-monospace, monospace';
  ctx.fillText("CHECK-IN INSTRUCTIONS", padX + 32, footBoxY + 42);

  ctx.fillStyle = "#F5ECFF";
  ctx.font = '400 21px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText(
    "Present either the Team QR (to check in together) or your individual pass QR at the registration desk.",
    padX + 32,
    footBoxY + 80
  );

  ctx.fillStyle = "#BFAED6";
  ctx.font = '400 19px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText(
    "Venue: FF8 Hall, SLTC Premises, Padukka, Sri Lanka   ·   Support: sltcieeewie@gmail.com",
    padX + 32,
    footBoxY + 118
  );

  const jpegBytes = await dataUrlToJpegBytes(canvas);
  return buildSingleImagePdf(jpegBytes, CANVAS_WIDTH, CANVAS_HEIGHT);
}

export async function downloadTeamPassPdf(
  confirmation: RegistrationConfirmationData
): Promise<string> {
  const pdfBytes = await generateTeamPassPdfBytes(confirmation);
  const safeCode = confirmation.teamCode
    .replace(/[^A-Za-z0-9_-]/g, "")
    .toUpperCase();
  const fileName = `InspiHER-V5-${safeCode || "TEAM-PASS"}.pdf`;

  const blob = new Blob([pdfBytes.buffer.slice(pdfBytes.byteOffset, pdfBytes.byteOffset + pdfBytes.byteLength) as ArrayBuffer], {
    type: "application/pdf",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return fileName;
}
