"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { DUMMY_KEANGGOTAAN_KOPERASI } from "@/lib/dummy-koperasi";
import {
  fetchDataDashboardAnggota,
  formatRupiah,
} from "@/lib/tagihan-simpanan";
import type { DataDashboardAnggota } from "@/lib/tagihan-simpanan";
import type { MeResponseData } from "@/types/auth";

interface OverviewAnggotaViewProps {
  user: MeResponseData | null;
}

export default function OverviewAnggotaView({
  user,
}: OverviewAnggotaViewProps) {
  const [dataDashboard, setDataDashboard] =
    useState<DataDashboardAnggota | null>(null);
  const [loadingDashboard, setLoadingDashboard] = useState(true);

  useEffect(() => {
    let batal = false;

    void (async () => {
      const token = localStorage.getItem("access_token");
      const idKoperasi = user?.id_koperasi;
      const idAnggota = user?.id_anggota;

      const hasil =
        token && idKoperasi != null && idAnggota != null
          ? await fetchDataDashboardAnggota(token, idKoperasi, idAnggota)
          : null;

      if (!batal) {
        setDataDashboard(hasil?.success ? hasil.data : null);
        setLoadingDashboard(false);
      }
    })();

    return () => {
      batal = true;
    };
  }, [user?.id_koperasi, user?.id_anggota]);

  const ringkasanTagihan = dataDashboard?.ringkasan;
  const simpananSukarela = dataDashboard?.simpanan_sukarela;
  let nilaiTagihan = "Tidak tersedia";
  let detailTagihan = "Data tagihan gagal dimuat";
  let nilaiSimpanan = "Tidak tersedia";
  let detailSimpanan = "Data simpanan gagal dimuat";

  if (loadingDashboard) {
    nilaiTagihan = "Memuat...";
    detailTagihan = "Mengambil data tagihan";
    nilaiSimpanan = "Memuat...";
    detailSimpanan = "Mengambil data simpanan";
  } else {
    if (ringkasanTagihan) {
      nilaiTagihan = formatRupiah(ringkasanTagihan.total_belum_dibayar);
      detailTagihan = `${ringkasanTagihan.jumlah_tagihan_aktif} periode belum lunas`;
    }
    if (simpananSukarela) {
      nilaiSimpanan = formatRupiah(simpananSukarela.saldo_aktif);
      detailSimpanan = `Rekening: ${simpananSukarela.no_anggota}`;
    }
  }

  return (
    <div className="space-y-6">
      {/* Welcome Banner Anggota */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-700">
            <span>
              ✓ Anggota Aktif •{" "}
              {DUMMY_KEANGGOTAAN_KOPERASI.keanggotaan.no_anggota}
            </span>
          </div>
          <h2 className="text-lg font-semibold text-slate-900">
            Selamat Datang di Dashboard Anggota Koperasi
          </h2>
          <p className="text-xs text-slate-500 max-w-2xl leading-relaxed">
            Pantau informasi keanggotaan Anda di{" "}
            <span className="font-medium text-slate-700">
              {DUMMY_KEANGGOTAAN_KOPERASI.koperasi.nama_koperasi}
            </span>
            , rincian tagihan simpanan wajib/pokok, serta saldo simpanan
            sukarela Anda.
          </p>
        </div>
        <div className="shrink-0 flex items-center gap-2">
          <Link
            href="/dashboard/anggota/tagihan-simpanan"
            className="inline-flex items-center rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800 transition"
          >
            Cek Tagihan & Simpanan
          </Link>
        </div>
      </section>

      {/* Summary Cards Anggota (4 Kolom) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
          <p className="text-xs font-medium text-slate-500">
            Status Keanggotaan
          </p>
          <p className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            {DUMMY_KEANGGOTAAN_KOPERASI.keanggotaan.status_keanggotaan}
          </p>
          <p className="text-[11px] text-slate-400">
            {DUMMY_KEANGGOTAAN_KOPERASI.keanggotaan.jenis_anggota}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
          <p className="text-xs font-medium text-slate-500">
            Tagihan Belum Dibayar
          </p>
          <p className="text-base font-semibold text-amber-800">
            {nilaiTagihan}
          </p>
          <p className="text-[11px] text-slate-400">{detailTagihan}</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
          <p className="text-xs font-medium text-slate-500">
            Saldo Simpanan Sukarela
          </p>
          <p className="text-base font-semibold text-emerald-700">
            {nilaiSimpanan}
          </p>
          <p className="text-[11px] text-slate-400">{detailSimpanan}</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
          <p className="text-xs font-medium text-slate-500">Profil Individu</p>
          <p className="text-base font-semibold text-slate-900">
            {user?.individu ? "Lengkap" : "Belum Lengkap"}
          </p>
          <p className="text-[11px] text-slate-400">
            {user?.individu
              ? "Data kependudukan terdaftar"
              : "NIK & alamat belum diisi"}
          </p>
        </div>
      </section>

      {/* Main Grid Pintasan Modul Anggota */}
      <section className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between">
          <div className="border-b border-slate-100 pb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Menu Layanan Anggota
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Pintasan menuju seluruh halaman pada dashboard anggota
              </p>
            </div>
            <span className="rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-mono text-slate-600">
              Area Anggota
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5 my-auto">
            <Link
              href="/dashboard/anggota/data-individu"
              className="group rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-white hover:border-slate-300 p-4 transition shadow-2xs flex flex-col justify-between gap-3"
            >
              <div>
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white text-xs font-semibold">
                  ID
                </span>
                <h4 className="text-xs font-semibold text-slate-900 mt-3 group-hover:underline">
                  Data Individu
                </h4>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                  Kelola identitas NIK, nomor telepon, dan domisili Anda.
                </p>
              </div>
              <span className="text-[11px] font-medium text-slate-700 group-hover:translate-x-0.5 transition-transform">
                Buka Halaman →
              </span>
            </Link>

            <Link
              href="/dashboard/anggota/keanggotaan"
              className="group rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-white hover:border-slate-300 p-4 transition shadow-2xs flex flex-col justify-between gap-3"
            >
              <div>
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white text-xs font-semibold">
                  KP
                </span>
                <h4 className="text-xs font-semibold text-slate-900 mt-3 group-hover:underline">
                  Keanggotaan Koperasi
                </h4>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                  Lihat KTA Digital, struktur pengurus, dan profil koperasi.
                </p>
              </div>
              <span className="text-[11px] font-medium text-slate-700 group-hover:translate-x-0.5 transition-transform">
                Buka Halaman →
              </span>
            </Link>

            <Link
              href="/dashboard/anggota/tagihan-simpanan"
              className="group rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-white hover:border-slate-300 p-4 transition shadow-2xs flex flex-col justify-between gap-3"
            >
              <div>
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white text-xs font-semibold">
                  Rp
                </span>
                <h4 className="text-xs font-semibold text-slate-900 mt-3 group-hover:underline">
                  Tagihan & Simpanan
                </h4>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                  Cek tagihan simpanan wajib/pokok dan saldo simpanan sukarela.
                </p>
              </div>
              <span className="text-[11px] font-medium text-slate-700 group-hover:translate-x-0.5 transition-transform">
                Buka Halaman →
              </span>
            </Link>
          </div>
        </div>

        {/* Panel Samping: Informasi Koperasi Aktif */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Afiliasi Koperasi
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Informasi penempatan anggota
              </p>
            </div>

            <div className="space-y-2 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                <p className="text-[11px] text-slate-500">Nama Koperasi</p>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {DUMMY_KEANGGOTAAN_KOPERASI.koperasi.nama_koperasi}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                <p className="text-[11px] text-slate-500">Unit Kerja</p>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {DUMMY_KEANGGOTAAN_KOPERASI.keanggotaan.unit_kerja}
                </p>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>Mode Simulasi:</span>
            <Link
              href="/dashboard"
              className="font-medium text-slate-700 hover:text-slate-900 underline"
            >
              Lihat Dashboard Umum
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
