"use client";

import { DashboardSpinner } from "../_components/DashboardShell";
import { useDashboardSession } from "../_hooks/useDashboardSession";
import AnggotaShell from "./_components/AnggotaShell";
import OverviewAnggotaView from "./_components/OverviewAnggotaView";

export default function DashboardAnggotaOverviewPage() {
  const session = useDashboardSession({ area: "anggota" });

  if (session.loadingUser) {
    return <DashboardSpinner />;
  }

  return (
    <AnggotaShell
      session={session}
      activeId="overview"
      title="Dashboard Anggota"
      subtitle="Ringkasan keanggotaan, simpanan, dan ruang kerja koperasi"
    >
      <OverviewAnggotaView user={session.user} />
    </AnggotaShell>
  );
}

