"use client";
import { FormEvent, useRef, useState } from "react";
import { InlineSpinner } from "@/app/dashboard/pengurus/_components/PengurusStates";
import BarangFormDialog from "@/app/dashboard/pengurus/unit-usaha/[id]/_components/BarangFormDialog";
import BarangTable from "@/app/dashboard/pengurus/unit-usaha/[id]/_components/BarangTable";
import { useBarang } from "@/app/dashboard/pengurus/unit-usaha/[id]/_hooks/useBarang";
import type { Barang, BuatBarangInput, FilterBarang, UbahBarangInput } from "@/types/retail";
import PengelolaRoute from "../_components/PengelolaRoute";
import { usePengelolaSession } from "../_hooks/usePengelolaSession";
export default function BarangPengelolaPage() {
  const session = usePengelolaSession(); const context = session.context; const unit = context?.unit_usaha;
  const [query, setQuery] = useState(""); const [filter, setFilter] = useState<FilterBarang>({ page: 1, limit: 20 }); const [editing, setEditing] = useState<Barang | "new" | null>(null); const trigger = useRef<HTMLButtonElement | null>(null);
  const data = useBarang((session.can("unit_usaha.barang.view") ? context?.id_koperasi ?? null : null), unit?.id_unit_usaha ?? 0, filter); const canCreate = session.can("unit_usaha.barang.manage"); const canUpdate = session.can("unit_usaha.barang.manage");
  const close = () => { setEditing(null); trigger.current?.focus(); };
  return <PengelolaRoute session={session} activeId="barang" title="Barang" permission="unit_usaha.barang.view" module="KATALOG_BARANG" forbidden={data.errorCode === "FORBIDDEN"}>
    <div className="flex flex-wrap justify-between gap-3"><div><h2 className="text-2xl font-semibold">Katalog barang</h2><p className="mt-1 text-sm text-slate-600">Identitas dan harga barang unit Anda.</p></div>{canCreate && <button onClick={(e) => { trigger.current = e.currentTarget; setEditing("new"); }} className="bg-slate-950 px-4 py-2.5 text-xs font-semibold text-white">Tambah barang</button>}</div>
    <form onSubmit={(e: FormEvent) => { e.preventDefault(); setFilter((x) => ({ ...x, q: query.trim(), page: 1 })); }} className="flex gap-2 border bg-white p-4"><label className="flex-1 text-xs">Cari barang<input value={query} onChange={(e) => setQuery(e.target.value)} className="mt-1 w-full border px-3 py-2 text-sm" /></label><button className="self-end border px-4 py-2 text-xs">Cari</button></form>
    {data.loading ? <InlineSpinner label="Memuat barang..." /> : data.error ? <p role="alert" className="text-red-700">{data.error}</p> : <BarangTable items={data.items} onEdit={canUpdate ? (item, button) => { trigger.current = button; setEditing(item); } : undefined} />}
    {editing && <BarangFormDialog key={editing === "new" ? "new" : editing.id_barang} item={editing === "new" ? null : editing} acting={data.acting} onClose={close} onCreate={(input: BuatBarangInput) => data.create(input)} onUpdate={(id: number, input: UbahBarangInput) => data.update(id, input)} />}
  </PengelolaRoute>;
}
