import crypto from "node:crypto";
import { z } from "zod";
import { ServerEnvConfig, type CheckinOperatorConfig } from "@/server/config/env";
import type { OperatorRole } from "@/types/checkin";
import { ConfigurationError } from "../registration/errors";
import { resolveOperatorRole } from "./OperatorRoles";

const LoginInputSchema = z.object({
  username: z
    .string()
    .trim()
    .min(1, "Username is required.")
    .max(64)
    .transform((v) => v.toLowerCase()),
  password: z.string().min(1, "Password is required.").max(128),
});

export interface AuthenticatedOperator {
  readonly username: string;
  readonly displayName: string;
  readonly role: OperatorRole;
}

const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 } as const;

// Precomputed valid scrypt format used strictly as a constant-time dummy target
// whenever an unknown username is supplied, preventing user enumeration via timing.
const DUMMY_SALT_HEX = "00112233445566778899aabbccddeeff";
const DUMMY_HASH_HEX = "0".repeat(128);

function deriveScryptAsync(
  password: string,
  salt: Buffer,
  keylen: number
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keylen, SCRYPT_PARAMS, (err, derived) => {
      if (err) reject(err);
      else resolve(derived);
    });
  });
}

export class OperatorAuthService {
  public validateLoginPayload(payload: unknown): {
    readonly username: string;
    readonly password: string;
  } | null {
    const parsed = LoginInputSchema.safeParse(payload);
    return parsed.success ? parsed.data : null;
  }

  public async verifyCredentials(options: {
    readonly username: string;
    readonly password: string;
  }): Promise<AuthenticatedOperator | null> {
    const config = ServerEnvConfig.getCheckinAuthConfig();
    if (!config) {
      console.error("[checkin-auth] Operator authentication misconfigured", {
        issues: ServerEnvConfig.getCheckinAuthDiagnosticIssues(),
      });
      throw new ConfigurationError(
        "Check-in authentication is currently unavailable. Please contact an organizer."
      );
    }

    const normalizedUser = options.username.trim().toLowerCase();
    const matched: CheckinOperatorConfig | undefined = config.operators.find(
      (op) => op.username === normalizedUser
    );

    const hashToCheck = matched?.passwordHash ?? `scrypt$${DUMMY_SALT_HEX}$${DUMMY_HASH_HEX}`;
    const isPasswordMatch = await this.verifyScryptHash(
      options.password,
      hashToCheck
    );

    if (!matched || !isPasswordMatch) {
      return null;
    }

    return {
      username: matched.username,
      displayName: matched.displayName,
      role: resolveOperatorRole(matched.username, matched.role),
    };
  }

  private async verifyScryptHash(
    password: string,
    storedHash: string
  ): Promise<boolean> {
    const parts = storedHash.split("$");
    if (parts.length !== 3 || parts[0] !== "scrypt") {
      return false;
    }

    const saltHex = parts[1];
    const hashHex = parts[2];
    if (!saltHex || !hashHex) {
      return false;
    }

    const saltBuf = Buffer.from(saltHex, "hex");
    const expectedHashBuf = Buffer.from(hashHex, "hex");
    if (saltBuf.length === 0 || expectedHashBuf.length === 0) {
      return false;
    }

    const derived = await deriveScryptAsync(
      password,
      saltBuf,
      expectedHashBuf.length
    );

    if (derived.length !== expectedHashBuf.length) {
      return false;
    }

    return crypto.timingSafeEqual(derived, expectedHashBuf);
  }
}

