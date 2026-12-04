"use client";

import DashboardShell, {
  DashboardSpinner,
} from "../_components/DashboardShell";
import DokumenKelolaView from "../_components/DokumenKelolaView";
import { useDashboardSession } from "../_hooks/useDashboardSession";

export default function DashboardUmumDokumenPage() {
  const session = useDashboardSession({ area: "umum" });

  if (session.loadingUser) {
    return <DashboardSpinner />;
  }

  return (
    <DashboardShell
      session={session}
      activeId="dokumen"
      title="Dokumen & Berkas"
      subtitle="Kelola dokumen persyaratan pendaftaran keanggotaan koperasi"
      izinkanGantiRole
      activeRole="Umum"
    >
      <DokumenKelolaView user={session.user} />
    </DashboardShell>
  );
}

