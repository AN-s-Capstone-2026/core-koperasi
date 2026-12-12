"use client";

import DashboardShell, {
  DashboardSpinner,
} from "../_components/DashboardShell";
import PendaftaranAnggotaView from "../_components/PendaftaranAnggotaView";
import { useDashboardSession } from "../_hooks/useDashboardSession";

export default function DashboardUmumPendaftaranPage() {
  const session = useDashboardSession({ area: "umum" });

  if (session.loadingUser) {
    return <DashboardSpinner />;
  }

  return (
    <DashboardShell
      session={session}
      activeId="pendaftaran"
      title="Pendaftaran Anggota"
      subtitle="Ajukan dan pantau status permohonan keanggotaan koperasi Anda"
      izinkanGantiRole
      activeRole="Umum"
    >
      <PendaftaranAnggotaView user={session.user} />
    </DashboardShell>
  );
}

