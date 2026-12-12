"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";

import { DashboardSpinner } from "../../../../_components/DashboardShell";
import { useDashboardSession } from "../../../../_hooks/useDashboardSession";
import PengawasShell from "../../../_components/PengawasShell";
import PengawasUnitTabs from "../../_components/PengawasUnitTabs";
import { usePembelianPengawas } from "../../_hooks/useDataUnitPengawas";
import PembelianDetailDialog from "@/app/dashboard/pengurus/unit-usaha/[id]/_components/PembelianDetailDialog";
import PembelianTable from "@/app/dashboard/pengurus/unit-usaha/[id]/_components/PembelianTable";
import type { Pembelian } from "@/types/retail";

export default function PengawasUnitPembelianPage() {
  const params = useParams<{ id: string }>();
  const idUnit = Number(params.id);
  const session = useDashboardSession({ requiredRole: "Pengawas" });
  const idKoperasi = session.user?.id_koperasi ?? null;
  const [page, setPage] = useState(1);
  const pembelian = usePembelianPengawas(idKoperasi, Number.isInteger(idUnit) ? idUnit : null, { page, limit: 20 });
  const [detail, setDetail] = useState<Pembelian | null>(null);

  const totalPages = pembelian.meta
    ? Math.max(1, Math.ceil(pembelian.meta.total / pembelian.meta.limit))
    : 1;

  if (session.loadingUser) return <DashboardSpinner />;

  return (
    <PengawasShell
      session={session}
      activeId="unit-usaha"
      title="Pembelian Stok"
      subtitle="Pengawasan unit usaha · baca saja"
    >
      <PengawasUnitTabs idUnit={idUnit} />
      <Link href={`/dashboard/pengawas/unit-usaha/${idUnit}`} className="text-xs font-semibold text-emerald-800 hover:underline">
        ← Kembali ke unit
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-950">Riwayat pembelian</h2>
          <p className="mt-1 text-sm text-slate-600">Faktur dapat dibuka untuk audit; pembalikan transaksi tidak tersedia untuk Pengawas.</p>
        </div>
        <span className="border border-amber-300 bg-amber-50 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-900">Baca saja</span>
      </div>

      {pembelian.loading ? (
        <div aria-busy="true" className="border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">Memuat pembelian...</div>
      ) : pembelian.error ? (
        <div role="alert" className="border border-red-200 bg-red-50 p-5 text-sm text-red-800">
          <p className="font-semibold">Pembelian tidak dapat dimuat.</p>
          <p className="mt-1">{pembelian.error}</p>
          <button onClick={pembelian.reload} className="mt-3 underline">Coba lagi</button>
        </div>
      ) : pembelian.items.length === 0 ? (
        <div className="border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">Belum ada pembelian pada unit ini.</div>
      ) : (
        <PembelianTable items={pembelian.items} onDetail={(item) => setDetail(item)} />
      )}

      {totalPages > 1 && (
        <nav aria-label="Pagination pembelian" className="flex items-center justify-between text-xs text-slate-600">
          <span>Halaman {page} dari {totalPages}</span>
          <div className="flex gap-2">
            <button disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="border border-slate-300 px-3 py-2 disabled:opacity-40">Sebelumnya</button>
            <button disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)} className="border border-slate-300 px-3 py-2 disabled:opacity-40">Berikutnya</button>
          </div>
        </nav>
      )}

      {detail && <PembelianDetailDialog item={detail} onClose={() => setDetail(null)} />}
    </PengawasShell>
  );
}
