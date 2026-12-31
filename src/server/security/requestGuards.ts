import type { NextRequest } from "next/server";
import { ServerEnvConfig } from "@/server/config/env";
import { RegistrationHttpError, ValidationError } from "@/server/registration/errors";

const STATIC_ALLOWED_ORIGINS = new Set<string>([
  "https://www.inspiher.tech",
  "https://inspiher.tech",
]);

function isLocalhostHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === "localhost" || lower === "127.0.0.1" || lower === "[::1]";
}

function isAllowedOrigin(originStr: string, request: NextRequest): boolean {
  let parsed: URL;
  try {
    parsed = new URL(originStr);
  } catch {
    return false;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return false;
  }

  if (isLocalhostHostname(parsed.hostname)) {
    return true;
  }

  if (STATIC_ALLOWED_ORIGINS.has(parsed.origin)) {
    return true;
  }

  const appBaseUrl = process.env.APP_BASE_URL?.trim();
  if (appBaseUrl) {
    try {
      const configuredOrigin = new URL(appBaseUrl).origin;
      if (parsed.origin === configuredOrigin) {
        return true;
      }
    } catch {
      // Ignore malformed APP_BASE_URL here; env resolver handles validation elsewhere.
    }
  }

  const resolvedOrigin = ServerEnvConfig.resolveAppBaseUrl(request.headers);
  if (resolvedOrigin && parsed.origin === resolvedOrigin) {
    return true;
  }

  return false;
}

export function assertTrustedOrigin(request: NextRequest): void {
  const secFetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (secFetchSite === "cross-site") {
    throw new RegistrationHttpError({
      message: "Cross-site requests are not permitted.",
      statusCode: 403,
      code: "INVALID_REQUEST",
    });
  }

  const originHeader = request.headers.get("origin")?.trim();
  if (originHeader) {
    if (!isAllowedOrigin(originHeader, request)) {
      throw new RegistrationHttpError({
        message: "Request origin is not permitted.",
        statusCode: 403,
        code: "INVALID_REQUEST",
      });
    }
    return;
  }

  const refererHeader = request.headers.get("referer")?.trim();
  if (refererHeader) {
    let refererOrigin: string;
    try {
      refererOrigin = new URL(refererHeader).origin;
    } catch {
      throw new RegistrationHttpError({
        message: "Request referer origin is invalid.",
        statusCode: 403,
        code: "INVALID_REQUEST",
      });
    }

    if (!isAllowedOrigin(refererOrigin, request)) {
      throw new RegistrationHttpError({
        message: "Request referer origin is not permitted.",
        statusCode: 403,
        code: "INVALID_REQUEST",
      });
    }
    return;
  }

  if (ServerEnvConfig.isPreviewRegistrationBypassEnabled()) {
    return;
  }

  if (process.env.VERCEL_ENV === "production") {
    throw new RegistrationHttpError({
      message: "Missing trusted request origin.",
      statusCode: 403,
      code: "INVALID_REQUEST",
    });
  }
}

export function assertHoneypotEmpty(body: unknown): void {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return;
  }

  if (!("website" in body)) {
    return;
  }

  const trap = (body as { readonly website?: unknown }).website;
  if (
    trap !== undefined &&
    trap !== null &&
    (typeof trap !== "string" || trap.trim().length > 0)
  ) {
    throw new ValidationError("Unable to process submission.", {});
  }
}

