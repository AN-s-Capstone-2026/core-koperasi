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

  // Endpoint verifikasi ber-scope koperasi, jadi tanpa `id_koperasi` halaman
  // tidak bisa memuat data. Perlakukan sama seperti bukan pengurus.
  const idKoperasi = session.koperasiAktif?.id_koperasi;

  if (!session.koperasiAktif || !idKoperasi) {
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
      <VerifikasiPendaftaranWorkspace
        idKoperasi={idKoperasi}
        detailHrefPrefix="/dashboard/pengurus/pendaftaran"
      />
    </PengurusShell>
  );
}
