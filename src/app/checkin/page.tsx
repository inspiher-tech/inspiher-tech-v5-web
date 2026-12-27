import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CheckinConsoleClient } from "@/components/checkin/CheckinConsoleClient";
import { checkinGateway } from "@/server/checkin/CheckinGateway";
import { RegistrationRepository } from "@/server/registration/repositories/RegistrationRepository";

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

  const repository = new RegistrationRepository();
  const dbConfigured = repository.isConfigured();

  let overview: Awaited<ReturnType<RegistrationRepository["getCheckinOverview"]>> = {
    stats: { totalRegisteredMembers: 0, totalCheckedIn: 0 },
    recentScans: [],
  };

  if (dbConfigured) {
    try {
      overview = await repository.getCheckinOverview();
    } catch {
      // Render console cleanly with empty initial metrics; interactive actions will report any transient DB failure
    }
  }

  return (
    <CheckinConsoleClient
      operator={{
        username: session.sub,
        displayName: session.name,
      }}
      initialToken={rawToken ?? null}
      initialStats={overview.stats}
      initialRecentScans={overview.recentScans}
      dbConfigured={dbConfigured}
    />
  );
}

