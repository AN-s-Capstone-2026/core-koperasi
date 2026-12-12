"use client";

import { BukuAnggotaWorkspace } from "../../_components/workspace/BukuAnggotaWorkspace";
import PengurusShell from "../_components/PengurusShell";
import {
  BukanPengurusCard,
  FullPageSpinner,
} from "../_components/PengurusStates";
import { usePengurusSession } from "../_hooks/usePengurusSession";

export default function DaftarAnggotaPage() {
  const session = usePengurusSession();
  const idKoperasi = session.koperasiAktif?.id_koperasi ?? null;

  if (session.loading) {
    return <FullPageSpinner />;
  }

  if (!session.koperasiAktif || idKoperasi === null) {
    return (
      <PengurusShell
        session={session}
        activeId="anggota"
        title="Buku Anggota"
      >
        <BukanPengurusCard
          judul="Tidak Ada Koperasi yang Dikelola"
          deskripsi="Buku anggota hanya tersedia bagi pengurus dengan jabatan aktif pada suatu koperasi."
          tautanLabel="Kembali ke Ringkasan Pengurus"
          tautanHref="/dashboard/pengurus"
        />
      </PengurusShell>
    );
  }

  return (
    <PengurusShell
      session={session}
      activeId="anggota"
      title="Buku Anggota"
      subtitle={session.koperasiAktif.koperasi.nama_koperasi}
    >
      <BukuAnggotaWorkspace
        idKoperasi={idKoperasi}
        detailHrefPrefix="/dashboard/pengurus/anggota"
        pendaftaranHref="/dashboard/pengurus/pendaftaran"
        showTambahDariPengelola
      />
    </PengurusShell>
  );
}
