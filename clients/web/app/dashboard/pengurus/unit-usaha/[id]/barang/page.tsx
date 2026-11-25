"use client";

import Link from "next/link";
import { FormEvent, useRef, useState } from "react";
import { useParams } from "next/navigation";

import PengurusShell from "@/app/dashboard/pengurus/_components/PengurusShell";
import {
  BukanPengurusCard,
  FullPageSpinner,
  InlineSpinner,
} from "@/app/dashboard/pengurus/_components/PengurusStates";
import { usePengurusSession } from "@/app/dashboard/pengurus/_hooks/usePengurusSession";
import type {
  Barang,
  BuatBarangInput,
  FilterBarang,
  UbahBarangInput,
} from "@/types/retail";
import BarangFormDialog from "../_components/BarangFormDialog";
import BarangTable from "../_components/BarangTable";
import { useBarang } from "../_hooks/useBarang";

export default function BarangPage() {
  const params = useParams<{ id: string }>();
  const idUnit = Number(params.id);
  const session = usePengurusSession();
  const idKoperasi = session.koperasiAktif?.id_koperasi ?? null;
  const [searchInput, setSearchInput] = useState("");
  const [filter, setFilter] = useState<FilterBarang>({ page: 1, limit: 20 });
  const [editing, setEditing] = useState<Barang | "new" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const lastTrigger = useRef<HTMLButtonElement | null>(null);
  const barang = useBarang(idKoperasi, idUnit, filter);

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    setFilter((value) => ({ ...value, q: searchInput.trim(), page: 1 }));
  };
  const openCreate = (trigger: HTMLButtonElement) => {
    lastTrigger.current = trigger;
    setEditing("new");
  };
  const openEdit = (item: Barang, trigger: HTMLButtonElement) => {
    lastTrigger.current = trigger;
    setEditing(item);
  };
  const closeDialog = () => {
    setEditing(null);
    lastTrigger.current?.focus();
  };
  const create = async (input: BuatBarangInput) => {
    const result = await barang.create(input);
    if (result.ok) setNotice("Barang berhasil ditambahkan.");
    return result;
  };
  const update = async (idBarang: number, input: UbahBarangInput) => {
    const result = await barang.update(idBarang, input);
    if (result.ok) setNotice("Barang berhasil diperbarui.");
    return result;
  };

  if (session.loading) return <FullPageSpinner />;
  if (!session.koperasiAktif || idKoperasi === null)
    return (
      <PengurusShell session={session} activeId="unit-usaha" title="Master Barang">
        <BukanPengurusCard judul="Tidak Ada Koperasi yang Dikelola" deskripsi="Master barang tersedia bagi Pengurus aktif." tautanLabel="Kembali ke ringkasan" tautanHref="/dashboard/pengurus" />
      </PengurusShell>
    );

  const totalPages = barang.meta
    ? Math.max(1, Math.ceil(barang.meta.total / barang.meta.limit))
    : 1;
  const page = filter.page ?? 1;

  return (
    <PengurusShell session={session} activeId="unit-usaha" title="Master Barang" subtitle={session.koperasiAktif.koperasi.nama_koperasi} topbarBadge={`${barang.meta?.total ?? barang.items.length} barang`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href={`/dashboard/pengurus/unit-usaha/${idUnit}`} className="text-xs font-semibold text-emerald-800 hover:underline">← Kembali ke unit</Link>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">Katalog barang swalayan</h2>
          <p className="mt-1 text-sm text-slate-600">Kelola identitas dan harga jual. Stok tetap read-only di halaman ini.</p>
        </div>
        <button type="button" onClick={(event) => openCreate(event.currentTarget)} className="rounded-md bg-slate-950 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800">Tambah barang</button>
      </div>

      {notice && <p role="status" className="border-l-4 border-emerald-700 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{notice}</p>}

      <form onSubmit={submitSearch} className="grid gap-3 border border-slate-200 bg-white p-4 sm:grid-cols-[minmax(0,1fr)_10rem_10rem_auto]">
        <label className="text-xs font-medium text-slate-700">Cari barang<input type="search" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Kode, nama, atau merek" className="mt-1.5 w-full border border-slate-300 px-3 py-2 text-sm" /></label>
        <label className="text-xs font-medium text-slate-700">Status<select value={filter.status ?? ""} onChange={(event) => setFilter((value) => ({ ...value, status: event.target.value as FilterBarang["status"], page: 1 }))} className="mt-1.5 w-full border border-slate-300 px-3 py-2 text-sm"><option value="">Semua</option><option>Aktif</option><option>Nonaktif</option></select></label>
        <label className="text-xs font-medium text-slate-700">Stok<select value={filter.stok ?? ""} onChange={(event) => setFilter((value) => ({ ...value, stok: event.target.value as FilterBarang["stok"], page: 1 }))} className="mt-1.5 w-full border border-slate-300 px-3 py-2 text-sm"><option value="">Semua</option><option value="tersedia">Tersedia</option><option value="menipis">Menipis</option><option value="habis">Habis</option></select></label>
        <button className="self-end border border-slate-300 px-4 py-2 text-xs font-semibold">Cari</button>
      </form>

      {barang.loading ? <InlineSpinner label="Memuat barang..." /> : barang.error ? (
        <div role="alert" className="border border-red-200 bg-red-50 p-5 text-sm text-red-800"><p className="font-semibold">{barang.errorCode === "FORBIDDEN" ? "Anda tidak memiliki akses ke katalog unit ini." : "Katalog tidak dapat dimuat."}</p><p className="mt-1">{barang.error}</p>{barang.errorCode !== "FORBIDDEN" && <button type="button" onClick={barang.reload} className="mt-3 underline">Coba lagi</button>}</div>
      ) : barang.items.length === 0 ? (
        <div className="border border-dashed border-slate-300 bg-white p-10 text-center"><h3 className="font-semibold text-slate-900">{filter.q || filter.status || filter.stok ? "Tidak ada hasil yang cocok" : "Belum ada barang"}</h3><p className="mt-1 text-sm text-slate-500">{filter.q || filter.status || filter.stok ? "Ubah filter untuk melihat barang lain." : "Tambahkan barang sebelum mencatat pembelian stok."}</p></div>
      ) : <BarangTable items={barang.items} onEdit={openEdit} />}

      {totalPages > 1 && <nav aria-label="Pagination barang" className="flex items-center justify-between text-xs text-slate-600"><span>Halaman {page} dari {totalPages}</span><div className="flex gap-2"><button type="button" disabled={page <= 1} onClick={() => setFilter((value) => ({ ...value, page: page - 1 }))} className="border border-slate-300 px-3 py-2 disabled:opacity-40">Sebelumnya</button><button type="button" disabled={page >= totalPages} onClick={() => setFilter((value) => ({ ...value, page: page + 1 }))} className="border border-slate-300 px-3 py-2 disabled:opacity-40">Berikutnya</button></div></nav>}

      {editing !== null && <BarangFormDialog key={editing === "new" ? "new" : editing.id_barang} item={editing === "new" ? null : editing} onClose={closeDialog} onCreate={create} onUpdate={update} acting={barang.acting} />}
    </PengurusShell>
  );
}
