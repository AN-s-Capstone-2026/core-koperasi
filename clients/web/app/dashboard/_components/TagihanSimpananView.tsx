"use client";

import { useEffect, useState } from "react";
import {
  fetchSimpananSukarelaMock,
  fetchTagihanAnggotaMock,
  formatRupiah,
  formatTanggalIndo,
} from "@/lib/tagihan-simpanan";
import type {
  DataSimpananSukarelaAnggota,
  RingkasanTagihanAnggota,
  StatusTagihan,
  TagihanAnggota,
  TransaksiSimpananSukarela,
} from "@/types/tagihan-simpanan";

type ActiveTab = "tagihan" | "simpanan-sukarela";
type FilterStatusTagihan = "Semua" | "Belum Lunas" | "Lunas";
type FilterJenisTransaksi = "Semua" | "Setor" | "Tarik";

function badgeStatusTagihan(status: StatusTagihan) {
  switch (status) {
    case "Lunas":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "Dibayar Sebagian":
      return "bg-blue-50 text-blue-700 border-blue-200";
    case "Jatuh Tempo":
      return "bg-red-50 text-red-700 border-red-200";
    case "Belum Dibayar":
    default:
      return "bg-amber-50 text-amber-800 border-amber-200";
  }
}

function dotStatusTagihan(status: StatusTagihan) {
  switch (status) {
    case "Lunas":
      return "bg-emerald-500";
    case "Dibayar Sebagian":
      return "bg-blue-500";
    case "Jatuh Tempo":
      return "bg-red-500";
    case "Belum Dibayar":
    default:
      return "bg-amber-500";
  }
}

