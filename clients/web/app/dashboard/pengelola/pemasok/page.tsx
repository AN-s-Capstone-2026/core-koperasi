"use client";
import { useRef, useState } from "react";
import { InlineSpinner } from "@/app/dashboard/pengurus/_components/PengurusStates";
import PemasokDialog from "@/app/dashboard/pengurus/pemasok/_components/PemasokDialog";
import { usePemasok } from "@/app/dashboard/pengurus/pemasok/_hooks/usePemasok";
import type { BuatPemasokInput, Pemasok, UbahPemasokInput } from "@/types/retail";
import PengelolaRoute from "../_components/PengelolaRoute";
import { usePengelolaSession } from "../_hooks/usePengelolaSession";
export default function PemasokPengelolaPage() {
  const session = usePengelolaSession(); const context = session.context; const [editing, setEditing] = useState<Pemasok | "new" | null>(null); const trigger = useRef<HTMLButtonElement | null>(null); const data = usePemasok((session.can("pemasok.manage") ? context?.id_koperasi ?? null : null), { page: 1, limit: 100 }); const canCreate = session.can("pemasok.manage"); const canUpdate = session.can("pemasok.manage"); const close = () => { setEditing(null); trigger.current?.focus(); };
  return <PengelolaRoute session={session} activeId="pemasok" title="Pemasok" permission="pemasok.manage" module="PEMBELIAN">
    <div className="flex flex-wrap justify-between gap-3"><div><h2 className="text-2xl font-semibold">Direktori pemasok</h2><p className="mt-1 text-sm text-slate-600">Pemasok koperasi yang tersedia untuk pembelian unit.</p></div>{canCreate && <button onClick={(e) => { trigger.current = e.currentTarget; setEditing("new"); }} className="bg-slate-950 px-4 py-2.5 text-xs font-semibold text-white">Tambah pemasok</button>}</div>
    {data.loading ? <InlineSpinner label="Memuat pemasok..." /> : data.error ? <p role="alert" className="text-red-700">{data.error}</p> : <div className="overflow-x-auto border bg-white"><table className="w-full min-w-[680px] text-left text-sm"><thead className="bg-slate-50 text-xs"><tr><th className="px-4 py-3">Nama</th><th className="px-4 py-3">Kontak</th><th className="px-4 py-3">Status</th>{canUpdate && <th><span className="sr-only">Aksi</span></th>}</tr></thead><tbody className="divide-y">{data.items.map((item) => <tr key={item.id_pemasok}><td className="px-4 py-3 font-semibold">{item.nama}</td><td className="px-4 py-3">{item.nomor_telepon ?? "—"}</td><td className="px-4 py-3">{item.status}</td>{canUpdate && <td className="px-4 py-3"><button onClick={(e) => { trigger.current = e.currentTarget; setEditing(item); }} className="text-xs font-semibold underline">Edit</button></td>}</tr>)}</tbody></table></div>}
    {editing && <PemasokDialog key={editing === "new" ? "new" : editing.id_pemasok} item={editing === "new" ? null : editing} acting={data.acting} onClose={close} onCreate={(input: BuatPemasokInput) => data.create(input)} onUpdate={(id: number, input: UbahPemasokInput) => data.update(id, input)} />}
  </PengelolaRoute>;
}
