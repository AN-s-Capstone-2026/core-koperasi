"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useParams } from "next/navigation";
import PengurusShell from "@/app/dashboard/pengurus/_components/PengurusShell";
import { FullPageSpinner, InlineSpinner } from "@/app/dashboard/pengurus/_components/PengurusStates";
import { usePengurusSession } from "@/app/dashboard/pengurus/_hooks/usePengurusSession";
import MutasiStokTable from "../_components/MutasiStokTable";
import StokTable from "../_components/StokTable";
import { useStok } from "../_hooks/useStok";

export default function StokPage() {
  const params = useParams<{ id: string }>();
  const idUnit = Number(params.id);
  const session = usePengurusSession();
  const idKoperasi = session.koperasiAktif?.id_koperasi ?? null;
  const [search, setSearch] = useState("");
  const [stockFilter, setStockFilter] = useState({ q: "", status: "", page: 1, limit: 100 });
  const [movementType, setMovementType] = useState("");
  const data = useStok(idKoperasi, idUnit, stockFilter, { jenis: movementType as never, page: 1, limit: 100 });
  const submit = (event: FormEvent) => { event.preventDefault(); setStockFilter((value) => ({ ...value, q: search.trim(), page: 1 })); };
  if (session.loading) return <FullPageSpinner />;
  return <PengurusShell session={session} activeId="unit-usaha" title="Stok Swalayan" subtitle={session.koperasiAktif?.koperasi.nama_koperasi}>
    <div><Link href={`/dashboard/pengurus/unit-usaha/${idUnit}`} className="text-xs font-semibold text-emerald-800 hover:underline">← Kembali ke unit</Link><h2 className="mt-2 text-2xl font-semibold">Saldo dan mutasi stok</h2><p className="mt-1 text-sm text-slate-600">Read-only; perubahan hanya berasal dari transaksi dan reversal.</p></div>
    <form onSubmit={submit} className="grid gap-3 border bg-white p-4 sm:grid-cols-[1fr_10rem_auto]"><label className="text-xs">Cari barang<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} className="mt-1 w-full border px-3 py-2 text-sm" /></label><label className="text-xs">Status stok<select value={stockFilter.status} onChange={(event) => setStockFilter((value) => ({ ...value, status: event.target.value }))} className="mt-1 w-full border px-3 py-2 text-sm"><option value="">Semua</option><option value="tersedia">Tersedia</option><option value="menipis">Menipis</option><option value="habis">Habis</option></select></label><button className="self-end border px-4 py-2 text-xs font-semibold">Cari</button></form>
    {data.loading ? <InlineSpinner label="Memuat stok..." /> : data.error ? <div role="alert" className="border border-red-200 bg-red-50 p-5 text-sm text-red-800">{data.error}</div> : <><section><h2 className="mb-3 font-semibold">Saldo stok</h2><StokTable items={data.stock} /></section><section><div className="mb-3 flex flex-wrap items-end justify-between gap-3"><h2 className="font-semibold">Ledger mutasi</h2><label className="text-xs">Jenis<select value={movementType} onChange={(event) => setMovementType(event.target.value)} className="ml-2 border px-3 py-2"><option value="">Semua</option><option>Pembelian</option><option>Penjualan</option><option>Pembalikan Pembelian</option><option>Pembalikan Penjualan</option></select></label></div><MutasiStokTable items={data.movements} /></section></>}
  </PengurusShell>;
}
