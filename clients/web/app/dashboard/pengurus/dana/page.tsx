"use client";

import PengurusShell from "../_components/PengurusShell";
import { BukanPengurusCard, FullPageSpinner } from "../_components/PengurusStates";
import { usePengurusSession } from "../_hooks/usePengurusSession";
import DanaSummary from "./_components/DanaSummary";

export default function DanaKoperasiPage() {
  const session = usePengurusSession();
  const idKoperasi = session.koperasiAktif?.id_koperasi ?? null;
  if (session.loading) return <FullPageSpinner />;
  if (!session.koperasiAktif || idKoperasi === null) return <PengurusShell session={session} activeId="dana" title="Dana Koperasi"><BukanPengurusCard judul="Tidak Ada Koperasi yang Dikelola" deskripsi="Ringkasan dana hanya tersedia bagi Pengurus aktif." tautanLabel="Kembali ke ringkasan" tautanHref="/dashboard/pengurus" /></PengurusShell>;
  return <PengurusShell session={session} activeId="dana" title="Dana Koperasi" subtitle={session.koperasiAktif.koperasi.nama_koperasi}><DanaSummary idKoperasi={idKoperasi} /></PengurusShell>;
}
