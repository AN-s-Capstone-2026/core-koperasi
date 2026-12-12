"use client";

import { DashboardSpinner } from "../../_components/DashboardShell";
import TagihanSimpananView from "../../_components/TagihanSimpananView";
import { useDashboardSession } from "../../_hooks/useDashboardSession";
import AnggotaShell from "../_components/AnggotaShell";

export default function DashboardAnggotaTagihanSimpananPage() {
  const session = useDashboardSession({ area: "anggota" });

  if (session.loadingUser) {
    return <DashboardSpinner />;
  }

  return (
    <AnggotaShell
      session={session}
      activeId="tagihan-simpanan"
      title="Tagihan & Simpanan"
      subtitle="Pantau tagihan simpanan wajib/pokok dan saldo simpanan sukarela Anda"
    >
      <TagihanSimpananView
        idKoperasi={session.user?.id_koperasi ?? null}
        idAnggota={session.user?.id_anggota ?? null}
      />
    </AnggotaShell>
  );
}

