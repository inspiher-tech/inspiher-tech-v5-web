import type {
  OperatorPermissions,
  ReportCatalogItem,
  ReportId,
} from "@/types/checkin";

interface ReportRegistryEntry extends ReportCatalogItem {
  readonly requiredPermission:
    | "canExportRegistrations"
    | "canExportAttendance";
}

/**
 * Central extensible registry for downloadable reports.
 * Adding future event rounds (e.g. Challenges Round) only requires adding
 * an entry here, its permission flag, and its corresponding export handler.
 */
export const REPORT_REGISTRY: readonly ReportRegistryEntry[] = [
  {
    id: "registration_summary",
    title: "Registration Summary",
    subtitle:
      "Official 4-sheet team roster workbook with university totals, auto-filterable team list, grouped tables, and member contact details.",
    badge: "4 SHEETS · REGISTRATIONS",
    category: "registration",
    endpoint: "/api/v1/exports/registrations",
    filename: "InspiHER_V5_Registration_Summary.xlsx",
    sheets: [
      "University Wise",
      "Teams",
      "University Tables",
      "University Member Details",
    ],
    requiredPermission: "canExportRegistrations",
  },
  {
    id: "attendance_summary",
    title: "Attendance & Catering Summary",
    subtitle:
      "Live event-day workbook with meal/catering headcounts, chronological check-in order, team arrival status, and per-university attendance details.",
    badge: "4 SHEETS · LIVE EVENT DAY",
    category: "attendance",
    endpoint: "/api/v1/exports/attendance",
    filename: "InspiHER_V5_Attendance_Summary.xlsx",
    sheets: [
      "Catering & Overview",
      "Live Check-In Order",
      "Team Attendance Status",
      "University Attendance Details",
    ],
    requiredPermission: "canExportAttendance",
  },
];

export function isReportAuthorized(
  reportId: ReportId,
  permissions: OperatorPermissions
): boolean {
  const entry = REPORT_REGISTRY.find((r) => r.id === reportId);
  if (!entry) return false;
  return Boolean(permissions[entry.requiredPermission]);
}

export function getAuthorizedReports(
  permissions: OperatorPermissions
): ReportCatalogItem[] {
  return REPORT_REGISTRY.filter((entry) =>
    Boolean(permissions[entry.requiredPermission])
  ).map(
    ({
      id,
      title,
      subtitle,
      badge,
      category,
      endpoint,
      filename,
      sheets,
    }) => ({
      id,
      title,
      subtitle,
      badge,
      category,
      endpoint,
      filename,
      sheets,
    })
  );
}

