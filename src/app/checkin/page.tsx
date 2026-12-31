import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CheckinConsoleClient } from "@/components/checkin/CheckinConsoleClient";
import {
  getOperatorPermissions,
  getOperatorRoleLabel,
  resolveOperatorRole,
} from "@/server/auth/OperatorRoles";
import { checkinGateway } from "@/server/checkin/CheckinGateway";
import { getAuthorizedReports } from "@/server/export/ReportRegistry";
import { RegistrationRepository } from "@/server/registration/repositories/RegistrationRepository";
import type {
  AttendanceReportSummary,
  CheckinLookupTeam,
  ExportSummary,
  OperatorActivityItem,
} from "@/types/checkin";

export const metadata: Metadata = {
  title: "Check-in Desk",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export const dynamic = "force-dynamic";

interface CheckinPageProps {
  readonly searchParams: Promise<{ readonly t?: string }>;
}

export default async function CheckinPage({ searchParams }: CheckinPageProps) {
  const params = await searchParams;
  const rawToken = typeof params.t === "string" ? params.t : undefined;

  const session = await checkinGateway.getAuthenticatedSessionFromCookies();
  if (!session) {
    const nextPath = rawToken
      ? `/checkin?t=${encodeURIComponent(rawToken)}`
      : "/checkin";
    redirect(`/checkin/login?next=${encodeURIComponent(nextPath)}`);
  }

  const role = resolveOperatorRole(session.sub, session.role);
  const roleLabel = getOperatorRoleLabel(role);
  const permissions = getOperatorPermissions(role);
  const authorizedReports = getAuthorizedReports(permissions);

  const repository = new RegistrationRepository();
  const dbConfigured = repository.isConfigured();

  let initialMyActivity: OperatorActivityItem[] = [];
  let initialExportSummary: ExportSummary | null = null;
  let initialAttendanceSummary: AttendanceReportSummary | null = null;
  let initialLookupDirectory: CheckinLookupTeam[] = [];
  let initialDirectoryTruncated = false;

  if (dbConfigured) {
    const tasks: Promise<void>[] = [];

    if (permissions.canViewAllActivity) {
      tasks.push(
        repository
          .getRecentConfirmedActivity(100)
          .then((items) => {
            initialMyActivity = items;
          })
          .catch(() => {
            initialMyActivity = [];
          })
      );
    } else if (permissions.canViewOwnActivity) {
      tasks.push(
        repository
          .getOperatorActivity(session.sub, 50)
          .then((items) => {
            initialMyActivity = items;
          })
          .catch(() => {
            initialMyActivity = [];
          })
      );
    }

    if (permissions.canLookup) {
      tasks.push(
        repository
          .getLookupDirectory(500)
          .then((dir) => {
            initialLookupDirectory = dir.teams;
            initialDirectoryTruncated = dir.truncated;
          })
          .catch(() => {
            initialLookupDirectory = [];
            initialDirectoryTruncated = true;
          })
      );
    }

    if (permissions.canExportRegistrations) {
      tasks.push(
        repository
          .getRegistrationExportSummary()
          .then((summary) => {
            initialExportSummary = summary;
          })
          .catch(() => {
            initialExportSummary = null;
          })
      );
    }

    if (permissions.canExportAttendance) {
      tasks.push(
        repository
          .getAttendanceReportSummary()
          .then((summary) => {
            initialAttendanceSummary = summary;
          })
          .catch(() => {
            initialAttendanceSummary = null;
          })
      );
    }

    await Promise.all(tasks);
  }

  return (
    <CheckinConsoleClient
      operator={{
        username: session.sub,
        displayName: session.name,
        role,
        roleLabel,
      }}
      permissions={permissions}
      authorizedReports={authorizedReports}
      initialToken={permissions.canVerifyQr ? (rawToken ?? null) : null}
      initialMyActivity={initialMyActivity}
      initialLookupDirectory={initialLookupDirectory}
      initialDirectoryTruncated={initialDirectoryTruncated}
      initialExportSummary={initialExportSummary}
      initialAttendanceSummary={initialAttendanceSummary}
      dbConfigured={dbConfigured}
    />
  );
}
