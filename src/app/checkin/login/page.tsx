import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CheckinLoginClient } from "@/components/checkin/CheckinLoginClient";
import { SessionTokenService } from "@/server/auth/SessionTokenService";
import { checkinGateway } from "@/server/checkin/CheckinGateway";

export const metadata: Metadata = {
  title: "Check-in Login",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export const dynamic = "force-dynamic";

interface CheckinLoginPageProps {
  readonly searchParams: Promise<{ readonly next?: string }>;
}

export default async function CheckinLoginPage({
  searchParams,
}: CheckinLoginPageProps) {
  const params = await searchParams;
  const safeNext = SessionTokenService.sanitizeNextPath(params.next);

  const session = await checkinGateway.getAuthenticatedSessionFromCookies();
  if (session) {
    redirect(safeNext);
  }

  return <CheckinLoginClient nextPath={safeNext} />;
}

