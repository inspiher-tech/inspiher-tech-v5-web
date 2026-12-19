import { z } from "zod";

export interface SupabaseServerConfig {
  readonly url: string;
  readonly serviceRoleKey: string;
}

export interface SmtpServerConfig {
  readonly host: string;
  readonly port: number;
  readonly secure: boolean;
  readonly user: string;
  readonly appPassword: string;
  readonly from: string;
}

export interface CheckinOperatorConfig {
  readonly username: string;
  readonly displayName: string;
  readonly passwordHash: string;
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

const PortSchema = z.coerce.number().int().min(1).max(65535);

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

  public static getSmtpDiagnosticIssues(): readonly string[] {
    const issues: string[] = [];
    const user =
      (process.env.SMTP_USER ?? "").trim() ||
      (process.env.GOOGLE_APP_EMAIL ?? "").trim();
    const appPassword = (
      (process.env.GOOGLE_APP_PASSWORD ?? "").trim() ||
      (process.env.SMTP_PASS ?? "").trim()
    ).replace(/\s+/g, "");
    const rawPort = (process.env.SMTP_PORT ?? "").trim();

    if (!user) issues.push("missing_google_app_email");
    if (!appPassword) issues.push("missing_google_app_password");
    if (rawPort && !PortSchema.safeParse(rawPort).success) {
      issues.push("invalid_smtp_port");
    }
    return issues;
  }

  public static getSmtpConfig(): SmtpServerConfig | null {
    const host = (process.env.SMTP_HOST ?? "").trim() || "smtp.gmail.com";
    const rawPort = (process.env.SMTP_PORT ?? "").trim() || "465";
    const portResult = PortSchema.safeParse(rawPort);
    if (!portResult.success) {
      return null;
    }

    const port = portResult.data;
    const secureEnv = (process.env.SMTP_SECURE ?? "").trim().toLowerCase();
    const secure =
      secureEnv === "false" ? false : secureEnv === "true" ? true : port === 465;

    const user =
      (process.env.SMTP_USER ?? "").trim() ||
      (process.env.GOOGLE_APP_EMAIL ?? "").trim();
    const appPassword = (
      (process.env.GOOGLE_APP_PASSWORD ?? "").trim() ||
      (process.env.SMTP_PASS ?? "").trim()
    ).replace(/\s+/g, "");

    if (!user || !appPassword) {
      return null;
    }

    const from =
      (process.env.EMAIL_FROM ?? "").trim() ||
      `InspiHER{Tech} V5.0 <${user}>`;

    return {
      host,
      port,
      secure,
      user,
      appPassword,
      from,
    };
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
