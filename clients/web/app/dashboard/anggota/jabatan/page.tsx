"use client";

import { DashboardSpinner } from "../../_components/DashboardShell";
import { useDashboardSession } from "../../_hooks/useDashboardSession";
import AnggotaShell from "../_components/AnggotaShell";
import JabatanHakAksesView from "../_components/JabatanHakAksesView";

export default function DashboardAnggotaJabatanPage() {
  const session = useDashboardSession({ area: "anggota" });

  if (session.loadingUser) {
    return <DashboardSpinner />;
  }

  return (
    <AnggotaShell
      session={session}
      activeId="jabatan"
      title="Jabatan & Hak Akses"
      subtitle="Rincian amanah jabatan aktif, kewenangan sistem, dan bagan struktural koperasi"
    >
      <JabatanHakAksesView user={session.user} />
    </AnggotaShell>
  );
}

