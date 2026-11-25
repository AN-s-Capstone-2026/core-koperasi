"use client";

import PengurusShell from "../../_components/PengurusShell";
import { BukanPengurusCard, FullPageSpinner, InlineSpinner } from "../../_components/PengurusStates";
import { usePengurusSession } from "../../_hooks/usePengurusSession";
import UnitUsahaTabs from "../_components/UnitUsahaTabs";
import TemplateManager from "./_components/TemplateManager";
import { useAccessTemplates } from "./_hooks/useAccessTemplates";

export default function HakAksesPengelolaPage() {
  const session = usePengurusSession();
  const idKoperasi = session.koperasiAktif?.id_koperasi ?? null;
  const access = useAccessTemplates(idKoperasi);
  if (session.loading) return <FullPageSpinner />;
  return <PengurusShell session={session} activeId="unit-usaha" title="Template Hak Akses" subtitle={session.koperasiAktif?.koperasi.nama_koperasi}>
    <UnitUsahaTabs />
    {!session.koperasiAktif ? <BukanPengurusCard judul="Tidak Ada Koperasi yang Dikelola" deskripsi="Template hak akses tersedia bagi Pengurus aktif." tautanLabel="Kembali" tautanHref="/dashboard/pengurus" /> : access.loading ? <InlineSpinner label="Memuat template hak akses..." /> : access.error ? <div role="alert" className="border border-red-200 bg-red-50 p-5 text-sm text-red-800"><p>{access.error}</p><button onClick={access.reload} className="mt-2 underline">Coba lagi</button></div> : <TemplateManager templates={access.templates} catalog={access.catalog} acting={access.acting} onCreate={access.create} onUpdate={access.update} onDelete={access.remove} />}
  </PengurusShell>;
}
