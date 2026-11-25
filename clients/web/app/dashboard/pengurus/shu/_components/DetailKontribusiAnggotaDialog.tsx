"use client";

import { useEffect, useRef, useState } from "react";
import { fetchDetailKontribusiAnggotaShu } from "@/lib/shu";
import type { DetailKontribusiAnggotaShu, KontribusiAnggotaShu, PeriodeShu } from "@/types/shu";

const rupiah = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
export default function DetailKontribusiAnggotaDialog({ selected, idKoperasi, periode, trigger, onClose }: { selected: KontribusiAnggotaShu | null; idKoperasi: number; periode: PeriodeShu; trigger: HTMLElement | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [detail, setDetail] = useState<DetailKontribusiAnggotaShu | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!selected) return;
    dialog.current?.showModal(); closeButton.current?.focus();
    const token = localStorage.getItem("access_token"); if (!token) return;
    let cancelled = false;
    void fetchDetailKontribusiAnggotaShu(token, idKoperasi, selected.id_anggota, periode).then((result) => { if (cancelled) return; if (result.success) setDetail(result.data); else setError(result.error.message); });
    return () => { cancelled = true; };
  }, [selected, idKoperasi, periode]);
  const close = () => { dialog.current?.close(); onClose(); trigger?.focus(); };
  return <dialog ref={dialog} onCancel={(e) => { e.preventDefault(); close(); }} className="m-auto w-[min(92vw,44rem)] border border-slate-300 bg-white p-0 backdrop:bg-slate-950/40"><div className="flex items-start justify-between border-b p-5"><div><h2 className="font-semibold">Detail kontribusi anggota</h2><p className="text-xs text-slate-500">{selected?.nama} · {selected?.no_anggota}</p></div><button ref={closeButton} onClick={close} className="border px-3 py-1.5 text-xs font-semibold">Tutup</button></div><div className="space-y-5 p-5">{error ? <p role="alert" className="text-sm text-red-700">{error}</p> : !detail ? <p role="status" className="text-sm text-slate-500">Memuat rincian…</p> : <><div className="grid gap-3 sm:grid-cols-2"><div className="border p-4"><h3 className="text-xs font-semibold uppercase text-slate-500">Transaksi Toko</h3><p className="mt-2 font-mono text-lg font-semibold">{rupiah.format(detail.transaksi_toko.total_nominal)}</p><p className="text-xs">{detail.transaksi_toko.jumlah_transaksi} transaksi</p></div><div className="border p-4"><h3 className="text-xs font-semibold uppercase text-slate-500">Simpanan sukarela</h3><p className="mt-2 font-mono text-lg font-semibold">{rupiah.format(detail.simpanan_sukarela.total_setoran)}</p><p className="text-xs">{detail.simpanan_sukarela.jumlah_setoran} setoran</p></div></div><section><h3 className="mb-2 text-sm font-semibold">Aktivitas per Toko</h3>{detail.unit_usaha.length === 0 ? <p className="text-sm text-slate-500">Tidak ada transaksi anggota pada periode ini.</p> : <ul className="divide-y border">{detail.unit_usaha.map((unit) => <li key={unit.id_unit_usaha} className="flex justify-between gap-4 p-3 text-sm"><span>{unit.nama_unit}<small className="block text-slate-500">{unit.jumlah_transaksi} transaksi · terakhir {unit.transaksi_terakhir ?? "—"}</small></span><strong className="font-mono">{rupiah.format(unit.total_nominal)}</strong></li>)}</ul>}</section></>}</div></dialog>;
}
