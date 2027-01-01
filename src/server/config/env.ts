import { z } from "zod";
import { OperatorRoleSchema } from "@/server/auth/OperatorRoles";
import type { OperatorRole } from "@/types/checkin";

export interface SupabaseServerConfig {
  readonly url: string;
  readonly serviceRoleKey: string;
}

export interface EmailServerConfig {
  readonly apiKey: string;
  readonly from: string;
  readonly replyTo: string;
}

export const DEFAULT_EMAIL_FROM = "InspiHER{Tech} <noreply@inspiher.tech>";
export const DEFAULT_SUPPORT_EMAIL = "sltcieeewie@gmail.com";
export const SECONDARY_SUPPORT_EMAIL = "ieeestudentbranch@sltc.ac.lk";

export interface CheckinOperatorConfig {
  readonly username: string;
  readonly displayName: string;
  readonly passwordHash: string;
  readonly role?: OperatorRole;
}

export interface CheckinAuthServerConfig {
  readonly operators: readonly CheckinOperatorConfig[];
  readonly sessionSecret: string;
  readonly cookieName: string;
  readonly sessionTtlSeconds: number;
}

const SCRYPT_HASH_REGEX = /^scrypt\$[0-9a-f]{32,}\$[0-9a-f]{64,}$/i;
const USERNAME_REGEX = /^[a-z0-9._-]{2,64}$/;

const OperatorSchema = z.object({
  username: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .transform((v) => v.toLowerCase())
    .refine((v) => USERNAME_REGEX.test(v), {
      message: "username must use 2-64 characters from a-z, 0-9, ., _, -",
    }),
  displayName: z.string().trim().min(1).max(80),
  role: OperatorRoleSchema.optional(),
  passwordHash: z
    .string()
    .trim()
    .regex(SCRYPT_HASH_REGEX, {
      message: "passwordHash must use scrypt$<saltHex>$<hashHex> format",
    })
    .refine(
      (val) => {
        const [, saltHex, hashHex] = val.split("$");
        return (
          Boolean(saltHex && hashHex) &&
          saltHex!.length % 2 === 0 &&
          hashHex!.length % 2 === 0
        );
      },
      { message: "scrypt salt and hash must be valid even-length hex" }
    )
    .transform((val) => {
      const [algo, saltHex, hashHex] = val.split("$");
      return `${algo!.toLowerCase()}$${saltHex!.toLowerCase()}$${hashHex!.toLowerCase()}`;
    }),
});

const OperatorsArraySchema = z
  .array(OperatorSchema)
  .min(1)
  .max(10)
  .refine(
    (ops) => new Set(ops.map((op) => op.username)).size === ops.length,
    { message: "Operator usernames must be unique" }
  );

const SecretSchema = z
  .string()
  .trim()
  .refine((val) => Buffer.byteLength(val, "utf8") >= 32, {
    message: "Secret must be at least 32 bytes",
  });

const SupabaseUrlSchema = z
  .string()
  .trim()
  .url()
  .refine(
    (val) => {
      try {
        const parsed = new URL(val);
        return parsed.protocol === "https:" || parsed.protocol === "http:";
      } catch {
        return false;
      }
    },
    { message: "SUPABASE_URL must be a valid HTTP or HTTPS URL" }
  );

const TtlSchema = z.coerce.number().int().min(300).max(604800);

const ResendApiKeySchema = z
  .string()
  .trim()
  .regex(/^re_[A-Za-z0-9_-]{16,}$/, {
    message: "RESEND_API_KEY must look like re_xxx",
  });

