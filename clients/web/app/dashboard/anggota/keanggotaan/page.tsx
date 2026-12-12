"use client";

import { DashboardSpinner } from "../../_components/DashboardShell";
import KeanggotaanKoperasiView from "../../_components/KeanggotaanKoperasiView";
import { useDashboardSession } from "../../_hooks/useDashboardSession";
import AnggotaShell from "../_components/AnggotaShell";

export default function DashboardAnggotaKeanggotaanPage() {
  const session = useDashboardSession({ area: "anggota" });

  if (session.loadingUser) {
    return <DashboardSpinner />;
  }

  return (
    <AnggotaShell
      session={session}
      activeId="koperasi"
      title="Keanggotaan Koperasi"
      subtitle="Informasi keanggotaan dan profil koperasi Anda"
    >
      <KeanggotaanKoperasiView user={session.user} />
    </AnggotaShell>
  );
}

