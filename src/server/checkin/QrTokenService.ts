import crypto from "node:crypto";
import { z } from "zod";
import { ServerEnvConfig } from "@/server/config/env";
import type { CheckinSource } from "@/types/checkin";
import { ConfigurationError, RegistrationHttpError } from "../registration/errors";

const MEMBER_CODE_REGEX = /^INSPT-\d{4,}#[1-3]$/;
const TEAM_CODE_REGEX = /^INSPT-\d{4,}$/;
const FLEX_TEAM_CODE_REGEX = /^(?:INSPT|INPT)-?(\d{1,6})$/i;
const FLEX_MEMBER_CODE_REGEX = /^(?:INSPT|INPT)-?(\d{1,6})#([1-3])$/i;

const SignedMemberQrPayloadSchema = z.object({
  v: z.literal(1),
  kind: z.literal("member").optional(),
  mc: z.string().trim().regex(MEMBER_CODE_REGEX),
  tc: z.string().trim().regex(TEAM_CODE_REGEX),
  mo: z.union([z.literal(1), z.literal(2), z.literal(3)]),
});

const SignedTeamQrPayloadSchema = z.object({
  v: z.literal(1),
  kind: z.literal("team"),
  tc: z.string().trim().regex(TEAM_CODE_REGEX),
});

export type SignedMemberQrPayload = z.infer<typeof SignedMemberQrPayloadSchema>;
export type SignedTeamQrPayload = z.infer<typeof SignedTeamQrPayloadSchema>;
export type SignedQrPayload = SignedMemberQrPayload | SignedTeamQrPayload;

export type VerifiedCheckinTarget =
  | {
      readonly kind: "member";
      readonly memberCode: string;
      readonly teamCode: string;
      readonly source: CheckinSource;
    }
  | {
      readonly kind: "team";
      readonly teamCode: string;
      readonly source: CheckinSource;
    };

export function normalizeCodePrefix(raw: string): string {
  const trimmed = raw.trim().toUpperCase();
  const memberMatch = trimmed.match(FLEX_MEMBER_CODE_REGEX);
  if (memberMatch) {
    const num = (memberMatch[1] ?? "").padStart(4, "0");
    return `INSPT-${num}#${memberMatch[2]}`;
  }
  const teamMatch = trimmed.match(FLEX_TEAM_CODE_REGEX);
  if (teamMatch) {
    const num = (teamMatch[1] ?? "").padStart(4, "0");
    return `INSPT-${num}`;
  }
  return trimmed;
}

export class InvalidQrTokenError extends RegistrationHttpError {
  public readonly attemptedCode: string;

  public constructor(message = "Invalid or tampered QR pass.", attemptedCode = "INVALID") {
    super({
      message,
      statusCode: 400,
      code: "INVALID_REQUEST",
    });
    this.name = "InvalidQrTokenError";
    this.attemptedCode = attemptedCode;
  }
}

export class QrTokenService {
  private getSecret(): string {
    const secret = ServerEnvConfig.getQrSigningSecret();
    if (!secret) {
      throw new ConfigurationError(
        "QR signing secret is not configured. Add a 32+ character QR_SIGNING_SECRET on the server."
      );
    }
    return secret;
  }

  public signPayload(payload: {
    readonly memberCode: string;
    readonly teamCode: string;
    readonly memberOrder: 1 | 2 | 3;
  }): string {
    const secret = this.getSecret();
    const structured: SignedMemberQrPayload = {
      v: 1,
      mc: payload.memberCode,
      tc: payload.teamCode,
      mo: payload.memberOrder,
    };
    const encodedPayload = Buffer.from(
      JSON.stringify(structured),
      "utf8"
    ).toString("base64url");
    const sig = crypto
      .createHmac("sha256", secret)
      .update(encodedPayload)
      .digest("base64url");

    return `${encodedPayload}.${sig}`;
  }

  public signTeamPayload(payload: { readonly teamCode: string }): string {
    const secret = this.getSecret();
    const normalizedTeamCode = normalizeCodePrefix(payload.teamCode);
    if (!TEAM_CODE_REGEX.test(normalizedTeamCode)) {
      throw new InvalidQrTokenError("Invalid team code for QR signing.", normalizedTeamCode);
    }
    const structured: SignedTeamQrPayload = {
      v: 1,
      kind: "team",
      tc: normalizedTeamCode,
    };
    const encodedPayload = Buffer.from(
      JSON.stringify(structured),
      "utf8"
    ).toString("base64url");
    const sig = crypto
      .createHmac("sha256", secret)
      .update(encodedPayload)
      .digest("base64url");

    return `${encodedPayload}.${sig}`;
  }

  public buildSignedCheckinUrl(options: {
    readonly baseUrl: string;
    readonly memberCode: string;
    readonly teamCode: string;
    readonly memberOrder: 1 | 2 | 3;
  }): string {
    const token = this.signPayload({
      memberCode: options.memberCode,
      teamCode: options.teamCode,
      memberOrder: options.memberOrder,
    });
    const cleanOrigin = options.baseUrl.replace(/\/+$/, "");
    return `${cleanOrigin}/checkin?t=${encodeURIComponent(token)}`;
  }

