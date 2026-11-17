"use client";

import { VerifikasiPendaftaranWorkspace } from "../../_components/workspace/VerifikasiPendaftaranWorkspace";
import PengurusShell from "../_components/PengurusShell";
import {
  BukanPengurusCard,
  FullPageSpinner,
} from "../_components/PengurusStates";
import { usePengurusSession } from "../_hooks/usePengurusSession";

export default function DaftarPendaftaranPage() {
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
          judul="Akses Khusus Pengurus Koperasi"
          deskripsi="Halaman verifikasi pendaftaran hanya dapat diakses oleh akun pengurus yang memiliki wewenang peninjauan keanggotaan."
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
      title="Verifikasi Pendaftaran Anggota"
      subtitle="Tinjau berkas pendaftaran calon anggota, tentukan peran keanggotaan, serta setujui atau tolak permohonan."
    >
      <VerifikasiPendaftaranWorkspace detailHrefPrefix="/dashboard/pengurus/pendaftaran" />
    </PengurusShell>
  );
}
