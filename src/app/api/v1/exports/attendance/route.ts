import type { NextRequest } from "next/server";
import {
  getOperatorPermissions,
  resolveOperatorRole,
} from "@/server/auth/OperatorRoles";
import { checkinGateway } from "@/server/checkin/CheckinGateway";
import { isReportAuthorized } from "@/server/export/ReportRegistry";
import { XlsxWorkbookBuilder } from "@/server/export/XlsxWorkbookBuilder";
import { RateLimiter } from "@/server/registration/RateLimiter";
import { RegistrationRepository } from "@/server/registration/repositories/RegistrationRepository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const attendanceExportLimiter = new RateLimiter({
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
    if (!isReportAuthorized("attendance_summary", permissions)) {
      return Response.json(
        {
          ok: false,
          code: "FORBIDDEN",
          message:
            "This account is not permitted to export the attendance summary.",
        },
        { status: 403, headers: NO_STORE_JSON_HEADERS }
      );
    }

    const limitCheck = attendanceExportLimiter.checkAndRecord(
      `export-attendance:${session.sub}`
    );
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

    const dataset = await repository.getAttendanceExportData();
    const workbook = XlsxWorkbookBuilder.buildAttendanceSummary(dataset);

    console.info("[export] Attendance workbook generated", {
      operatorUsername: session.sub,
      role,
      teamCount: dataset.teams.length,
      checkedInCount: dataset.arrivals.length,
      byteLength: workbook.length,
    });

    return new Response(new Uint8Array(workbook), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition":
          'attachment; filename="InspiHER_V5_Attendance_Summary.xlsx"; filename*=UTF-8\'\'InspiHER_V5_Attendance_Summary.xlsx',
        "Content-Length": String(workbook.length),
        "Cache-Control": "no-store, no-cache, must-revalidate, private",
        Pragma: "no-cache",
        "X-Content-Type-Options": "nosniff",
        Vary: "Cookie",
      },
    });
  } catch (error) {
    const rawMessage = error instanceof Error ? error.message : "unknown_error";
    console.error("[export] Failed generating attendance workbook", {
      message: rawMessage.replace(/\S+@\S+/g, "[redacted]"),
    });
    return Response.json(
      {
        ok: false,
        code: "SERVER_ERROR",
        message: "Unable to generate the attendance workbook right now.",
      },
      { status: 500, headers: NO_STORE_JSON_HEADERS }
    );
  }
}

