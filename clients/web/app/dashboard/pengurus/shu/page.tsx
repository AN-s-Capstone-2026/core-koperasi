"use client";

import { Suspense } from "react";
import ShuInformasiWorkspace from "../../_components/workspace/ShuInformasiWorkspace";
import PengurusShell from "../_components/PengurusShell";
import {
  BukanPengurusCard,
  FullPageSpinner,
} from "../_components/PengurusStates";
import { usePengurusSession } from "../_hooks/usePengurusSession";

function ShuContent() {
  const session = usePengurusSession();
  const idKoperasi = session.koperasiAktif?.id_koperasi ?? null;

  if (session.loading) return <FullPageSpinner />;

  return (
    <PengurusShell
      session={session}
      activeId="shu"
      title="Informasi Dasar SHU"
      subtitle={session.koperasiAktif?.koperasi.nama_koperasi}
    >
      {idKoperasi === null ? (
        <BukanPengurusCard
          judul="Koperasi aktif tidak tersedia"
          deskripsi="Pilih koperasi dengan jabatan Pengurus aktif untuk membuka informasi SHU."
          tautanLabel="Kembali ke dashboard"
          tautanHref="/dashboard"
        />
      ) : (
        <ShuInformasiWorkspace
          idKoperasi={idKoperasi}
          basePath="/dashboard/pengurus/shu"
        />
      )}
    </PengurusShell>
  );
}

export default function ShuPage() {
  return (
    <Suspense fallback={<FullPageSpinner label="Memuat informasi SHU..." />}>
      <ShuContent />
    </Suspense>
  );
}
