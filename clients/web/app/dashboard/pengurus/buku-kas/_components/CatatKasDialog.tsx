"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { buatKunciIdempotensi, createTransaksiUnit } from "@/lib/unit-usaha";
import type { KategoriTransaksiUnit, UnitUsaha } from "@/types/unit-usaha";

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());

export default function CatatKasDialog({ idKoperasi, units, categories, initialUnitId, lockUnit = false, onClose, onSuccess }: { idKoperasi: number; units: UnitUsaha[]; categories: KategoriTransaksiUnit[]; initialUnitId?: number; lockUnit?: boolean; onClose: () => void; onSuccess: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [unitId, setUnitId] = useState(initialUnitId ?? units[0]?.id_unit_usaha ?? 0);
  const [type, setType] = useState<"Pemasukan" | "Pengeluaran">("Pemasukan");
  const [acting, setActing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const options = useMemo(() => categories.filter((item) => item.jenis === type && !/simpanan/i.test(item.nama)), [categories, type]);

  useEffect(() => { dialog.current?.showModal(); }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const nominal = Number(data.get("nominal"));
    const categoryId = Number(data.get("id_kategori"));
    if (!unitId || !Number.isSafeInteger(nominal) || nominal <= 0 || !options.some((item) => item.id_kategori === categoryId)) { setError("Unit, kategori, dan nominal wajib valid."); return; }
    const token = localStorage.getItem("access_token");
    if (!token) { setError("Sesi berakhir."); return; }
    setActing(true);
    const result = await createTransaksiUnit(token, idKoperasi, unitId, { jenis: type, id_kategori: categoryId, nominal, tanggal_transaksi: String(data.get("tanggal")), metode: String(data.get("metode")) as "Tunai" | "Transfer", referensi_eksternal: String(data.get("referensi")).trim() || null, deskripsi: String(data.get("deskripsi")).trim() }, buatKunciIdempotensi());
    setActing(false);
    if (!result.success) { setError(result.error.message); return; }
    onSuccess();
    dialog.current?.close();
  };

  return <dialog ref={dialog} onClose={onClose} className="m-auto w-[min(42rem,calc(100%-2rem))] border border-slate-300 bg-white p-0 backdrop:bg-slate-950/50"><form onSubmit={submit} className="p-5 sm:p-6"><h2 className="text-lg font-semibold">Catat transaksi Buku Kas</h2><p className="mt-1 text-sm text-slate-500">Untuk operasional unit. Setoran simpanan tetap dicatat melalui Simpanan & Tagihan.</p><div className="mt-5 grid gap-4 sm:grid-cols-2"><label className="text-xs font-medium">Unit usaha<select value={unitId} disabled={lockUnit} onChange={(event) => setUnitId(Number(event.target.value))} className="mt-1.5 w-full border px-3 py-2 text-sm">{units.map((unit) => <option key={unit.id_unit_usaha} value={unit.id_unit_usaha}>{unit.nama_unit}</option>)}</select></label><label className="text-xs font-medium">Jenis<select value={type} onChange={(event) => setType(event.target.value as typeof type)} className="mt-1.5 w-full border px-3 py-2 text-sm"><option>Pemasukan</option><option>Pengeluaran</option></select></label><label className="text-xs font-medium">Kategori<select name="id_kategori" key={type} className="mt-1.5 w-full border px-3 py-2 text-sm">{options.map((item) => <option key={item.id_kategori} value={item.id_kategori}>{item.nama}</option>)}</select></label><label className="text-xs font-medium">Nominal<input name="nominal" type="number" min="1" step="1" required className="mt-1.5 w-full border px-3 py-2 text-sm" /></label><label className="text-xs font-medium">Tanggal<input name="tanggal" type="date" defaultValue={today()} required className="mt-1.5 w-full border px-3 py-2 text-sm" /></label><label className="text-xs font-medium">Metode<select name="metode" className="mt-1.5 w-full border px-3 py-2 text-sm"><option>Transfer</option><option>Tunai</option></select></label><label className="text-xs font-medium sm:col-span-2">Referensi eksternal<input name="referensi" className="mt-1.5 w-full border px-3 py-2 text-sm" /></label><label className="text-xs font-medium sm:col-span-2">Deskripsi<input name="deskripsi" required className="mt-1.5 w-full border px-3 py-2 text-sm" /></label></div>{error && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}<div className="mt-6 flex justify-end gap-2"><button type="button" onClick={() => dialog.current?.close()} className="border px-4 py-2 text-xs">Batal</button><button disabled={acting || options.length === 0} className="bg-slate-950 px-4 py-2 text-xs font-semibold text-white disabled:opacity-40">{acting ? "Menyimpanâ€¦" : "Simpan transaksi"}</button></div></form></dialog>;
}
