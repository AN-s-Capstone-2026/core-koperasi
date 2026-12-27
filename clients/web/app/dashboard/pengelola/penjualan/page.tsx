"use client";

import Link from "next/link";
import { useState } from "react";
import { InlineSpinner } from "@/app/dashboard/pengurus/_components/PengurusStates";
import { usePenjualan } from "@/app/dashboard/pengurus/unit-usaha/[id]/_hooks/usePenjualan";
import {
  bangunHtmlNotaPenjualan,
  cetakNotaHtml,
  namaFileNota,
  unduhNotaHtml,
} from "@/lib/nota-transaksi";
import type { Penjualan } from "@/types/retail";
import PengelolaRoute from "../_components/PengelolaRoute";
import { usePengelolaSession } from "../_hooks/usePengelolaSession";

const rupiah = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });

export default function PenjualanPengelolaPage() {
  const session = usePengelolaSession();
  const context = session.context;
  const unit = context?.unit_usaha;
  const sales = usePenjualan(
    session.can("unit_usaha.penjualan.view") ? (context?.id_koperasi ?? null) : null,
    unit?.id_unit_usaha ?? 0,
    { page: 1, limit: 100 },
  );
  const canCreate = session.can("unit_usaha.penjualan.create");
  const canReverse = session.can("unit_usaha.penjualan.reverse");
  const [detail, setDetail] = useState<Penjualan | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const openDetail = async (item: Penjualan) => {
    const result = await sales.detail(item.id_penjualan);
    if (result.ok && result.data) {
      setDetail(result.data);
    } else {
      setNotice(result.message ?? "Detail penjualan gagal dimuat.");
    }
  };

  const reverse = async (item: Penjualan) => {
    const reason = window.prompt("Alasan pembalikan penjualan:");
    if (!reason?.trim()) return;
    const result = await sales.reverse(item, reason.trim());
    if (result.ok) {
      setDetail(null);
      setNotice("Penjualan berhasil dibalik.");
    } else {
      setNotice(result.message ?? "Pembalikan gagal.");
    }
  };

  return (
    <PengelolaRoute session={session} activeId="penjualan" title="Penjualan" permission="unit_usaha.penjualan.view" module="PENJUALAN">
      <div className="flex flex-wrap justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">Penjualan unit</h2>
          <p className="mt-1 text-sm text-slate-600">Pendapatan dan laba historis dari server.</p>
        </div>
        {canCreate && (
          <Link href="/dashboard/pengelola/penjualan/baru" className="bg-slate-950 px-4 py-2.5 text-xs font-semibold text-white">
            Catat penjualan
          </Link>
        )}
      </div>
      {notice && <p role="status" className="border-l-4 border-emerald-700 bg-emerald-50 p-3 text-sm">{notice}</p>}
      {sales.loading ? (
        <InlineSpinner label="Memuat penjualan..." />
      ) : sales.error ? (
        <p role="alert" className="text-red-700">{sales.error}</p>
      ) : (
        <div className="overflow-x-auto border bg-white">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead className="bg-slate-50 text-xs">
              <tr>
                <th className="px-4 py-3">Referensi</th>
                <th className="px-4 py-3">Pelanggan</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right"><span className="sr-only">Aksi</span></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {sales.items.map((item) => (
                <tr key={item.id_penjualan}>
                  <td className="px-4 py-3 font-mono text-xs">{item.no_referensi}</td>
                  <td className="px-4 py-3">{item.pelanggan.jenis === "Anggota" ? item.pelanggan.nama : "Umum"}</td>
                  <td className="px-4 py-3 text-right font-mono">{rupiah.format(item.total_penjualan)}</td>
                  <td className="px-4 py-3">{item.status}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-3">
                      <button type="button" onClick={() => void openDetail(item)} className="text-xs font-semibold text-emerald-800 underline">
                        Detail / Nota
                      </button>
                      {canReverse && item.status === "Tercatat" && (
                        <button type="button" onClick={() => void reverse(item)} className="text-xs font-semibold text-red-700 underline">
                          Balikkan
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {detail && (
        <dialog open className="fixed inset-0 z-50 m-auto max-h-[90vh] w-[min(44rem,calc(100%-2rem))] overflow-y-auto border bg-white p-6 backdrop:bg-slate-950/50">
          <h2 className="text-lg font-semibold">{detail.no_referensi}</h2>
          <p className="mt-1 text-sm text-slate-500">Tanggal {detail.tanggal_penjualan} · {detail.metode}</p>
          <p className="mt-2 text-sm">
            Pelanggan:{" "}
            <strong>
              {detail.pelanggan.jenis === "Anggota"
                ? `${detail.pelanggan.nama} · ${detail.pelanggan.no_anggota}`
                : "Pelanggan umum"}
            </strong>
          </p>
          <div className="mt-4 overflow-x-auto border border-slate-200">
            <table className="w-full min-w-[500px] text-sm">
              <tbody className="divide-y">
                {(detail.items ?? []).map((line) => (
                  <tr key={line.id_detail}>
                    <td className="px-3 py-2">{line.barang.nama_barang} × {line.jumlah}</td>
                    <td className="px-3 py-2 text-right font-mono">{rupiah.format(line.subtotal)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t bg-slate-50">
                <tr>
                  <th className="px-3 py-2 text-left">Total</th>
                  <td className="px-3 py-2 text-right font-mono font-bold">{rupiah.format(detail.total_penjualan)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => unduhNotaHtml(bangunHtmlNotaPenjualan(detail), namaFileNota("nota-penjualan", detail.no_referensi))}
              className="border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-800"
            >
              Simpan Nota
            </button>
            <button
              type="button"
              onClick={() => cetakNotaHtml(bangunHtmlNotaPenjualan(detail))}
              className="border border-slate-900 px-4 py-2 text-xs font-semibold text-slate-900"
            >
              Cetak Nota
            </button>
            {canReverse && detail.status === "Tercatat" && (
              <button type="button" onClick={() => void reverse(detail)} disabled={sales.acting} className="border border-red-300 px-4 py-2 text-xs text-red-700">
                Balikkan
              </button>
            )}
            <button type="button" onClick={() => setDetail(null)} className="bg-slate-950 px-4 py-2 text-xs text-white">
              Tutup
            </button>
          </div>
        </dialog>
      )}
    </PengelolaRoute>
  );
}