// Accepts "Name <user@domain>" or a bare address, rejecting all ASCII control chars (header injection).
const EmailFromSchema = z
  .string()
  .trim()
  .max(200)
  .refine((val) => !/[\u0000-\u001F\u007F]/.test(val), {
    message: "EMAIL_FROM must not contain control characters",
  })
  .refine(
    (val) =>
      /^[^<>@\s][^<>]*\s*<[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+>$/.test(val) ||
      /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(val),
    { message: "EMAIL_FROM must be 'Name <user@domain>' or 'user@domain'" }
  );

// Bare email validator for Reply-To / delegate support addresses, rejecting ASCII control chars.
const SupportEmailSchema = z
  .string()
  .trim()
  .max(200)
  .refine((val) => !/[\u0000-\u001F\u007F]/.test(val), {
    message: "Reply-To email must not contain control characters",
  })
  .refine((val) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(val), {
    message: "Reply-To email must be a valid email address",
  });

const CookieNameSchema = z
  .string()
  .trim()
  .min(3)
  .max(64)
  .regex(/^[A-Za-z0-9_.-]+$/);

const SafeHostSchema = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .regex(/^[A-Za-z0-9.:-]+$/);

export class ServerEnvConfig {
  public static getSupabaseConfig(): SupabaseServerConfig | null {
    const urlResult = SupabaseUrlSchema.safeParse(process.env.SUPABASE_URL ?? "");
    const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();

    if (!urlResult.success || serviceRoleKey.length < 20) {
      return null;
    }

    return { url: urlResult.data, serviceRoleKey };
  }

  /** Returns issue codes only (never values) so logs stay free of secrets. */
  public static getEmailDiagnosticIssues(): readonly string[] {
    const issues: string[] = [];
    const rawKey = this.unwrapOuterQuotes(process.env.RESEND_API_KEY ?? "");
    const rawFrom = this.unwrapOuterQuotes(process.env.EMAIL_FROM ?? "");
    const rawReplyTo = this.unwrapOuterQuotes(
      process.env.RESEND_REPLY_TO ?? process.env.SUPPORT_EMAIL ?? ""
    );

    if (!rawKey) {
      issues.push("missing_resend_api_key");
    } else if (!ResendApiKeySchema.safeParse(rawKey).success) {
      issues.push("invalid_resend_api_key_format");
    }
    if (rawFrom && !EmailFromSchema.safeParse(rawFrom).success) {
      issues.push("invalid_email_from");
    }
    if (rawReplyTo && !SupportEmailSchema.safeParse(rawReplyTo).success) {
      issues.push("invalid_resend_reply_to");
    }
    return issues;
  }

  public static getEmailConfig(): EmailServerConfig | null {
    const keyResult = ResendApiKeySchema.safeParse(
      this.unwrapOuterQuotes(process.env.RESEND_API_KEY ?? "")
    );
    if (!keyResult.success) {
      return null;
    }

    const rawFrom = this.unwrapOuterQuotes(process.env.EMAIL_FROM ?? "");
    let from = DEFAULT_EMAIL_FROM;
    if (rawFrom) {
      const fromResult = EmailFromSchema.safeParse(rawFrom);
      if (!fromResult.success) {
        return null;
      }
      from = fromResult.data;
    }

    const rawReplyTo = this.unwrapOuterQuotes(
      process.env.RESEND_REPLY_TO ?? process.env.SUPPORT_EMAIL ?? ""
    );
    let replyTo = DEFAULT_SUPPORT_EMAIL;
    if (rawReplyTo) {
      const replyToResult = SupportEmailSchema.safeParse(rawReplyTo);
      if (replyToResult.success) {
        replyTo = replyToResult.data;
      }
    }

    return { apiKey: keyResult.data, from, replyTo };
  }

  public static getQrSigningSecret(): string | null {
    const parsed = SecretSchema.safeParse(process.env.QR_SIGNING_SECRET ?? "");
    return parsed.success ? parsed.data : null;
  }

  private static unwrapOuterQuotes(raw: string): string {
    const trimmed = raw.trim();
    if (
      trimmed.length >= 2 &&
      ((trimmed.startsWith("'") && trimmed.endsWith("'")) ||
        (trimmed.startsWith('"') && trimmed.endsWith('"')))
    ) {
      return trimmed.slice(1, -1).trim();
    }
    return trimmed;
  }

  private static parseOperatorsEnv(): {
    readonly operators: readonly CheckinOperatorConfig[] | null;
    readonly issue: string | null;
  } {
    const rawList: unknown[] = [];
    const rawJsonEnv = this.unwrapOuterQuotes(
      process.env.CHECKIN_OPERATORS_JSON ?? ""
    );

    if (rawJsonEnv) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawJsonEnv) as unknown;
        // Handle double-encoded JSON strings if pasted with extra escaping
        if (typeof parsed === "string") {
          parsed = JSON.parse(parsed) as unknown;
        }
      } catch {
        return { operators: null, issue: "invalid_checkin_operators_json" };
      }

      if (!Array.isArray(parsed)) {
        return { operators: null, issue: "checkin_operators_json_not_array" };
      }
      rawList.push(...parsed);
    }

    // Optional clean per-operator entries: CHECKIN_OPERATOR_1..10 (JSON object or _USERNAME/_DISPLAY_NAME/_PASSWORD_HASH)
    for (let idx = 1; idx <= 10; idx += 1) {
      const directRaw = this.unwrapOuterQuotes(
        process.env[`CHECKIN_OPERATOR_${idx}`] ?? ""
      );
      const userEnv = (process.env[`CHECKIN_OPERATOR_${idx}_USERNAME`] ?? "").trim();
      const nameEnv = (
        process.env[`CHECKIN_OPERATOR_${idx}_DISPLAY_NAME`] ?? ""
      ).trim();
      const hashEnv = (
        process.env[`CHECKIN_OPERATOR_${idx}_PASSWORD_HASH`] ?? ""
      ).trim();

      if (directRaw) {
        try {
          const parsedOp = JSON.parse(directRaw) as unknown;
          rawList.push(parsedOp);
        } catch {
          return {
            operators: null,
            issue: `invalid_checkin_operator_${idx}_json`,
          };
        }
      } else if (userEnv || nameEnv || hashEnv) {
        rawList.push({
          username: userEnv,
          displayName: nameEnv,
          passwordHash: hashEnv,
        });
      }
    }

    if (rawList.length === 0) {
      return { operators: null, issue: "missing_checkin_operators" };
    }

    const operatorsResult = OperatorsArraySchema.safeParse(rawList);
    if (!operatorsResult.success) {
      const hasDup = operatorsResult.error.issues.some((i) =>
        i.message.toLowerCase().includes("unique")
      );
      return {
        operators: null,
        issue: hasDup
          ? "duplicate_checkin_operator_username"
          : "invalid_checkin_operator_entry",
      };
    }

    return { operators: operatorsResult.data, issue: null };
  }

  public static getCheckinAuthDiagnosticIssues(): readonly string[] {
    const issues: string[] = [];
    const opsResult = this.parseOperatorsEnv();
    if (opsResult.issue) {
      issues.push(opsResult.issue);
    }
    if (!SecretSchema.safeParse(process.env.CHECKIN_SESSION_SECRET ?? "").success) {
      issues.push("missing_or_weak_checkin_session_secret");
    }
    if (
      !CookieNameSchema.safeParse(
        process.env.CHECKIN_SESSION_COOKIE_NAME ?? ""
      ).success
    ) {
      issues.push("invalid_checkin_session_cookie_name");
    }
    const rawTtl = (process.env.CHECKIN_SESSION_TTL_SECONDS ?? "").trim();
    if (rawTtl && !TtlSchema.safeParse(rawTtl).success) {
      issues.push("invalid_checkin_session_ttl");
    }
    return issues;
  }

  public static getCheckinAuthConfig(): CheckinAuthServerConfig | null {
    const opsResult = this.parseOperatorsEnv();
    const rawSecret = process.env.CHECKIN_SESSION_SECRET ?? "";
    const rawCookieName = process.env.CHECKIN_SESSION_COOKIE_NAME ?? "";
    const rawTtl = (process.env.CHECKIN_SESSION_TTL_SECONDS ?? "").trim();

    const secretResult = SecretSchema.safeParse(rawSecret);
    const cookieNameResult = CookieNameSchema.safeParse(rawCookieName);
    const ttlResult = TtlSchema.safeParse(rawTtl || "43200");

    if (
      !opsResult.operators ||
      !secretResult.success ||
      !cookieNameResult.success ||
      !ttlResult.success
    ) {
      return null;
    }

    return {
      operators: opsResult.operators,
      sessionSecret: secretResult.data,
      cookieName: cookieNameResult.data,
      sessionTtlSeconds: ttlResult.data,
    };
  }

  public static getSessionCookieName(): string | null {
    const parsed = CookieNameSchema.safeParse(
      process.env.CHECKIN_SESSION_COOKIE_NAME ?? ""
    );
    return parsed.success ? parsed.data : null;
  }

  public static isPreviewRegistrationBypassEnabled(): boolean {
    if (process.env.ALLOW_PREVIEW_REGISTRATION !== "true") {
      return false;
    }
    if (process.env.VERCEL_ENV === "production") {
      return false;
    }
    return (
      process.env.VERCEL_ENV === "preview" ||
      process.env.NODE_ENV !== "production"
    );
  }

  public static resolveAppBaseUrl(headers: Headers): string | null {
    const override = (process.env.APP_BASE_URL ?? "").trim();
    if (override) {
      try {
        const parsed = new URL(override);
        if (parsed.protocol === "http:" || parsed.protocol === "https:") {
          return parsed.origin;
        }
      } catch {
        return null;
      }
    }

    if (process.env.VERCEL_ENV === "production") {
      const prodHost = (process.env.VERCEL_PROJECT_PRODUCTION_URL ?? "").trim();
      const prodHostResult = SafeHostSchema.safeParse(prodHost);
      if (prodHostResult.success) {
        return `https://${prodHostResult.data}`;
      }
    }

    const forwardedHost = headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    const directHost = headers.get("host")?.trim();
    const hostCandidate = forwardedHost || directHost || "";
    const hostResult = SafeHostSchema.safeParse(hostCandidate);
    if (!hostResult.success) {
      return null;
    }

    const forwardedProto = headers
      .get("x-forwarded-proto")
      ?.split(",")[0]
      ?.trim()
      .toLowerCase();
    const proto =
      forwardedProto === "http" || forwardedProto === "https"
        ? forwardedProto
        : hostResult.data.startsWith("localhost") ||
            hostResult.data.startsWith("127.0.0.1")
          ? "http"
          : "https";

    return `${proto}://${hostResult.data}`;
  }
}
