"use client";

import DashboardShell, {
  DashboardSpinner,
} from "./_components/DashboardShell";
import OverviewView from "./_components/OverviewView";
import { useDashboardSession } from "./_hooks/useDashboardSession";

export default function DashboardUmumPage() {
  const session = useDashboardSession({ area: "umum" });

  if (session.loadingUser) {
    return <DashboardSpinner />;
  }

  return (
    <DashboardShell
      session={session}
      activeId="overview"
      title="Dashboard Pengguna"
      subtitle="Ringkasan akun dan kelengkapan identitas pengguna baru"
      izinkanGantiRole
      activeRole="Umum"
    >
      <OverviewView user={session.user} />
    </DashboardShell>
  );
}
