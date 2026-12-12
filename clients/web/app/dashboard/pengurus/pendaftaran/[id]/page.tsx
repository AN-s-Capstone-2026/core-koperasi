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

  // Endpoint detail ber-scope koperasi; tanpa `id_koperasi` halaman tidak bisa
  // memuat data, jadi diperlakukan sama seperti bukan pengurus.
  const idKoperasi = session.koperasiAktif?.id_koperasi;

  if (!session.koperasiAktif || !idKoperasi) {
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
        idKoperasi={idKoperasi}
        backHref="/dashboard/pengurus/pendaftaran"
        anggotaHref="/dashboard/pengurus/anggota"
      />
    </PengurusShell>
  );
}
