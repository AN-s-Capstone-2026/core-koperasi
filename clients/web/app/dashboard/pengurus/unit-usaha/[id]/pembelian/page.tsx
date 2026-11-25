"use client";

import Link from "next/link";
import { FormEvent, useRef, useState } from "react";
import { useParams } from "next/navigation";
import PengurusShell from "@/app/dashboard/pengurus/_components/PengurusShell";
import { FullPageSpinner, InlineSpinner } from "@/app/dashboard/pengurus/_components/PengurusStates";
import { usePengurusSession } from "@/app/dashboard/pengurus/_hooks/usePengurusSession";
import type { FilterPembelian, Pembelian } from "@/types/retail";
import PembelianDetailDialog from "../_components/PembelianDetailDialog";
import PembelianReversalDialog from "../_components/PembelianReversalDialog";
import PembelianTable from "../_components/PembelianTable";
import { useRiwayatPembelian } from "../_hooks/usePembelian";

export default function PembelianPage() {
  const params = useParams<{ id: string }>();
  const idUnit = Number(params.id);
  const session = usePengurusSession();
  const idKoperasi = session.koperasiAktif?.id_koperasi ?? null;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterPembelian>({ page: 1, limit: 20 });
  const [detail, setDetail] = useState<Pembelian | null>(null);
  const [reversal, setReversal] = useState<Pembelian | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const lastTrigger = useRef<HTMLButtonElement | null>(null);
  const history = useRiwayatPembelian(idKoperasi, idUnit, filter);
  const search = (event: FormEvent) => { event.preventDefault(); setFilter((value) => ({ ...value, q: query.trim(), page: 1 })); };
  const openDetail = async (item: Pembelian, trigger: HTMLButtonElement) => { lastTrigger.current = trigger; const result = await history.detail(item.id_pembelian); if (result.ok && result.data) setDetail(result.data); else setNotice(result.message ?? "Detail gagal dimuat."); };
  const openReversal = (item: Pembelian, trigger: HTMLButtonElement) => { setDetail(null); lastTrigger.current = trigger; setReversal(item); };
  const close = () => { setDetail(null); setReversal(null); lastTrigger.current?.focus(); };
  const reverse = async (reason: string) => { if (!reversal) return { ok: false, message: "Transaksi tidak dipilih." }; const result = await history.reverse(reversal, reason); if (result.ok) setNotice("Pembelian berhasil dibalik tanpa menghapus transaksi asli."); return result; };

  if (session.loading) return <FullPageSpinner />;
  const page = filter.page ?? 1;
  const totalPages = history.meta ? Math.max(1, Math.ceil(history.meta.total / history.meta.limit)) : 1;
  return <PengurusShell session={session} activeId="unit-usaha" title="Riwayat Pembelian" subtitle={session.koperasiAktif?.koperasi.nama_koperasi}>
    <div className="flex flex-wrap items-end justify-between gap-3"><div><Link href={`/dashboard/pengurus/unit-usaha/${idUnit}`} className="text-xs font-semibold text-emerald-800 hover:underline">← Kembali ke unit</Link><h2 className="mt-2 text-2xl font-semibold">Pembelian stok</h2><p className="mt-1 text-sm text-slate-600">Histori immutable dengan detail stok dan Buku Kas.</p></div><Link href={`/dashboard/pengurus/unit-usaha/${idUnit}/pembelian/baru`} className="bg-slate-950 px-4 py-2.5 text-xs font-semibold text-white">Catat pembelian</Link></div>
    {notice && <p role="status" className="border-l-4 border-emerald-700 bg-emerald-50 px-4 py-3 text-sm">{notice}</p>}
    <form onSubmit={search} className="grid gap-3 border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-[1fr_10rem_10rem_10rem_auto]"><label className="text-xs">Cari<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Referensi, faktur, pemasok" className="mt-1 w-full border px-3 py-2 text-sm" /></label><label className="text-xs">Dari<input type="date" value={filter.dari ?? ""} onChange={(event) => setFilter((value) => ({ ...value, dari: event.target.value, page: 1 }))} className="mt-1 w-full border px-3 py-2 text-sm" /></label><label className="text-xs">Sampai<input type="date" value={filter.sampai ?? ""} onChange={(event) => setFilter((value) => ({ ...value, sampai: event.target.value, page: 1 }))} className="mt-1 w-full border px-3 py-2 text-sm" /></label><label className="text-xs">Status<select value={filter.status ?? ""} onChange={(event) => setFilter((value) => ({ ...value, status: event.target.value as FilterPembelian["status"], page: 1 }))} className="mt-1 w-full border px-3 py-2 text-sm"><option value="">Semua</option><option>Tercatat</option><option>Dibalik</option></select></label><button className="self-end border px-4 py-2 text-xs font-semibold">Cari</button></form>
    {history.loading ? <InlineSpinner label="Memuat pembelian..." /> : history.error ? <div role="alert" className="border border-red-200 bg-red-50 p-5 text-sm text-red-800">{history.error}</div> : history.items.length === 0 ? <div className="border border-dashed bg-white p-10 text-center text-sm text-slate-500">Belum ada pembelian yang cocok.</div> : <PembelianTable items={history.items} onDetail={(item, trigger) => void openDetail(item, trigger)} />}
    {totalPages > 1 && <nav aria-label="Pagination pembelian" className="flex justify-between text-xs"><span>Halaman {page} dari {totalPages}</span><div className="flex gap-2"><button disabled={page <= 1} onClick={() => setFilter((value) => ({ ...value, page: page - 1 }))} className="border px-3 py-2 disabled:opacity-40">Sebelumnya</button><button disabled={page >= totalPages} onClick={() => setFilter((value) => ({ ...value, page: page + 1 }))} className="border px-3 py-2 disabled:opacity-40">Berikutnya</button></div></nav>}
    {detail && <PembelianDetailDialog item={detail} onClose={close} onReverse={openReversal} />}
    {reversal && <PembelianReversalDialog item={reversal} acting={history.acting} onClose={close} onSubmit={reverse} />}
  </PengurusShell>;
}
