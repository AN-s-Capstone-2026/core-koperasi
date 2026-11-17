"use client";

import { DetailPendaftaranWorkspace } from "../../../_components/workspace/DetailPendaftaranWorkspace";
import PengurusShell from "../../_components/PengurusShell";
import {
  BukanPengurusCard,
  FullPageSpinner,
} from "../../_components/PengurusStates";
import { usePengurusSession } from "../../_hooks/usePengurusSession";

export default function DetailPendaftaranPage() {
  const session = usePengurusSession();

  if (session.loading) {
    return <FullPageSpinner />;
  }

  if (!session.koperasiAktif) {
    return (
      <PengurusShell
        session={session}
        activeId="verifikasi"
        title="Verifikasi Pendaftaran"
      >
        <BukanPengurusCard
          judul="Akses Khusus Pengurus"
          deskripsi="Anda tidak memiliki izin peninjauan pendaftaran anggota di koperasi ini."
          tautanLabel="Kembali ke Ringkasan"
          tautanHref="/dashboard"
        />
      </PengurusShell>
    );
  }

  return (
    <PengurusShell
      session={session}
      activeId="verifikasi"
      title="Tinjauan Permohonan Pendaftaran"
      subtitle="Detail Permohonan"
    >
      <DetailPendaftaranWorkspace
        backHref="/dashboard/pengurus/pendaftaran"
        anggotaHref="/dashboard/pengurus/anggota"
      />
    </PengurusShell>
  );
}
