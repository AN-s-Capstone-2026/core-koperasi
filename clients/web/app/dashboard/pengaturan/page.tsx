"use client";

import DashboardShell, {
  DashboardSpinner,
} from "../_components/DashboardShell";
import PengaturanAkunView from "../_components/PengaturanAkunView";
import { useDashboardSession } from "../_hooks/useDashboardSession";

export default function DashboardUmumPengaturanPage() {
  const session = useDashboardSession({ area: "umum" });

  if (session.loadingUser) {
    return <DashboardSpinner />;
  }

  return (
    <DashboardShell
      session={session}
      activeId="pengaturan"
      title="Pengaturan Akun"
      subtitle="Kelola keamanan dan informasi akun pengguna Anda"
      izinkanGantiRole
      activeRole="Umum"
    >
      <PengaturanAkunView user={session.user} />
    </DashboardShell>
  );
}
