"use client";

import { useEffect, useRef } from "react";

const rupiah = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });

export default function PembelianConfirmation({
  total,
  balance,
  itemCount,
  acting,
  onCancel,
  onConfirm,
}: {
  total: number;
  balance: number;
  itemCount: number;
  acting: boolean;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);

  return (
    <dialog ref={dialog} onClose={onCancel} className="m-auto w-[min(30rem,calc(100%-2rem))] border border-slate-300 bg-white p-0 backdrop:bg-slate-950/50">
      <div className="p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-slate-950">Konfirmasi pembelian stok</h2>
        <p className="mt-2 text-sm text-slate-600">Pastikan pemasok, faktur, jumlah, dan harga sudah benar. Transaksi tercatat tidak dapat diedit.</p>
        <dl className="mt-5 grid gap-3 border-y border-slate-200 py-4 text-sm">
          <div className="flex justify-between gap-4"><dt className="text-slate-500">Jumlah item</dt><dd className="font-semibold">{itemCount}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-slate-500">Total preview</dt><dd className="font-mono font-semibold">{rupiah.format(total)}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-slate-500">Saldo Buku Kas</dt><dd className="font-mono font-semibold">{rupiah.format(balance)}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-slate-500">Sisa preview</dt><dd className={`font-mono font-semibold ${balance - total < 0 ? "text-red-700" : "text-emerald-700"}`}>{rupiah.format(balance - total)}</dd></div>
        </dl>
        {balance < total && <p role="alert" className="mt-4 text-sm text-red-700">Saldo tidak cukup. Server akan menolak pembelian tanpa mengubah stok.</p>}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" disabled={acting} onClick={() => dialog.current?.close()} className="border border-slate-300 px-4 py-2 text-xs">Periksa lagi</button>
          <button type="button" disabled={acting || balance < total} onClick={() => void onConfirm()} className="bg-slate-950 px-4 py-2 text-xs font-semibold text-white disabled:opacity-40">{acting ? "Menyimpan…" : "Konfirmasi & simpan"}</button>
        </div>
      </div>
    </dialog>
  );
}
