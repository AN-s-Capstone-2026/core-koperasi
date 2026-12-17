"use client";

import { pilihIdKoperasiRat } from "@/lib/rat-helpers.mjs";
import RatKelolaWorkspace from "../../_components/workspace/RatKelolaWorkspace";
import PengurusShell from "../_components/PengurusShell";
import {
  BukanPengurusCard,
  FullPageSpinner,
} from "../_components/PengurusStates";
import { usePengurusSession } from "../_hooks/usePengurusSession";

export default function RatPengurusPage() {
  const session = usePengurusSession();
  const idKoperasi = pilihIdKoperasiRat(
    session.user?.id_koperasi,
    session.koperasiAktif?.id_koperasi,
  );

  if (session.loading) {
    return <FullPageSpinner label="Memuat pengelolaan RAT..." />;
  }

  return (
    <PengurusShell
      session={session}
      activeId="rat"
      title="Rapat Anggota Tahunan"
      subtitle={session.koperasiAktif?.koperasi.nama_koperasi}
    >
      {idKoperasi === null ? (
        <BukanPengurusCard
          judul="Koperasi aktif tidak tersedia"
          deskripsi="Pilih koperasi dengan jabatan Pengurus aktif untuk mengelola RAT."
          tautanLabel="Kembali ke dashboard"
          tautanHref="/dashboard"
        />
      ) : (
        <RatKelolaWorkspace idKoperasi={idKoperasi} />
      )}
    </PengurusShell>
  );
}
