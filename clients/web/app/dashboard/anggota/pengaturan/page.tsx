"use client";

import { DashboardSpinner } from "../../_components/DashboardShell";
import PengaturanAkunView from "../../_components/PengaturanAkunView";
import { useDashboardSession } from "../../_hooks/useDashboardSession";
import AnggotaShell from "../_components/AnggotaShell";

export default function DashboardAnggotaPengaturanPage() {
  const session = useDashboardSession({ area: "anggota" });

  if (session.loadingUser) {
    return <DashboardSpinner />;
  }

  return (
    <AnggotaShell
      session={session}
      activeId="pengaturan"
      title="Pengaturan Akun"
      subtitle="Kelola keamanan dan informasi akun anggota koperasi Anda"
    >
      <PengaturanAkunView user={session.user} />
    </AnggotaShell>
  );
}

