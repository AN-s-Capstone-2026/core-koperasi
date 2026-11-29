"use client";

import PengurusShell from "../../_components/PengurusShell";
import {
  BukanPengurusCard,
  FullPageSpinner,
  InlineSpinner,
} from "../../_components/PengurusStates";
import { usePengurusSession } from "../../_hooks/usePengurusSession";
import UnitUsahaTabs from "../_components/UnitUsahaTabs";
import TemplateManager from "./_components/TemplateManager";
import { useAccessTemplates } from "./_hooks/useAccessTemplates";

export default function HakAksesPengelolaPage() {
  const session = usePengurusSession();
  const idKoperasi = session.koperasiAktif?.id_koperasi ?? null;
  const access = useAccessTemplates(idKoperasi);

  if (session.loading) return <FullPageSpinner />;

  return (
    <PengurusShell
      session={session}
      activeId="unit-usaha"
      title="Template Hak Akses"
      subtitle={session.koperasiAktif?.koperasi.nama_koperasi}
    >
      <UnitUsahaTabs />
      {!session.koperasiAktif ? (
        <BukanPengurusCard
          judul="Tidak Ada Koperasi yang Dikelola"
          deskripsi="Template hak akses tersedia bagi Pengurus aktif."
          tautanLabel="Kembali"
          tautanHref="/dashboard/pengurus"
        />
      ) : access.loading ? (
        <InlineSpinner label="Memuat template hak akses..." />
      ) : access.error ? (
        <div
          role="alert"
          className="rounded-[16px] border border-rose-200/80 bg-rose-50 px-5 py-4 text-sm text-rose-800 shadow-[0_10px_24px_-20px_rgba(15,23,42,0.12)]"
        >
          <p className="font-medium">{access.error}</p>
          <button
            onClick={access.reload}
            className="mt-3 rounded-[10px] border border-rose-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50"
          >
            Coba lagi
          </button>
        </div>
      ) : (
        <TemplateManager
          templates={access.templates}
          catalog={access.catalog}
          acting={access.acting}
          onCreate={access.create}
          onUpdate={access.update}
          onDelete={access.remove}
        />
      )}
    </PengurusShell>
  );
}
