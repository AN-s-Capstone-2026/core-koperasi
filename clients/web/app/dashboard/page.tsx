"use client";

import DashboardShell, {
  DashboardSpinner,
} from "./_components/DashboardShell";
import OverviewView from "./_components/OverviewView";
import { useDashboardSession } from "./_hooks/useDashboardSession";

export default function DashboardOverviewPage() {
  const session = useDashboardSession();

  if (session.loadingUser) {
    return <DashboardSpinner />;
  }

  return (
    <DashboardShell
      session={session}
      activeId="overview"
      title="Dashboard"
      subtitle="Ringkasan akun dan ruang kerja koperasi"
    >
      <OverviewView user={session.user} />
    </DashboardShell>
  );
}