export default function TagihanSimpananView() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("tagihan");
  const [simulasiKosong, setSimulasiKosong] = useState(false);
  const [loading, setLoading] = useState(true);

  // State data dari Mock API
  const [dataTagihan, setDataTagihan] =
    useState<RingkasanTagihanAnggota | null>(null);
  const [dataSimpanan, setDataSimpanan] =
    useState<DataSimpananSukarelaAnggota | null>(null);

  // Filter state
  const [filterTagihan, setFilterTagihan] =
    useState<FilterStatusTagihan>("Semua");
  const [filterTransaksi, setFilterTransaksi] =
    useState<FilterJenisTransaksi>("Semua");

  // Modal detail state
  const [selectedTagihan, setSelectedTagihan] =
    useState<TagihanAnggota | null>(null);
  const [selectedTransaksi, setSelectedTransaksi] =
    useState<TransaksiSimpananSukarela | null>(null);

  useEffect(() => {
    let mounted = true;
    setLoading(true);

    Promise.all([
      fetchTagihanAnggotaMock(simulasiKosong),
      fetchSimpananSukarelaMock(simulasiKosong),
    ]).then(([resTagihan, resSimpanan]) => {
      if (!mounted) return;
      setDataTagihan(resTagihan);
      setDataSimpanan(resSimpanan);
      setLoading(false);
    });

    return () => {
      mounted = false;
    };
  }, [simulasiKosong]);

  const daftarTagihanTersaring =
    dataTagihan?.daftar_tagihan.filter((item) => {
      if (filterTagihan === "Belum Lunas") return item.status !== "Lunas";
      if (filterTagihan === "Lunas") return item.status === "Lunas";
      return true;
    }) ?? [];

  const daftarTransaksiTersaring =
    dataSimpanan?.riwayat.filter((trx) => {
      if (filterTransaksi === "Setor") return trx.jenis === "Setor";
      if (filterTransaksi === "Tarik") return trx.jenis === "Tarik";
      return true;
    }) ?? [];

  return (
    <div className="space-y-6">
      {/* Header & Disclaimer Mock Data + Simulasi Empty State */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-xs">
        <div className="flex items-center gap-2.5 text-xs text-slate-600">
          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700 font-semibold">
            ℹ
          </span>
          <div>
            <span className="font-semibold text-slate-800">
              Data Simulasi (Mock API)
            </span>
            <span className="hidden sm:inline text-slate-400 mx-1.5">•</span>
            <span className="block sm:inline text-slate-500">
              Menampilkan alur Tagihan & Simpanan Sukarela sesuai rancangan fitur anggota.
            </span>
          </div>
        </div>

        {/* Toggle untuk mengetes kondisi "Ada Data" vs "Tidak Ada Data" sesuai Flowchart */}
        <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
          <span className="text-[11px] font-medium text-slate-500">
            Skenario Data:
          </span>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setSimulasiKosong(false)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                !simulasiKosong
                  ? "bg-slate-900 text-white shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Ada Data
            </button>
            <button
              type="button"
              onClick={() => setSimulasiKosong(true)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                simulasiKosong
                  ? "bg-slate-900 text-white shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Kosong (Empty State)
            </button>
          </div>
        </div>
      </div>

      {/* Navigasi 2 Tab Utama: "Tagihan" & "Simpanan Sukarela" */}
      <div className="border-b border-slate-200">
        <nav className="-mb-px flex gap-6" aria-label="Tabs">
          <button
            type="button"
            onClick={() => setActiveTab("tagihan")}
            className={`group inline-flex items-center gap-2 border-b-2 py-3.5 px-1 text-xs sm:text-sm font-semibold transition cursor-pointer ${
              activeTab === "tagihan"
                ? "border-slate-900 text-slate-900"
                : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700"
            }`}
          >
            <span>Tagihan</span>
            {dataTagihan && dataTagihan.jumlah_tagihan_aktif > 0 && (
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  activeTab === "tagihan"
                    ? "bg-amber-100 text-amber-800"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {dataTagihan.jumlah_tagihan_aktif} Belum Lunas
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("simpanan-sukarela")}
            className={`group inline-flex items-center gap-2 border-b-2 py-3.5 px-1 text-xs sm:text-sm font-semibold transition cursor-pointer ${
              activeTab === "simpanan-sukarela"
                ? "border-slate-900 text-slate-900"
                : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700"
            }`}
          >
            <span>Simpanan Sukarela</span>
            {dataSimpanan && (
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                  activeTab === "simpanan-sukarela"
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                Aktif
              </span>
            )}
          </button>
        </nav>
      </div>

      {/* Loading Indicator */}
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center space-y-3 shadow-xs">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-900 border-t-transparent mx-auto" />
          <p className="text-xs text-slate-500">
            Memuat data {activeTab === "tagihan" ? "tagihan" : "simpanan sukarela"}...
          </p>
        </div>
      ) : activeTab === "tagihan" ? (
        /* ==============================================================
         * TAB 1: TAGIHAN
         * ============================================================== */
        !dataTagihan || dataTagihan.daftar_tagihan.length === 0 ? (
          /* EMPTY STATE: TIDAK ADA TAGIHAN */
          <div className="rounded-xl border border-slate-200 bg-white p-10 sm:p-14 text-center shadow-xs max-w-2xl mx-auto my-4">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600">
              <svg
                className="h-6 w-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
            </div>
            <h3 className="text-base font-semibold text-slate-900">
              Tidak ada tagihan
            </h3>
            <p className="mt-1.5 text-xs sm:text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
              Saat ini Anda tidak memiliki tagihan simpanan pokok maupun simpanan wajib yang perlu dibayarkan.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* 1. RINGKASAN TAGIHAN & TOTAL BELUM DIBAYAR */}
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Kartu Utama: Total Belum Dibayar */}
              <div className="lg:col-span-2 rounded-xl border border-amber-200/90 bg-gradient-to-br from-amber-50/90 via-white to-white p-6 shadow-xs flex flex-col justify-between gap-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100/80 border border-amber-300/60 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-600" />
                      Ringkasan Tagihan Aktif
                    </span>
                    <p className="text-xs font-medium text-slate-500 mt-3">
                      Total Tagihan Belum Dibayar
                    </p>
                    <p className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 mt-1">
                      {formatRupiah(dataTagihan.total_belum_dibayar)}
                    </p>
                  </div>

                  <div className="sm:text-right">
                    <p className="text-[11px] font-medium text-slate-500">
                      Jatuh Tempo Terdekat
                    </p>
                    <p className="text-xs font-semibold text-red-600 mt-0.5">
                      {formatTanggalIndo(dataTagihan.jatuh_tempo_terdekat)}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {dataTagihan.jumlah_tagihan_aktif} periode belum lunas
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-amber-200/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
                  <span className="flex items-center gap-1.5">
                    <span className="font-semibold text-amber-800">Cara Pembayaran:</span>
                    <span>Bayar langsung ke pengurus / bendahara koperasi.</span>
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Klik salah satu baris tagihan di bawah untuk melihat rincian.
                  </span>
                </div>
              </div>

              {/* Kartu Pendamping: Ringkasan Terbayar */}
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between space-y-4">
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    Total Tagihan Lunas
                  </p>
                  <p className="text-xl font-bold text-emerald-700 mt-1">
                    {formatRupiah(dataTagihan.total_tagihan_lunas)}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Akumulasi simpanan pokok & wajib yang telah lunas
                  </p>
                </div>

                <div className="rounded-lg bg-slate-50 p-3 border border-slate-200/70 space-y-1">
                  <p className="text-[11px] font-semibold text-slate-700">
                    Total Periode Tercatat
                  </p>
                  <p className="text-xs text-slate-500">
                    {dataTagihan.daftar_tagihan.length} Tagihan (
                    {
                      dataTagihan.daftar_tagihan.filter(
                        (t) => t.status === "Lunas",
                      ).length
                    }{" "}
                    Lunas, {dataTagihan.jumlah_tagihan_aktif} Belum Lunas)
                  </p>
                </div>
              </div>
            </section>

            {/* 2. LIST TAGIHAN PER PERIODE */}
            <section className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
              <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm sm:text-base font-semibold text-slate-900">
                    Daftar Tagihan per Periode
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Pilih salah satu tagihan untuk melihat rincian pembayaran dan instruksi pelunasan.
                  </p>
                </div>

                {/* Filter Status Tagihan */}
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 self-start sm:self-auto">
                  {(["Semua", "Belum Lunas", "Lunas"] as FilterStatusTagihan[]).map(
                    (opsi) => (
                      <button
                        key={opsi}
                        type="button"
                        onClick={() => setFilterTagihan(opsi)}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                          filterTagihan === opsi
                            ? "bg-white text-slate-900 shadow-2xs border border-slate-200/80"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {opsi}
                      </button>
                    ),
                  )}
                </div>
              </div>

              {daftarTagihanTersaring.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-500">
                  Tidak ada tagihan dengan status &ldquo;{filterTagihan}&rdquo;.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-3.5 px-5">Jenis Simpanan</th>
                        <th className="py-3.5 px-4">Periode</th>
                        <th className="py-3.5 px-4">Jumlah</th>
                        <th className="py-3.5 px-4">Jatuh Tempo</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                      {daftarTagihanTersaring.map((item) => (
                        <tr
                          key={item.id_tagihan}
                          onClick={() => setSelectedTagihan(item)}
                          className="group hover:bg-slate-50/90 transition cursor-pointer"
                        >
                          <td className="py-4 px-5">
                            <p className="font-semibold text-slate-900 group-hover:text-slate-950">
                              {item.jenis_simpanan}
                            </p>
                            <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                              {item.no_tagihan}
                            </p>
                          </td>
                          <td className="py-4 px-4 font-medium text-slate-700">
                            {item.periode}
                          </td>
                          <td className="py-4 px-4">
                            <p className="font-semibold text-slate-900">
                              {formatRupiah(item.jumlah)}
                            </p>
                            {item.terbayar > 0 && item.sisa > 0 && (
                              <p className="text-[11px] text-blue-600 mt-0.5">
                                Sisa: {formatRupiah(item.sisa)}
                              </p>
                            )}
                          </td>
                          <td className="py-4 px-4 text-xs text-slate-600">
                            {formatTanggalIndo(item.jatuh_tempo)}
                          </td>
                          <td className="py-4 px-4">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${badgeStatusTagihan(
                                item.status,
                              )}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${dotStatusTagihan(
                                  item.status,
                                )}`}
                              />
                              {item.status}
                            </span>
                          </td>
                          <td className="py-4 px-5 text-right">
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 group-hover:text-slate-900">
                              Detail
                              <span className="transition-transform group-hover:translate-x-0.5">
                                →
                              </span>
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )
      ) : (
        /* ==============================================================
         * TAB 2: SIMPANAN SUKARELA
         * ============================================================== */
        !dataSimpanan ? (
          /* EMPTY STATE: TIDAK ADA SIMPANAN SUKARELA */
          <div className="rounded-xl border border-slate-200 bg-white p-10 sm:p-14 text-center shadow-xs max-w-2xl mx-auto my-4">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 border border-slate-200 text-slate-600">
              <svg
                className="h-6 w-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.8}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
            </div>
            <h3 className="text-base font-semibold text-slate-900">
              Tidak ada simpanan sukarela
            </h3>
            <p className="mt-1.5 text-xs sm:text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
              Anda belum memiliki saldo atau riwayat transaksi simpanan sukarela. Silakan hubungi pengurus / bendahara koperasi untuk mulai menyetorkan simpanan sukarela.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* 1. KARTU SALDO SIMPANAN SUKARELA */}
            <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-950 p-6 sm:p-8 text-white shadow-md border border-slate-700/60">
              <div className="absolute -right-12 -top-12 h-56 w-56 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
              <div className="absolute -left-12 -bottom-12 h-56 w-56 rounded-full bg-blue-500/10 blur-3xl pointer-events-none" />

              <div className="relative z-10 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-700/60">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/30 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      Kartu Saldo Simpanan Sukarela
                    </span>
                    <p className="text-xs text-slate-400 mt-3">
                      Saldo Aktif Saat Ini
                    </p>
                    <p className="text-2xl sm:text-4xl font-bold tracking-tight text-white mt-1">
                      {formatRupiah(dataSimpanan.saldo_aktif)}
                    </p>
                  </div>

                  <div className="sm:text-right">
                    <p className="text-[11px] uppercase tracking-wider text-slate-400">
                      No. Rekening Simpanan
                    </p>
                    <p className="text-sm font-mono font-semibold text-slate-100 mt-0.5">
                      {dataSimpanan.no_rekening_simpanan}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-2">
                      Diperbarui: {formatTanggalIndo(dataSimpanan.terakhir_diperbarui)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div className="rounded-xl bg-white/5 border border-white/10 p-3.5">
                    <p className="text-[11px] text-slate-400">
                      Total Akumulasi Setoran
                    </p>
                    <p className="text-sm sm:text-base font-semibold text-emerald-400 mt-0.5">
                      + {formatRupiah(dataSimpanan.total_setoran)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/5 border border-white/10 p-3.5">
                    <p className="text-[11px] text-slate-400">
                      Total Akumulasi Penarikan
                    </p>
                    <p className="text-sm sm:text-base font-semibold text-rose-300 mt-0.5">
                      - {formatRupiah(dataSimpanan.total_penarikan)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/5 border border-white/10 p-3.5 flex flex-col justify-center">
                    <p className="text-[11px] text-slate-300 font-medium">
                      Setor & Tarik Simpanan
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Dilayani langsung melalui Bendahara Koperasi
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* 2. RIWAYAT TRANSAKSI SIMPANAN SUKARELA */}
            <section className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
              <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm sm:text-base font-semibold text-slate-900">
                    Riwayat Transaksi Simpanan Sukarela
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Klik pada salah satu baris transaksi untuk melihat bukti dan rincian mutasi.
                  </p>
                </div>

                {/* Filter Jenis Transaksi */}
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 self-start sm:self-auto">
                  {(["Semua", "Setor", "Tarik"] as FilterJenisTransaksi[]).map(
                    (opsi) => (
                      <button
                        key={opsi}
                        type="button"
                        onClick={() => setFilterTransaksi(opsi)}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                          filterTransaksi === opsi
                            ? "bg-white text-slate-900 shadow-2xs border border-slate-200/80"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {opsi}
                      </button>
                    ),
                  )}
                </div>
              </div>

              {daftarTransaksiTersaring.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-500">
                  Tidak ada riwayat transaksi untuk filter &ldquo;{filterTransaksi}&rdquo;.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-3.5 px-5">Tanggal</th>
                        <th className="py-3.5 px-4">Setor / Tarik</th>
                        <th className="py-3.5 px-4">Jumlah</th>
                        <th className="py-3.5 px-4">Saldo</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                      {daftarTransaksiTersaring.map((trx) => {
                        const isSetor = trx.jenis === "Setor";
                        return (
                          <tr
                            key={trx.id_transaksi}
                            onClick={() => setSelectedTransaksi(trx)}
                            className="group hover:bg-slate-50/90 transition cursor-pointer"
                          >
                            <td className="py-4 px-5">
                              <p className="font-semibold text-slate-900">
                                {formatTanggalIndo(trx.tanggal)}
                              </p>
                              <p className="text-[11px] text-slate-400 mt-0.5">
                                {trx.waktu} • {trx.no_referensi}
                              </p>
                            </td>
                            <td className="py-4 px-4">
                              <span
                                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-0.5 text-xs font-semibold ${
                                  isSetor
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                    : "bg-rose-50 text-rose-700 border border-rose-200"
                                }`}
                              >
                                <span>{isSetor ? "↑" : "↓"}</span>
                                <span>{trx.jenis}</span>
                              </span>
                            </td>
                            <td
                              className={`py-4 px-4 font-semibold ${
                                isSetor ? "text-emerald-700" : "text-rose-700"
                              }`}
                            >
                              {isSetor ? "+" : "-"} {formatRupiah(trx.jumlah)}
                            </td>
                            <td className="py-4 px-4 font-semibold text-slate-900">
                              {formatRupiah(trx.saldo)}
                            </td>
                            <td className="py-4 px-4">
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                {trx.status}
                              </span>
                            </td>
                            <td className="py-4 px-5 text-right">
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 group-hover:text-slate-900">
                                Detail
                                <span className="transition-transform group-hover:translate-x-0.5">
                                  →
                                </span>
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )
      )}

      {/* ==============================================================
       * MODAL DETAIL TAGIHAN (Saat salah satu baris tagihan diklik)
       * ============================================================== */}
      {selectedTagihan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto"
          onClick={() => setSelectedTagihan(null)}
        >
          <div
            className="relative w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 sm:p-7 shadow-xl space-y-5 my-8"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Modal */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                  Detail Tagihan • {selectedTagihan.no_tagihan}
                </p>
                <h3 className="text-lg font-semibold text-slate-900 mt-0.5">
                  {selectedTagihan.jenis_simpanan} — {selectedTagihan.periode}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTagihan(null)}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:bg-slate-50 hover:text-slate-700 transition cursor-pointer"
                aria-label="Tutup modal"
              >
                ✕
              </button>
            </div>

            {/* Status & Jatuh Tempo */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 rounded-xl p-3.5 border border-slate-200/80">
              <div>
                <p className="text-[11px] text-slate-500">Status Tagihan</p>
                <div className="mt-1">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badgeStatusTagihan(
                      selectedTagihan.status,
                    )}`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${dotStatusTagihan(
                        selectedTagihan.status,
                      )}`}
                    />
                    {selectedTagihan.status}
                  </span>
                </div>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-slate-500">Batas Jatuh Tempo</p>
                <p className="text-xs font-semibold text-slate-900 mt-1">
                  {formatTanggalIndo(selectedTagihan.jatuh_tempo)}
                </p>
              </div>
            </div>

            {/* Rincian Nominal, Terbayar, Sisa (Sesuai Flowchart) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-slate-200 p-3.5 bg-white">
                <p className="text-[11px] font-medium text-slate-500">
                  Nominal Tagihan
                </p>
                <p className="text-sm sm:text-base font-bold text-slate-900 mt-1">
                  {formatRupiah(selectedTagihan.jumlah)}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-200 p-3.5 bg-emerald-50/50">
                <p className="text-[11px] font-medium text-emerald-700">
                  Sudah Terbayar
                </p>
                <p className="text-sm sm:text-base font-bold text-emerald-800 mt-1">
                  {formatRupiah(selectedTagihan.terbayar)}
                </p>
              </div>
              <div
                className={`rounded-xl border p-3.5 ${
                  selectedTagihan.sisa > 0
                    ? "border-amber-200 bg-amber-50/60"
                    : "border-slate-200 bg-slate-50"
                }`}
              >
                <p
                  className={`text-[11px] font-medium ${
                    selectedTagihan.sisa > 0
                      ? "text-amber-800"
                      : "text-slate-500"
                  }`}
                >
                  Sisa Tagihan
                </p>
                <p
                  className={`text-sm sm:text-base font-bold mt-1 ${
                    selectedTagihan.sisa > 0
                      ? "text-amber-900"
                      : "text-slate-700"
                  }`}
                >
                  {formatRupiah(selectedTagihan.sisa)}
                </p>
              </div>
            </div>

            {/* Keterangan */}
            {selectedTagihan.keterangan && (
              <div className="text-xs text-slate-600 leading-relaxed bg-slate-50/70 p-3.5 rounded-lg border border-slate-200/60">
                <span className="font-semibold text-slate-800 block mb-0.5">
                  Catatan Tagihan:
                </span>
                {selectedTagihan.keterangan}
              </div>
            )}

            {/* Riwayat Pembayaran pada Tagihan Ini (Jika Ada) */}
            {selectedTagihan.riwayat_pembayaran &&
              selectedTagihan.riwayat_pembayaran.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Riwayat Pembayaran Tercatat
                  </h4>
                  <div className="space-y-2">
                    {selectedTagihan.riwayat_pembayaran.map((pay) => (
                      <div
                        key={pay.id_pembayaran}
                        className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 text-xs flex items-center justify-between gap-2"
                      >
                        <div>
                          <p className="font-semibold text-slate-800">
                            {formatRupiah(pay.nominal)} • {pay.metode}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Diterima oleh: {pay.diterima_oleh}
                          </p>
                        </div>
                        <span className="text-[11px] font-medium text-slate-500 shrink-0">
                          {formatTanggalIndo(pay.tanggal_bayar)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            {/* Info "Bayar langsung ke pengurus" (Sesuai Flowchart) */}
            <div className="rounded-xl border border-amber-300/80 bg-amber-50 p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
                <span>💳</span>
                <span>Informasi Pembayaran: Bayar Langsung ke Pengurus</span>
              </div>
              <p className="text-xs text-amber-800 leading-relaxed">
                {selectedTagihan.info_pembayaran}
              </p>
              <p className="text-[11px] text-amber-700 pt-1">
                Petugas Penerima: <strong>Bendahara Koperasi (Ir. Budi Wicaksono)</strong> • Jam Layanan: Senin–Jumat (08.00 – 16.00 WIB).
              </p>
            </div>

            {/* Footer Modal */}
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedTagihan(null)}
                className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-medium text-white hover:bg-slate-800 transition cursor-pointer"
              >
                Tutup Detail
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==============================================================
       * MODAL DETAIL TRANSAKSI SIMPANAN SUKARELA (Saat transaksi diklik)
       * ============================================================== */}
      {selectedTransaksi && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto"
          onClick={() => setSelectedTransaksi(null)}
        >
          <div
            className="relative w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 sm:p-7 shadow-xl space-y-5 my-8"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Modal */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                  Detail Transaksi • {selectedTransaksi.no_referensi}
                </p>
                <h3 className="text-lg font-semibold text-slate-900 mt-0.5">
                  {selectedTransaksi.jenis === "Setor"
                    ? "Setoran Simpanan Sukarela"
                    : "Penarikan Simpanan Sukarela"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTransaksi(null)}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:bg-slate-50 hover:text-slate-700 transition cursor-pointer"
                aria-label="Tutup modal"
              >
                ✕
              </button>
            </div>

            {/* Nominal Utama & Status */}
            <div
              className={`rounded-xl border p-4 flex items-center justify-between ${
                selectedTransaksi.jenis === "Setor"
                  ? "border-emerald-200 bg-emerald-50/60"
                  : "border-rose-200 bg-rose-50/60"
              }`}
            >
              <div>
                <p className="text-xs font-medium text-slate-600">
                  Nominal {selectedTransaksi.jenis}
                </p>
                <p
                  className={`text-2xl font-bold mt-0.5 ${
                    selectedTransaksi.jenis === "Setor"
                      ? "text-emerald-800"
                      : "text-rose-800"
                  }`}
                >
                  {selectedTransaksi.jenis === "Setor" ? "+" : "-"}{" "}
                  {formatRupiah(selectedTransaksi.jumlah)}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-800 shadow-2xs">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                {selectedTransaksi.status}
              </span>
            </div>

            {/* Mutasi Saldo (Sebelum -> Sesudah) */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <p className="text-[11px] font-medium text-slate-500">
                  Saldo Sebelum Transaksi
                </p>
                <p className="text-sm font-semibold text-slate-800 mt-1">
                  {formatRupiah(selectedTransaksi.saldo_sebelum)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <p className="text-[11px] font-medium text-slate-500">
                  Saldo Akhir Setelah Transaksi
                </p>
                <p className="text-sm font-bold text-slate-900 mt-1">
                  {formatRupiah(selectedTransaksi.saldo)}
                </p>
              </div>
            </div>

            {/* Rincian Metadata Transaksi */}
            <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 text-xs">
              <div className="flex justify-between py-2.5 px-4">
                <span className="text-slate-500">ID Transaksi</span>
                <span className="font-mono font-medium text-slate-800">
                  {selectedTransaksi.id_transaksi}
                </span>
              </div>
              <div className="flex justify-between py-2.5 px-4">
                <span className="text-slate-500">Tanggal & Waktu</span>
                <span className="font-medium text-slate-800">
                  {formatTanggalIndo(selectedTransaksi.tanggal)},{" "}
                  {selectedTransaksi.waktu}
                </span>
              </div>
              <div className="flex justify-between py-2.5 px-4">
                <span className="text-slate-500">Metode Transaksi</span>
                <span className="font-medium text-slate-800">
                  {selectedTransaksi.metode}
                </span>
              </div>
              <div className="flex justify-between py-2.5 px-4">
                <span className="text-slate-500">Dicatat / Diverifikasi Oleh</span>
                <span className="font-medium text-slate-800">
                  {selectedTransaksi.dicatat_oleh}
                </span>
              </div>
              <div className="py-2.5 px-4 space-y-1">
                <span className="text-slate-500 block">Keterangan</span>
                <p className="font-medium text-slate-800">
                  {selectedTransaksi.keterangan}
                </p>
              </div>
            </div>

            {/* Footer Modal */}
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedTransaksi(null)}
                className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-medium text-white hover:bg-slate-800 transition cursor-pointer"
              >
                Tutup Detail
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

