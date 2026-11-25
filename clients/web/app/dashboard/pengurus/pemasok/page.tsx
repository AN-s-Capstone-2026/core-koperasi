"use client";

import { FormEvent, useRef, useState } from "react";
import PengurusShell from "@/app/dashboard/pengurus/_components/PengurusShell";
import { FullPageSpinner, InlineSpinner } from "@/app/dashboard/pengurus/_components/PengurusStates";
import { usePengurusSession } from "@/app/dashboard/pengurus/_hooks/usePengurusSession";
import type { BuatPemasokInput, FilterPemasok, Pemasok, UbahPemasokInput } from "@/types/retail";
import PemasokDialog from "./_components/PemasokDialog";
import { usePemasok } from "./_hooks/usePemasok";

export default function PemasokPage() {
  const session = usePengurusSession();
  const tenant = session.koperasiAktif?.id_koperasi ?? null;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterPemasok>({ page: 1, limit: 20 });
  const [editing, setEditing] = useState<Pemasok | "new" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const data = usePemasok(tenant, filter);

  const search = (event: FormEvent) => { event.preventDefault(); setFilter((value) => ({ ...value, q: query.trim(), page: 1 })); };
  const close = () => { setEditing(null); trigger.current?.focus(); };
  const create = async (value: BuatPemasokInput) => { const result = await data.create(value); if (result.ok) setNotice("Pemasok berhasil ditambahkan."); return result; };
  const update = async (id: number, value: UbahPemasokInput) => { const result = await data.update(id, value); if (result.ok) setNotice("Pemasok berhasil diperbarui; histori pembelian tetap tersimpan."); return result; };

  if (session.loading) return <FullPageSpinner />;
  const page = filter.page ?? 1;
  const pages = data.meta ? Math.max(1, Math.ceil(data.meta.total / data.meta.limit)) : 1;

  return <PengurusShell session={session} activeId="pemasok" title="Pemasok" subtitle={session.koperasiAktif?.koperasi.nama_koperasi}>
    <div className="flex flex-wrap justify-between gap-3"><div><h2 className="text-2xl font-semibold">Direktori pemasok</h2><p className="mt-1 text-sm text-slate-600">Lihat identitas pemasok dan unit usaha yang pernah menggunakan jasanya.</p></div><button onClick={(event) => { trigger.current = event.currentTarget; setEditing("new"); }} className="bg-slate-950 px-4 py-2.5 text-xs font-semibold text-white">Tambah pemasok</button></div>
    {notice && <p role="status" className="border-l-4 border-emerald-700 bg-emerald-50 p-4 text-sm">{notice}</p>}
    <form onSubmit={search} className="grid gap-3 border bg-white p-4 sm:grid-cols-[1fr_10rem_auto]"><label className="text-xs">Cari<input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nama, alamat, telepon" className="mt-1 w-full border px-3 py-2" /></label><label className="text-xs">Status<select value={filter.status ?? ""} onChange={(event) => setFilter((value) => ({ ...value, status: event.target.value as FilterPemasok["status"], page: 1 }))} className="mt-1 w-full border px-3 py-2"><option value="">Semua</option><option>Aktif</option><option>Nonaktif</option></select></label><button className="self-end border px-4 py-2 text-xs">Cari</button></form>
    {data.loading ? <InlineSpinner label="Memuat pemasok..." /> : data.error ? <p role="alert" className="text-red-700">{data.error}</p> : data.items.length === 0 ? <div className="border border-dashed p-10 text-center text-sm text-slate-500">Belum ada pemasok yang cocok.</div> : <div className="max-w-full [contain:layout_paint] overflow-x-auto border bg-white"><table className="w-[820px] table-fixed text-left text-sm"><thead className="bg-slate-50 text-xs"><tr><th className="w-40 px-4 py-3">Nama</th><th className="w-40 px-4 py-3">Kontak</th><th className="w-64 px-4 py-3">Unit pengguna</th><th className="w-24 px-4 py-3">Status</th><th className="w-20 px-4 py-3"><span className="sr-only">Aksi</span></th></tr></thead><tbody className="divide-y">{data.items.map((item) => <tr key={item.id_pemasok}><td className="px-4 py-4 font-semibold">{item.nama}</td><td className="px-4 py-4"><p>{item.alamat ?? "—"}</p><p className="mt-1 text-xs text-slate-500">{item.nomor_telepon ?? "Tanpa telepon"}</p></td><td className="px-4 py-4">{item.unit_usaha.length > 0 ? <ul className="flex flex-wrap gap-1.5">{item.unit_usaha.map((unit) => <li key={unit.id_unit_usaha} className="border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs text-emerald-900">{unit.nama_unit}</li>)}</ul> : <span className="text-xs text-slate-500">Belum dipakai unit usaha</span>}</td><td className="px-4 py-4">{item.status}</td><td className="px-4 py-4"><button onClick={(event) => { trigger.current = event.currentTarget; setEditing(item); }} className="text-xs font-semibold text-emerald-800 underline">Edit</button></td></tr>)}</tbody></table></div>}
    {pages > 1 && <nav className="flex justify-between text-xs"><span>Halaman {page} dari {pages}</span><div className="flex gap-2"><button disabled={page <= 1} onClick={() => setFilter((value) => ({ ...value, page: page - 1 }))} className="border px-3 py-2 disabled:opacity-40">Sebelumnya</button><button disabled={page >= pages} onClick={() => setFilter((value) => ({ ...value, page: page + 1 }))} className="border px-3 py-2 disabled:opacity-40">Berikutnya</button></div></nav>}
    {editing !== null && <PemasokDialog key={editing === "new" ? "new" : editing.id_pemasok} item={editing === "new" ? null : editing} acting={data.acting} onClose={close} onCreate={create} onUpdate={update} />}
  </PengurusShell>;
}
