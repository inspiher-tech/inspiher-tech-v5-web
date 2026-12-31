import type { NextRequest } from "next/server";
import {
  getOperatorPermissions,
  resolveOperatorRole,
} from "@/server/auth/OperatorRoles";
import { checkinGateway } from "@/server/checkin/CheckinGateway";
import { XlsxWorkbookBuilder } from "@/server/export/XlsxWorkbookBuilder";
import { RateLimiter } from "@/server/registration/RateLimiter";
import { RegistrationRepository } from "@/server/registration/repositories/RegistrationRepository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const exportLimiter = new RateLimiter({
  maxRequests: 15,
  windowMs: 5 * 60 * 1000,
});

const NO_STORE_JSON_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
  "X-Content-Type-Options": "nosniff",
};

export async function GET(request: NextRequest): Promise<Response> {
  try {
    const secFetchSite = request.headers
      .get("sec-fetch-site")
      ?.trim()
      .toLowerCase();
    if (secFetchSite === "cross-site") {
      return Response.json(
        {
          ok: false,
          code: "FORBIDDEN",
          message: "Cross-site export requests are not permitted.",
        },
        { status: 403, headers: NO_STORE_JSON_HEADERS }
      );
    }

    const session = await checkinGateway.getAuthenticatedSessionFromCookies();
    if (!session) {
      return Response.json(
        { ok: false, code: "UNAUTHORIZED", message: "Authentication required." },
        { status: 401, headers: NO_STORE_JSON_HEADERS }
      );
    }

    const role = resolveOperatorRole(session.sub, session.role);
    const permissions = getOperatorPermissions(role);
    if (!permissions.canExportRegistrations) {
      return Response.json(
        {
          ok: false,
          code: "FORBIDDEN",
          message: "This account is not permitted to export registrations.",
        },
        { status: 403, headers: NO_STORE_JSON_HEADERS }
      );
    }

    const limitCheck = exportLimiter.checkAndRecord(`export:${session.sub}`);
    if (!limitCheck.allowed) {
      return Response.json(
        {
          ok: false,
          code: "RATE_LIMITED",
          message: "Too many export requests. Please wait and try again.",
          retryAfterSeconds: limitCheck.retryAfterSeconds,
        },
        {
          status: 429,
          headers: {
            ...NO_STORE_JSON_HEADERS,
            "Retry-After": String(limitCheck.retryAfterSeconds),
          },
        }
      );
    }

    const repository = new RegistrationRepository();
    if (!repository.isConfigured()) {
      return Response.json(
        {
          ok: false,
          code: "SERVER_ERROR",
          message: "Database storage is not configured on the server.",
        },
        { status: 503, headers: NO_STORE_JSON_HEADERS }
      );
    }

    const teams = await repository.getAllRegistrationsForExport();
    const workbook = XlsxWorkbookBuilder.buildRegistrationSummary(teams);

    console.info("[export] Registration workbook generated", {
      operatorUsername: session.sub,
      role,
      teamCount: teams.length,
      byteLength: workbook.length,
    });

    return new Response(new Uint8Array(workbook), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition":
          'attachment; filename="InspiHER_V5_Registration_Summary.xlsx"; filename*=UTF-8\'\'InspiHER_V5_Registration_Summary.xlsx',
        "Content-Length": String(workbook.length),
        "Cache-Control": "no-store, no-cache, must-revalidate, private",
        Pragma: "no-cache",
        "X-Content-Type-Options": "nosniff",
        Vary: "Cookie",
      },
    });
  } catch (error) {
    const rawMessage = error instanceof Error ? error.message : "unknown_error";
    console.error("[export] Failed generating registration workbook", {
      message: rawMessage.replace(/\S+@\S+/g, "[redacted]"),
    });
    return Response.json(
      {
        ok: false,
        code: "SERVER_ERROR",
        message: "Unable to generate the registration workbook right now.",
      },
      { status: 500, headers: NO_STORE_JSON_HEADERS }
    );
  }
}
