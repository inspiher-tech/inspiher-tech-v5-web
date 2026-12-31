import crypto from "node:crypto";
import { z } from "zod";
import { ServerEnvConfig } from "@/server/config/env";
import type { CheckinOperatorSession, OperatorRole } from "@/types/checkin";
import { ConfigurationError } from "../registration/errors";
import { OperatorRoleSchema, resolveOperatorRole } from "./OperatorRoles";

const SessionPayloadSchema = z.object({
  sub: z.string().trim().min(2).max(64),
  name: z.string().trim().min(1).max(80),
  role: OperatorRoleSchema.optional(),
  iat: z.number().int().positive(),
  exp: z.number().int().positive(),
  jti: z.string().uuid(),
});

export class SessionTokenService {
  public issueSessionToken(operator: {
    readonly username: string;
    readonly displayName: string;
    readonly role?: OperatorRole;
  }): {
    readonly token: string;
    readonly cookieName: string;
    readonly ttlSeconds: number;
    readonly session: CheckinOperatorSession;
  } {
    const config = ServerEnvConfig.getCheckinAuthConfig();
    if (!config) {
      console.error("[checkin-auth] Session signing misconfigured", {
        issues: ServerEnvConfig.getCheckinAuthDiagnosticIssues(),
      });
      throw new ConfigurationError(
        "Check-in authentication is currently unavailable. Please contact an organizer."
      );
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const resolvedRole = resolveOperatorRole(operator.username, operator.role);
    const session: CheckinOperatorSession = {
      sub: operator.username,
      name: operator.displayName,
      role: resolvedRole,
      iat: nowSec,
      exp: nowSec + config.sessionTtlSeconds,
      jti: crypto.randomUUID(),
    };

    const encodedPayload = Buffer.from(
      JSON.stringify(session),
      "utf8"
    ).toString("base64url");
    const sig = crypto
      .createHmac("sha256", config.sessionSecret)
      .update(encodedPayload)
      .digest("base64url");

    return {
      token: `${encodedPayload}.${sig}`,
      cookieName: config.cookieName,
      ttlSeconds: config.sessionTtlSeconds,
      session,
    };
  }

  public verifySessionToken(
    rawToken: string | undefined | null
  ): CheckinOperatorSession | null {
    if (!rawToken) return null;

    const config = ServerEnvConfig.getCheckinAuthConfig();
    if (!config) return null;

    const trimmed = rawToken.trim();
    const dotIndex = trimmed.indexOf(".");
    if (
      dotIndex <= 0 ||
      dotIndex === trimmed.length - 1 ||
      trimmed.indexOf(".", dotIndex + 1) !== -1
    ) {
      return null;
    }

    const encodedPayload = trimmed.slice(0, dotIndex);
    const providedSig = trimmed.slice(dotIndex + 1);

    let providedSigBuf: Buffer;
    let payloadStr: string;
    try {
      providedSigBuf = Buffer.from(providedSig, "base64url");
      payloadStr = Buffer.from(encodedPayload, "base64url").toString("utf8");
    } catch {
      return null;
    }

    const expectedSigBuf = crypto
      .createHmac("sha256", config.sessionSecret)
      .update(encodedPayload)
      .digest();

    if (
      providedSigBuf.length !== expectedSigBuf.length ||
      !crypto.timingSafeEqual(providedSigBuf, expectedSigBuf)
    ) {
      return null;
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(payloadStr) as unknown;
    } catch {
      return null;
    }

    const parsed = SessionPayloadSchema.safeParse(parsedJson);
    if (!parsed.success) {
      return null;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (parsed.data.exp <= nowSec) {
      return null;
    }

    const matchedOperator = config.operators.find(
      (op) => op.username === parsed.data.sub.toLowerCase()
    );
    if (!matchedOperator) {
      return null;
    }

    // Always resolve authoritative role server-side (also stays backward-compatible
    // with existing signed HttpOnly cookies issued before `role` was included).
    return {
      ...parsed.data,
      role: resolveOperatorRole(parsed.data.sub, matchedOperator.role),
    };
  }

  public static sanitizeNextPath(rawNext: unknown): string {
    if (typeof rawNext !== "string") {
      return "/checkin";
    }
    const trimmed = rawNext.trim();
    // Prevent open redirects (must strictly match /checkin, /checkin?..., or /checkin/...)
    const isCheckinPath =
      trimmed === "/checkin" ||
      trimmed.startsWith("/checkin?") ||
      trimmed.startsWith("/checkin/");
    if (
      !isCheckinPath ||
      trimmed.startsWith("//") ||
      trimmed.includes("\\") ||
      /[\u0000-\u001F\u007F]/.test(trimmed)
    ) {
      return "/checkin";
    }
    return trimmed;
  }
}

