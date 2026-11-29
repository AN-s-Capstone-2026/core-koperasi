"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { DashboardSpinner } from "../../_components/DashboardShell";
import { useDashboardSession } from "../../_hooks/useDashboardSession";
import PengawasShell from "../_components/PengawasShell";
import { aksesUnitUsaha, labelJenisUnit, LABEL_JENIS_UNIT } from "@/lib/unit-usaha";
import { useDirektoriUnit } from "./_hooks/useDataUnitPengawas";
import type { JenisUnitUsahaKode, StatusUnitUsaha } from "@/types/unit-usaha";

const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export default function PengawasUnitUsahaPage() {
  const session = useDashboardSession({ requiredRole: "Pengawas" });
  const idKoperasi = session.user?.id_koperasi ?? null;
  const access = aksesUnitUsaha({
    mode: "pengawas",
    permissions: session.user?.permissions ?? [],
  });
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [jenis, setJenis] = useState<JenisUnitUsahaKode | "">("");
  const [status, setStatus] = useState<StatusUnitUsaha | "">("");
  const [page, setPage] = useState(1);
  const unit = useDirektoriUnit(idKoperasi, { q: query, jenis, status, page, limit: 20 });

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  if (session.loadingUser) return <DashboardSpinner />;

  const totalPages = unit.meta
    ? Math.max(1, Math.ceil(unit.meta.total / unit.meta.limit))
    : 1;

  return (
    <PengawasShell
      session={session}
      activeId="unit-usaha"
      title="Pengawasan Unit Usaha"
      subtitle={session.user?.nama ? `Pengawas · ${session.user.nama}` : "Pengawas"}
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-300 pb-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">Mode Pengawas</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">Semua unit usaha, tanpa akses ubah.</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            Pengawas dapat membaca profil unit, master barang, pembelian, penjualan, mutasi stok,
            dan Buku Kas. Tidak ada tombol tambah, ubah status, pembalikan, atau unggah berkas.
          </p>
        </div>
        <span className="rounded-full border border-amber-500 bg-amber-400 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-950">
          Baca saja
        </span>
      </div>

      <section className="grid gap-3 border border-slate-200 bg-white p-4 sm:grid-cols-[minmax(0,1fr)_12rem_10rem]">
        <label className="text-xs font-medium text-slate-700">
          Cari unit
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Nama atau deskripsi"
            className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-700 focus:ring-1 focus:ring-emerald-700"
          />
        </label>
        <label className="text-xs font-medium text-slate-700">
          Jenis
          <select
            value={jenis}
            onChange={(event) => { setJenis(event.target.value as JenisUnitUsahaKode | ""); setPage(1); }}
            className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">Semua jenis</option>
            {(Object.keys(LABEL_JENIS_UNIT) as JenisUnitUsahaKode[]).map((kode) => (
              <option key={kode} value={kode}>{labelJenisUnit(kode)}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-700">
          Status
          <select
            value={status}
            onChange={(event) => { setStatus(event.target.value as StatusUnitUsaha | ""); setPage(1); }}
            className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">Semua</option>
            <option>Aktif</option>
            <option>Nonaktif</option>
          </select>
        </label>
      </section>

      {unit.loading ? (
        <div aria-busy="true" className="border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Memuat unit usaha...
        </div>
      ) : unit.error ? (
        <div role="alert" className="border border-red-200 bg-red-50 p-5 text-sm text-red-800">
          <p className="font-semibold">Data unit tidak dapat dimuat.</p>
          <p className="mt-1">{unit.error}</p>
          <button onClick={unit.reload} className="mt-3 underline">Coba lagi</button>
        </div>
      ) : !access.canView ? (
        <div role="alert" className="border border-amber-200 bg-amber-50 p-6">
          <h3 className="font-semibold text-amber-950">Akses Pengawas diperlukan</h3>
          <p className="mt-2 text-sm text-amber-900">Masuk dengan peran Pengawas untuk membaca unit usaha.</p>
        </div>
      ) : unit.units.length === 0 ? (
        <div className="border border-dashed border-slate-300 bg-white p-10 text-center">
          <h3 className="font-semibold text-slate-900">
            {query || jenis || status ? "Tidak ada hasil yang cocok" : "Belum ada unit usaha"}
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            {query || jenis || status
              ? "Ubah pencarian atau filter untuk melihat unit lain."
              : "Pengurus belum menambahkan unit operasional pada koperasi ini."}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto border border-slate-200 bg-white">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Unit</th>
                <th className="px-4 py-3">Jenis</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Pengelola</th>
                <th className="px-4 py-3 text-right">Saldo</th>
                <th className="px-4 py-3 text-right">Transaksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {unit.units.map((item) => (
                <tr key={item.id_unit_usaha} className="hover:bg-emerald-50/40">
                  <td className="px-4 py-4">
                    <Link
                      href={`/dashboard/pengawas/unit-usaha/${item.id_unit_usaha}`}
                      className="font-semibold text-slate-950 hover:text-emerald-800 hover:underline"
                    >
                      {item.nama_unit}
                    </Link>
                    <p className="mt-0.5 text-xs text-slate-500">{item.deskripsi || "Tanpa deskripsi"}</p>
                  </td>
                  <td className="px-4 py-4 text-slate-700">{item.jenis_label}</td>
                  <td className="px-4 py-4">
                    <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${item.status === "Aktif" ? "border-emerald-600 bg-emerald-500 text-white" : "border-slate-300 bg-slate-200 text-slate-800"}`}>
                      {item.status}
                    </span>
                  </td>
                  <td className="px-4 py-4 text-slate-700">
                    {item.pengelola.length > 0 ? `${item.pengelola.length} orang` : "Belum ditugaskan"}
                  </td>
                  <td className="px-4 py-4 text-right font-mono text-xs font-semibold text-slate-900">
                    {rupiah.format(item.saldo_saat_ini)}
                  </td>
                  <td className="px-4 py-4 text-right text-slate-600">
                    {item.jumlah_transaksi} transaksi
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <nav aria-label="Pagination unit usaha" className="flex items-center justify-between text-xs text-slate-600">
          <span>Halaman {page} dari {totalPages}</span>
          <div className="flex gap-2">
            <button disabled={page === 1} onClick={() => setPage((value) => value - 1)} className="border border-slate-300 px-3 py-2 disabled:opacity-40">
              Sebelumnya
            </button>
            <button disabled={page === totalPages} onClick={() => setPage((value) => value + 1)} className="border border-slate-300 px-3 py-2 disabled:opacity-40">
              Berikutnya
            </button>
          </div>
        </nav>
      )}
    </PengawasShell>
  );
}