  public buildSignedTeamCheckinUrl(options: {
    readonly baseUrl: string;
    readonly teamCode: string;
  }): string {
    const token = this.signTeamPayload({ teamCode: options.teamCode });
    const cleanOrigin = options.baseUrl.replace(/\/+$/, "");
    return `${cleanOrigin}/checkin?t=${encodeURIComponent(token)}`;
  }

  public verifySignedToken(tokenRaw: string): SignedQrPayload {
    const secret = this.getSecret();
    const trimmed = tokenRaw.trim();
    const dotIndex = trimmed.indexOf(".");
    if (
      dotIndex <= 0 ||
      dotIndex === trimmed.length - 1 ||
      trimmed.indexOf(".", dotIndex + 1) !== -1
    ) {
      throw new InvalidQrTokenError("Malformed QR pass signature format.");
    }

    const encodedPayload = trimmed.slice(0, dotIndex);
    const providedSig = trimmed.slice(dotIndex + 1);

    let providedSigBuf: Buffer;
    let payloadRaw: string;
    try {
      providedSigBuf = Buffer.from(providedSig, "base64url");
      payloadRaw = Buffer.from(encodedPayload, "base64url").toString("utf8");
    } catch {
      throw new InvalidQrTokenError("Corrupted QR token encoding.");
    }

    const expectedSigBuf = crypto
      .createHmac("sha256", secret)
      .update(encodedPayload)
      .digest();

    if (
      providedSigBuf.length !== expectedSigBuf.length ||
      !crypto.timingSafeEqual(providedSigBuf, expectedSigBuf)
    ) {
      throw new InvalidQrTokenError("QR pass signature verification failed.");
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(payloadRaw) as unknown;
    } catch {
      throw new InvalidQrTokenError("Invalid QR token payload.");
    }

    const validatedTeam = SignedTeamQrPayloadSchema.safeParse(parsedJson);
    if (validatedTeam.success) {
      return validatedTeam.data;
    }

    const validatedMember = SignedMemberQrPayloadSchema.safeParse(parsedJson);
    if (
      !validatedMember.success ||
      validatedMember.data.mc !== `${validatedMember.data.tc}#${validatedMember.data.mo}`
    ) {
      throw new InvalidQrTokenError("Invalid QR ticket structure.");
    }

    return validatedMember.data;
  }

  public parseAndVerifyInput(
    rawInput: string,
    preferredSource?: CheckinSource
  ): VerifiedCheckinTarget {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      throw new InvalidQrTokenError("Empty QR pass or ticket code.");
    }

    // 1. Check for URL format (/checkin?t=... or https://.../checkin?t=...)
    const tokenFromUrl = this.tryExtractTokenFromUrl(trimmed);
    if (tokenFromUrl !== null) {
      const verified = this.verifySignedToken(tokenFromUrl);
      if (verified.kind === "team") {
        return {
          kind: "team",
          teamCode: verified.tc,
          source: preferredSource ?? "qr_url",
        };
      }
      return {
        kind: "member",
        memberCode: verified.mc,
        teamCode: verified.tc,
        source: preferredSource ?? "qr_url",
      };
    }

    // 2. If it contains a dot with base64url structure, verify strictly as signed token
    if (/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(trimmed)) {
      const verified = this.verifySignedToken(trimmed);
      if (verified.kind === "team") {
        return {
          kind: "team",
          teamCode: verified.tc,
          source: preferredSource ?? "qr_camera",
        };
      }
      return {
        kind: "member",
        memberCode: verified.mc,
        teamCode: verified.tc,
        source: preferredSource ?? "qr_camera",
      };
    }

    // 3. Raw organizer manual entry code (e.g. INSPT-0001#1, INPT-0001#1, INSPT-0001, INPT-0001)
    const normalizedCode = normalizeCodePrefix(trimmed);
    if (MEMBER_CODE_REGEX.test(normalizedCode)) {
      const [teamCode] = normalizedCode.split("#");
      return {
        kind: "member",
        memberCode: normalizedCode,
        teamCode: teamCode ?? "UNKNOWN",
        source: preferredSource ?? "manual_code",
      };
    }
    if (TEAM_CODE_REGEX.test(normalizedCode)) {
      return {
        kind: "team",
        teamCode: normalizedCode,
        source: preferredSource ?? "manual_code",
      };
    }

    // 4. Reject unsigned legacy JSON QR payloads — only HMAC-signed tokens are accepted
    if (trimmed.startsWith("{")) {
      throw new InvalidQrTokenError(
        "Unsigned legacy QR passes are disabled. Please scan an official signed QR pass or use manual lookup."
      );
    }

    throw new InvalidQrTokenError("Unrecognized QR pass or ticket format.");
  }

  private tryExtractTokenFromUrl(raw: string): string | null {
    if (
      !raw.startsWith("http://") &&
      !raw.startsWith("https://") &&
      !raw.startsWith("/checkin")
    ) {
      return null;
    }

    try {
      const url = raw.startsWith("/")
        ? new URL(raw, "https://placeholder.local")
        : new URL(raw);
      if (!url.pathname.endsWith("/checkin")) {
        return null;
      }
      const token = url.searchParams.get("t");
      if (token === null) {
        throw new InvalidQrTokenError("Missing QR token parameter in check-in URL.");
      }
      return token;
    } catch (error) {
      if (error instanceof InvalidQrTokenError) {
        throw error;
      }
      return null;
    }
  }
}

