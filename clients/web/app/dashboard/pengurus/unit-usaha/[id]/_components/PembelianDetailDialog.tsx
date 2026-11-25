"use client";

import { useEffect, useRef } from "react";
import type { Pembelian } from "@/types/retail";

const rupiah = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });

export default function PembelianDetailDialog({ item, onClose, onReverse }: { item: Pembelian; onClose: () => void; onReverse?: (item: Pembelian, trigger: HTMLButtonElement) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return (
    <dialog ref={dialog} onClose={onClose} className="m-auto max-h-[90vh] w-[min(46rem,calc(100%-2rem))] overflow-y-auto border border-slate-300 bg-white p-0 backdrop:bg-slate-950/50">
      <div className="p-5 sm:p-6"><div className="flex items-start justify-between gap-4"><div><p className="font-mono text-xs text-emerald-800">{item.no_referensi}</p><h2 className="mt-1 text-lg font-semibold">Detail pembelian stok</h2></div><span className="border border-slate-200 px-2 py-1 text-xs font-semibold">{item.status}</span></div>
        <dl className="mt-5 grid gap-3 border-y border-slate-200 py-4 text-sm sm:grid-cols-2"><div><dt className="text-xs text-slate-500">Tanggal</dt><dd className="font-medium">{item.tanggal_pembelian}</dd></div><div><dt className="text-xs text-slate-500">Pemasok</dt><dd className="font-medium">{item.pemasok.nama}</dd></div><div><dt className="text-xs text-slate-500">Nomor faktur</dt><dd className="font-medium">{item.nomor_faktur ?? "â€”"}</dd></div><div><dt className="text-xs text-slate-500">Dicatat oleh</dt><dd className="font-medium">{item.dicatat_oleh.nama} ({item.dicatat_oleh.peran})</dd></div></dl>
        <div className="mt-5 overflow-x-auto border border-slate-200"><table className="w-full min-w-[600px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-3 py-2">Barang</th><th className="px-3 py-2 text-right">Jumlah</th><th className="px-3 py-2 text-right">Harga beli</th><th className="px-3 py-2 text-right">Subtotal</th></tr></thead><tbody className="divide-y">{item.items.map((detail) => <tr key={detail.id_detail}><td className="px-3 py-3"><p className="font-medium">{detail.barang.nama_barang}</p><p className="font-mono text-xs text-slate-500">{detail.barang.kode_barang}</p></td><td className="px-3 py-3 text-right">{detail.jumlah}</td><td className="px-3 py-3 text-right font-mono">{rupiah.format(detail.harga_beli_per_unit)}</td><td className="px-3 py-3 text-right font-mono font-semibold">{rupiah.format(detail.subtotal)}</td></tr>)}</tbody><tfoot className="border-t bg-slate-50"><tr><th colSpan={3} className="px-3 py-3 text-right">Total server</th><td className="px-3 py-3 text-right font-mono font-bold">{rupiah.format(item.total_pembelian)}</td></tr></tfoot></table></div>
        <div className="mt-4 text-sm"><p>Buku Kas: Pengeluaran {rupiah.format(item.baris_buku_kas.kredit)} Â· saldo setelah {rupiah.format(item.baris_buku_kas.saldo_setelah)}</p>{item.pembalikan && <div className="mt-3 border-l-4 border-slate-400 bg-slate-50 px-4 py-3"><p className="font-semibold">Dibalik: {item.pembalikan.no_referensi}</p><p>{item.pembalikan.alasan}</p><p className="text-xs text-slate-500">oleh {item.pembalikan.dibalik_oleh.nama}, {item.pembalikan.dibalik_pada}</p></div>}</div>
        <div className="mt-6 flex justify-end gap-2">{onReverse && item.status === "Tercatat" && <button type="button" onClick={(event) => onReverse(item, event.currentTarget)} className="border border-red-300 px-4 py-2 text-xs font-semibold text-red-700">Balikkan transaksi</button>}<button type="button" onClick={() => dialog.current?.close()} className="bg-slate-950 px-4 py-2 text-xs font-semibold text-white">Tutup</button></div>
      </div>
    </dialog>
  );
}
