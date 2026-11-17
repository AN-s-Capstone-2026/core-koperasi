"use client";

import { ProfilKoperasiWorkspace } from "../../_components/workspace/ProfilKoperasiWorkspace";
import PengurusShell from "../_components/PengurusShell";
import {
  BukanPengurusCard,
  FullPageSpinner,
} from "../_components/PengurusStates";
import { usePengurusSession } from "../_hooks/usePengurusSession";

export default function ProfilKoperasiPengurusPage() {
  const session = usePengurusSession();
  const idKoperasi = session.koperasiAktif?.id_koperasi ?? null;

  if (session.loading) {
    return <FullPageSpinner />;
  }

  if (!session.koperasiAktif || idKoperasi === null) {
    return (
      <PengurusShell
        session={session}
        activeId="koperasi"
        title="Profil Koperasi"
      >
        <BukanPengurusCard
          judul="Tidak Ada Koperasi yang Dikelola"
          deskripsi="Pengaturan profil koperasi hanya tersedia bagi pengurus dengan jabatan aktif pada suatu koperasi."
          tautanLabel="Kembali ke Ringkasan Pengurus"
          tautanHref="/dashboard/pengurus"
        />
      </PengurusShell>
    );
  }

  const bolehUbah =
    session.user?.permissions !== undefined
      ? session.user.permissions.includes("koperasi.update")
      : true;

  return (
    <PengurusShell
      session={session}
      activeId="koperasi"
      title="Profil Koperasi"
      subtitle={session.koperasiAktif.koperasi.nama_koperasi}
    >
      <ProfilKoperasiWorkspace bolehUbah={bolehUbah} />
    </PengurusShell>
  );
}
