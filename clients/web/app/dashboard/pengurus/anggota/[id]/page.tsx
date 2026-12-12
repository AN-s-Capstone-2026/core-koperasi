"use client";

import { DetailAnggotaWorkspace } from "../../../_components/workspace/DetailAnggotaWorkspace";
import PengurusShell from "../../_components/PengurusShell";
import {
  BukanPengurusCard,
  FullPageSpinner,
} from "../../_components/PengurusStates";
import { usePengurusSession } from "../../_hooks/usePengurusSession";

export default function DetailAnggotaPage() {
  const session = usePengurusSession();
  const idKoperasi = session.koperasiAktif?.id_koperasi ?? null;

  if (session.loading) {
    return <FullPageSpinner />;
  }

  if (!session.koperasiAktif || idKoperasi === null) {
    return (
      <PengurusShell session={session} activeId="anggota" title="Detail Anggota">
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
      title="Detail Anggota"
      subtitle={session.koperasiAktif.koperasi.nama_koperasi}
    >
      <DetailAnggotaWorkspace
        idKoperasi={idKoperasi}
        permissions={session.user?.permissions}
        backHref="/dashboard/pengurus/anggota"
      />
    </PengurusShell>
  );
}
