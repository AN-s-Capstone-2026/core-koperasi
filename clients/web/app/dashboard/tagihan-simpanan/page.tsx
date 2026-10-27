"use client";

import DashboardShell, {
  DashboardSpinner,
} from "../_components/DashboardShell";
import TagihanSimpananView from "../_components/TagihanSimpananView";
import { useDashboardSession } from "../_hooks/useDashboardSession";

export default function DashboardTagihanSimpananPage() {
  const session = useDashboardSession();

  if (session.loadingUser) {
    return <DashboardSpinner />;
  }

  return (
    <DashboardShell
      session={session}
      activeId="tagihan-simpanan"
      title="Tagihan & Simpanan"
      subtitle="Pantau tagihan simpanan wajib/pokok dan saldo simpanan sukarela Anda"
    >
      <TagihanSimpananView />
    </DashboardShell>
  );
}

