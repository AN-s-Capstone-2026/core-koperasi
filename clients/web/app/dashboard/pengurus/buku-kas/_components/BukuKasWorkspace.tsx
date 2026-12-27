"use client";

import { FormEvent, useRef, useState } from "react";
import { buatCsvBukuKas } from "@/lib/buku-kas-csv";
import { fetchBukuKas } from "@/lib/retail";
import type { BarisBukuKas, FilterBukuKas } from "@/types/retail";
import BukuKasDetailDialog from "./BukuKasDetailDialog";
import BukuKasSummary from "./BukuKasSummary";
import BukuKasTable from "./BukuKasTable";
import CatatKasDialog from "./CatatKasDialog";
import PengawasWatermark from "./PengawasWatermark";
import { useBukuKas } from "../_hooks/useBukuKas";
import { useBukuKasOptions } from "../_hooks/useBukuKasOptions";

export default function BukuKasWorkspace({ idKoperasi, idUnit, lockUnit = false, canCreate = true, canExport = true }: { idKoperasi: number; idUnit?: number; lockUnit?: boolean; canCreate?: boolean; canExport?: boolean }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterBukuKas>({ id_unit_usaha: idUnit, page: 1, limit: 20 });
  const [detail, setDetail] = useState<BarisBukuKas | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const lastTrigger = useRef<HTMLButtonElement | null>(null);
  const options = useBukuKasOptions(idKoperasi, filter.id_unit_usaha);
  const effectiveUnitId = filter.id_unit_usaha ?? options.units[0]?.id_unit_usaha;
  const data = useBukuKas(idKoperasi, { ...filter, id_unit_usaha: effectiveUnitId });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setFilter((value) => ({ ...value, q: query.trim(), page: 1 }));
  };
  const closeDialog = () => { setDetail(null); setShowCreate(false); lastTrigger.current?.focus(); };
  const exportCsv = async () => {
    if (!effectiveUnitId) return;
    const token = localStorage.getItem("access_token");
    if (!token) {
      setExportError("Sesi berakhir. Silakan login ulang.");
      return;
    }
    setExporting(true);
    setExportError(null);
    const allRows: BarisBukuKas[] = [];
    let page = 1;
    const baseFilter: FilterBukuKas = { ...filter, id_unit_usaha: effectiveUnitId, limit: 100 };
    while (true) {
      const result = await fetchBukuKas(token, idKoperasi, { ...baseFilter, page });
      if (!result.success) {
        setExportError(result.error.message);
        setExporting(false);
        return;
      }
      allRows.push(...result.data);
      const total = result.meta?.total ?? allRows.length;
      const limit = result.meta?.limit ?? 100;
      if (result.data.length === 0 || page * limit >= total) break;
      page += 1;
    }
    const csv = buatCsvBukuKas(allRows);
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `buku-kas-unit-${effectiveUnitId}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
    setExporting(false);
  };
  const totalPages = data.meta ? Math.max(1, Math.ceil(data.meta.total / data.meta.limit)) : 1;

  return <div id="buku-kas" className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-300 pb-4"><div><p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">Arus kas operasional</p><h2 className="mt-1 text-xl font-semibold">Buku Kas per unit usaha</h2><p className="mt-1 max-w-2xl text-sm text-slate-600">Catat pemasukan atau pengeluaran operasional. Setoran simpanan anggota tetap dikelola dari menu Simpanan & Tagihan.</p></div>{canCreate && !data.access?.read_only && <button type="button" onClick={(event) => { lastTrigger.current = event.currentTarget; setShowCreate(true); }} disabled={options.units.length === 0} className="inline-flex w-full items-center justify-center gap-2 border border-emerald-800 bg-emerald-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-300 disabled:shadow-none sm:w-auto"><svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="2"><path d="M10 4v12M4 10h12" strokeLinecap="round" /></svg>Catat transaksi</button>}</header>
    {canExport && data.rows.length > 0 && <div className="flex flex-col items-end gap-2"><button type="button" disabled={exporting} onClick={() => void exportCsv()} className="border border-slate-300 px-4 py-2 text-xs font-semibold disabled:opacity-50">{exporting ? "Menyiapkan CSV…" : "Ekspor CSV (Semua)"}</button>{exportError && <p role="alert" className="text-xs text-red-700">{exportError}</p>}</div>}
    {notice && <p role="status" className="border-l-4 border-emerald-700 bg-emerald-50 px-4 py-3 text-sm">{notice}</p>}
    <form onSubmit={submit} className="border border-slate-200 bg-white p-4"><div className={`grid gap-4 ${lockUnit ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}><label className={lockUnit ? "hidden" : "text-xs font-medium"}>Unit usaha<select value={effectiveUnitId ?? ""} onChange={(event) => setFilter((value) => ({ ...value, id_unit_usaha: Number(event.target.value), id_pelaku: undefined, page: 1 }))} className="mt-1.5 w-full border border-slate-300 px-3 py-2 text-sm"><option value="" disabled>Pilih unit</option>{options.units.map((unit) => <option key={unit.id_unit_usaha} value={unit.id_unit_usaha}>{unit.nama_unit}</option>)}</select></label><label className="text-xs font-medium">Pelaku<select value={filter.id_pelaku ?? ""} onChange={(event) => setFilter((value) => ({ ...value, id_pelaku: event.target.value ? Number(event.target.value) : undefined, page: 1 }))} className="mt-1.5 w-full border border-slate-300 px-3 py-2 text-sm"><option value="">Semua pelaku</option>{options.actors.map((actor) => <option key={actor.id_user} value={actor.id_user}>{actor.nama} — {actor.peran}</option>)}</select></label><label className="text-xs font-medium">Kategori<select value={filter.kategori ?? ""} onChange={(event) => setFilter((value) => ({ ...value, kategori: event.target.value, page: 1 }))} className="mt-1.5 w-full border border-slate-300 px-3 py-2 text-sm"><option value="">Semua kategori</option>{options.categories.map((category) => <option key={category.id_kategori} value={category.nama}>{category.nama}</option>)}</select></label></div><div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-[10rem_10rem_1fr_auto]"><label className="text-xs font-medium">Dari<input type="date" value={filter.dari ?? ""} onChange={(event) => setFilter((value) => ({ ...value, dari: event.target.value, page: 1 }))} className="mt-1.5 w-full border border-slate-300 px-3 py-2 text-sm" /></label><label className="text-xs font-medium">Sampai<input type="date" value={filter.sampai ?? ""} onChange={(event) => setFilter((value) => ({ ...value, sampai: event.target.value, page: 1 }))} className="mt-1.5 w-full border border-slate-300 px-3 py-2 text-sm" /></label><label className="text-xs font-medium">Cari keterangan atau referensi<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} className="mt-1.5 w-full border border-slate-300 px-3 py-2 text-sm" /></label><button className="self-end border border-slate-300 px-4 py-2 text-xs font-semibold">Terapkan</button></div></form>
    {options.error && <p role="alert" className="border border-red-200 bg-red-50 p-4 text-sm text-red-800">{options.error}</p>}
    {data.access?.watermark && <PengawasWatermark text={data.access.watermark} />}
    {data.loading || options.loading ? <div aria-busy="true" className="border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">Memuat Buku Kas…</div> : data.error ? <div role="alert" className="border border-red-200 bg-red-50 p-5 text-sm text-red-800">{data.error}</div> : data.summary ? <><BukuKasSummary value={data.summary} />{data.rows.length ? <BukuKasTable rows={data.rows} onDetail={(row, trigger) => { lastTrigger.current = trigger; setDetail(row); }} /> : <div className="border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">Tidak ada transaksi pada filter ini.</div>}</> : <div className="border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">Pilih unit usaha untuk melihat Buku Kas.</div>}
    {data.meta && totalPages > 1 && <nav aria-label="Pagination Buku Kas" className="flex items-center justify-between text-xs"><span>Halaman {data.meta.page} dari {totalPages}</span><div className="flex gap-2"><button disabled={data.meta.page <= 1} onClick={() => setFilter((value) => ({ ...value, page: data.meta!.page - 1 }))} className="border px-3 py-2 disabled:opacity-40">Sebelumnya</button><button disabled={data.meta.page >= totalPages} onClick={() => setFilter((value) => ({ ...value, page: data.meta!.page + 1 }))} className="border px-3 py-2 disabled:opacity-40">Berikutnya</button></div></nav>}
    {detail && <BukuKasDetailDialog row={detail} onClose={closeDialog} />}
    {showCreate && <CatatKasDialog idKoperasi={idKoperasi} units={options.units} categories={options.categories} initialUnitId={effectiveUnitId} initialBalance={data.summary?.saldo_sekarang} lockUnit={lockUnit} onClose={closeDialog} onSuccess={() => { setNotice("Transaksi Buku Kas berhasil dicatat."); data.reload(); }} />}
  </div>;
}
