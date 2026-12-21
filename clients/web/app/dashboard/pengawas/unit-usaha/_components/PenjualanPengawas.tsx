"use client";

import { useEffect, useRef } from "react";

import { bangunHtmlNotaPenjualan, cetakNotaHtml, namaFileNota, unduhNotaHtml } from "@/lib/nota-transaksi";
import type { Penjualan } from "@/types/retail";

const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export function PenjualanPengawasTable({
  items,
  onDetail,
}: {
  items: Penjualan[];
  onDetail: (item: Penjualan) => void;
}) {
  return (
    <div className="overflow-x-auto border border-slate-200 bg-white">
      <table className="w-full min-w-[860px] text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
          <tr>
            <th className="px-4 py-3">Referensi</th>
            <th className="px-4 py-3">Pelanggan</th>
            <th className="px-4 py-3 text-right">Pendapatan</th>
            <th className="px-4 py-3 text-right">HPP</th>
            <th className="px-4 py-3 text-right">Laba</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3"><span className="sr-only">Aksi</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {items.map((sale) => (
            <tr key={sale.id_penjualan} className="hover:bg-emerald-50/40">
              <td className="px-4 py-4">
                <p className="font-mono text-xs font-semibold">{sale.no_referensi}</p>
                <p className="text-xs text-slate-500">{sale.tanggal_penjualan} · {sale.metode}</p>
              </td>
              <td className="px-4 py-4">
                {sale.pelanggan.jenis === "Anggota" ? (
                  <>
                    <span className="font-medium">{sale.pelanggan.nama}</span>
                    <small className="block font-mono text-slate-500">{sale.pelanggan.no_anggota}</small>
                  </>
                ) : (
                  <span className="text-slate-500">Umum</span>
                )}
              </td>
              <td className="px-4 py-4 text-right font-mono">{rupiah.format(sale.total_penjualan)}</td>
              <td className="px-4 py-4 text-right font-mono">{rupiah.format(sale.total_hpp)}</td>
              <td className="px-4 py-4 text-right font-mono font-semibold text-emerald-700">{rupiah.format(sale.laba)}</td>
              <td className="px-4 py-4">{sale.status}</td>
              <td className="px-4 py-4 text-right">
                <button type="button" onClick={() => onDetail(sale)} className="text-xs font-semibold text-emerald-800 underline">
                  Detail
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Dialog rincian penjualan tanpa tombol pembalikan (Pengawas baca saja). */
export function PenjualanPengawasDialog({
  item,
  onClose,
}: {
  item: Penjualan;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      className="m-auto max-h-[90vh] w-[min(44rem,calc(100%-2rem))] overflow-y-auto border border-slate-300 bg-white p-0 backdrop:bg-slate-950/50"
    >
      <div className="p-5 sm:p-6">
        <p className="font-mono text-xs text-emerald-800">{item.no_referensi}</p>
        <h2 className="mt-1 text-lg font-semibold">Rincian penjualan</h2>
        <p className="mt-1 text-sm text-slate-500">Nilai historis tidak berubah setelah pembelian berikutnya.</p>
        <p className="mt-3 text-sm">
          <span className="text-slate-500">Pelanggan: </span>
          <strong>{item.pelanggan.jenis === "Anggota" ? `${item.pelanggan.nama} · ${item.pelanggan.no_anggota}` : "Pelanggan umum"}</strong>
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {[["Pendapatan", item.total_penjualan], ["HPP", item.total_hpp], ["Laba", item.laba]].map(([label, amount]) => (
            <div key={String(label)} className="border border-slate-200 p-3">
              <p className="text-xs text-slate-500">{String(label)}</p>
              <p className="font-mono font-semibold">{rupiah.format(Number(amount))}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 overflow-x-auto border border-slate-200">
          <table className="w-full min-w-[600px] text-left text-sm">
            <tbody>
              {(item.items ?? []).map((detail) => (
                <tr key={detail.id_detail} className="border-b border-slate-100">
                  <td className="px-3 py-3">{detail.barang.nama_barang} × {detail.jumlah}</td>
                  <td className="px-3 py-3 text-right font-mono">Pendapatan {rupiah.format(detail.subtotal)}</td>
                  <td className="px-3 py-3 text-right font-mono">HPP {rupiah.format(detail.total_hpp)}</td>
                  <td className="px-3 py-3 text-right font-mono">Laba {rupiah.format(detail.laba)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {item.pembalikan && (
          <p className="mt-4 border-l-4 border-slate-400 bg-slate-50 px-4 py-3 text-sm">
            Dibalik: {item.pembalikan.alasan}
          </p>
        )}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={() => unduhNotaHtml(bangunHtmlNotaPenjualan(item), namaFileNota("nota-penjualan", item.no_referensi))}
            className="border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            Simpan Nota
          </button>
          <button
            type="button"
            onClick={() => cetakNotaHtml(bangunHtmlNotaPenjualan(item))}
            className="border border-slate-900 px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100"
          >
            Cetak Nota
          </button>
          <button type="button" onClick={() => dialog.current?.close()} className="bg-slate-950 px-4 py-2 text-xs font-semibold text-white">
            Tutup
          </button>
        </div>
      </div>
    </dialog>
  );
}
