"use client";
import { useState } from "react";
import { InlineSpinner } from "@/app/dashboard/pengurus/_components/PengurusStates";
import MutasiStokTable from "@/app/dashboard/pengurus/unit-usaha/[id]/_components/MutasiStokTable";
import StokTable from "@/app/dashboard/pengurus/unit-usaha/[id]/_components/StokTable";
import { useStok } from "@/app/dashboard/pengurus/unit-usaha/[id]/_hooks/useStok";
import PengelolaRoute from "../_components/PengelolaRoute";
import { usePengelolaSession } from "../_hooks/usePengelolaSession";
export default function StokPengelolaPage() { const session = usePengelolaSession(); const context = session.context; const unit = context?.unit_usaha; const [q, setQ] = useState(""); const data = useStok((session.can("unit_usaha.barang.view") ? context?.id_koperasi ?? null : null), unit?.id_unit_usaha ?? 0, { q, page: 1, limit: 100 }, { page: 1, limit: 100 }); return <PengelolaRoute session={session} activeId="stok" title="Stok" permission="unit_usaha.barang.view" module="INVENTARIS"><div><h2 className="text-2xl font-semibold">Saldo dan mutasi stok</h2><p className="mt-1 text-sm text-slate-600">Read-only; perubahan berasal dari transaksi unit.</p></div><label className="text-xs">Cari barang<input value={q} onChange={(e) => setQ(e.target.value)} className="mt-1 block w-full border px-3 py-2 text-sm sm:max-w-md" /></label>{data.loading ? <InlineSpinner label="Memuat stok..." /> : data.error ? <p role="alert" className="text-red-700">{data.error}</p> : <><section><h3 className="mb-3 font-semibold">Saldo stok</h3><StokTable items={data.stock} /></section><section><h3 className="mb-3 font-semibold">Ledger mutasi</h3><MutasiStokTable items={data.movements} /></section></>}</PengelolaRoute>; }
