"use client";

import DashboardShell, {
  DashboardSpinner,
} from "../_components/DashboardShell";
import KeanggotaanKoperasiView from "../_components/KeanggotaanKoperasiView";
import { useDashboardSession } from "../_hooks/useDashboardSession";

export default function DashboardKeanggotaanPage() {
  const session = useDashboardSession();

  if (session.loadingUser) {
    return <DashboardSpinner />;
  }

  return (
    <DashboardShell
      session={session}
      activeId="koperasi"
      title="Keanggotaan Koperasi"
      subtitle="Informasi keanggotaan dan profil koperasi Anda"
    >
      <KeanggotaanKoperasiView user={session.user} />
    </DashboardShell>
  );
}

