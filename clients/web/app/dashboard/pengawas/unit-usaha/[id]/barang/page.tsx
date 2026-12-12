"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { FormEvent, useState } from "react";

import { DashboardSpinner } from "../../../../_components/DashboardShell";
import { useDashboardSession } from "../../../../_hooks/useDashboardSession";
import PengawasShell from "../../../_components/PengawasShell";
import PengawasUnitTabs from "../../_components/PengawasUnitTabs";
import { useBarangPengawas } from "../../_hooks/useDataUnitPengawas";
import BarangTable from "@/app/dashboard/pengurus/unit-usaha/[id]/_components/BarangTable";
import type { FilterBarang } from "@/types/retail";

export default function PengawasUnitBarangPage() {
  const params = useParams<{ id: string }>();
  const idUnit = Number(params.id);
  const session = useDashboardSession({ requiredRole: "Pengawas" });
  const idKoperasi = session.user?.id_koperasi ?? null;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterBarang>({ page: 1, limit: 20 });
  const barang = useBarangPengawas(idKoperasi, Number.isInteger(idUnit) ? idUnit : null, filter);

  const search = (event: FormEvent) => {
    event.preventDefault();
    setFilter((value) => ({ ...value, q: query.trim(), page: 1 }));
  };
  const totalPages = barang.meta
    ? Math.max(1, Math.ceil(barang.meta.total / barang.meta.limit))
    : 1;
  const page = filter.page ?? 1;

  if (session.loadingUser) return <DashboardSpinner />;

  return (
    <PengawasShell
      session={session}
      activeId="unit-usaha"
      title="Master Barang"
      subtitle="Pengawasan unit usaha · baca saja"
    >
      <PengawasUnitTabs idUnit={idUnit} />
      <Link href={`/dashboard/pengawas/unit-usaha/${idUnit}`} className="text-xs font-semibold text-emerald-800 hover:underline">
        ← Kembali ke unit
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-950">Katalog barang unit</h2>
          <p className="mt-1 text-sm text-slate-600">Data dibaca langsung dari server; tidak ada tombol tambah atau ubah barang.</p>
        </div>
        <span className="border border-amber-300 bg-amber-50 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-900">Baca saja</span>
      </div>

      <form onSubmit={search} className="grid gap-3 border border-slate-200 bg-white p-4 sm:grid-cols-[1fr_auto]">
        <label className="text-xs font-medium text-slate-700">
          Cari barang
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Nama atau kode barang"
            className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <button className="self-end border border-slate-300 px-4 py-2 text-xs font-semibold">Cari</button>
      </form>

      {barang.loading ? (
        <div aria-busy="true" className="border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">Memuat barang...</div>
      ) : barang.error ? (
        <div role="alert" className="border border-red-200 bg-red-50 p-5 text-sm text-red-800">
          <p className="font-semibold">Barang tidak dapat dimuat.</p>
          <p className="mt-1">{barang.error}</p>
          <button onClick={barang.reload} className="mt-3 underline">Coba lagi</button>
        </div>
      ) : barang.items.length === 0 ? (
        <div className="border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">Belum ada barang pada unit ini.</div>
      ) : (
        <BarangTable items={barang.items} />
      )}

      {totalPages > 1 && (
        <nav aria-label="Pagination barang" className="flex items-center justify-between text-xs text-slate-600">
          <span>Halaman {page} dari {totalPages}</span>
          <div className="flex gap-2">
            <button disabled={page <= 1} onClick={() => setFilter((value) => ({ ...value, page: page - 1 }))} className="border border-slate-300 px-3 py-2 disabled:opacity-40">Sebelumnya</button>
            <button disabled={page >= totalPages} onClick={() => setFilter((value) => ({ ...value, page: page + 1 }))} className="border border-slate-300 px-3 py-2 disabled:opacity-40">Berikutnya</button>
          </div>
        </nav>
      )}
    </PengawasShell>
  );
}
