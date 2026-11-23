"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchMeAnggota, fetchProfilKoperasi } from "@/lib/koperasi";
import {
  fetchDataDashboardAnggota,
  formatRupiah,
  type DataDashboardAnggota,
} from "@/lib/tagihan-simpanan";
import type { MeResponseData } from "@/types/auth";
import type { KoperasiPublicData, MeAnggotaData } from "@/types/koperasi";

interface OverviewAnggotaViewProps {
  user: MeResponseData | null;
}

export default function OverviewAnggotaView({
  user,
}: OverviewAnggotaViewProps) {
  const [koperasi, setKoperasi] = useState<KoperasiPublicData | null>(null);
  const [meAnggota, setMeAnggota] = useState<MeAnggotaData | null>(null);
  const [simpanan, setSimpanan] = useState<DataDashboardAnggota | null>(null);
  const [loading, setLoading] = useState(true);
  const [simpananError, setSimpananError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let batal = false;

    void (async () => {
      const token =
        typeof window !== "undefined"
          ? localStorage.getItem("access_token")
          : null;

      try {
        const [kopRes, anggRes] = await Promise.all([
          fetchProfilKoperasi(),
          token ? fetchMeAnggota(token) : Promise.resolve(null),
        ]);
        if (batal) return;

        setKoperasi(kopRes);
        setMeAnggota(anggRes);

        const idKop = user?.id_koperasi ?? kopRes?.id_koperasi ?? null;
        const idAngg = user?.id_anggota ?? anggRes?.id_anggota ?? null;

        if (token && idKop !== null && idAngg !== null) {
          const hasil = await fetchDataDashboardAnggota(token, idKop, idAngg);
          if (batal) return;
          if (hasil.success) {
            setSimpanan(hasil.data);
            setSimpananError(null);
          } else {
            setSimpanan(null);
            setSimpananError(hasil.error.message);
          }
        } else {
          setSimpanan(null);
          setSimpananError(
            "Identitas keanggotaan belum tersedia untuk memuat ringkasan simpanan.",
          );
        }
      } catch {
        if (batal) return;
        setSimpanan(null);
        setSimpananError("Gagal memuat ringkasan simpanan dari server.");
      } finally {
        if (!batal) setLoading(false);
      }
    })();

    return () => {
      batal = true;
    };
  }, [user?.id_anggota, user?.id_koperasi, reloadKey]);

  const statusKeanggotaan =
    meAnggota?.status_keanggotaan ?? (user?.is_anggota ? "Aktif" : "—");
  const noAnggota = meAnggota?.no_anggota ?? null;
  const namaKoperasi = koperasi?.nama_koperasi ?? "Koperasi";
  const jenisAnggota = meAnggota?.nama_jenis ?? "Anggota Koperasi";
  const unitKerja = meAnggota?.unit_kerja || "—";

  const ringkasan = simpanan?.ringkasan ?? null;
  const sukarela = simpanan?.simpanan_sukarela ?? null;

  return (
    <div className="space-y-6">
      {/* Welcome Banner Anggota */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-700">
            <span>
              ✓ Anggota {statusKeanggotaan}
              {noAnggota ? ` • ${noAnggota}` : ""}
            </span>
          </div>
          <h2 className="text-lg font-semibold text-slate-900">
            Selamat Datang di Dashboard Anggota Koperasi
          </h2>
          <p className="text-xs text-slate-500 max-w-2xl leading-relaxed">
            Pantau informasi keanggotaan Anda di{" "}
            <span className="font-medium text-slate-700">{namaKoperasi}</span>,
            rincian tagihan simpanan wajib/pokok, serta saldo simpanan sukarela
            Anda.
          </p>
        </div>
        <div className="shrink-0 flex items-center gap-2">
          <Link
            href="/dashboard/anggota/tagihan-simpanan"
            className="inline-flex items-center rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800 transition"
          >
            Cek Tagihan &amp; Simpanan
          </Link>
        </div>
      </section>

      {!loading && simpananError && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
        >
          <span className="text-amber-900">
            Ringkasan tagihan &amp; simpanan belum dapat dimuat: {simpananError}
          </span>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setReloadKey((k) => k + 1);
            }}
            className="self-start rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-[11px] font-medium text-amber-900 hover:bg-amber-100 transition sm:self-auto"
          >
            ↻ Coba lagi
          </button>
        </div>
      )}

      {/* Summary Cards Anggota (4 Kolom) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
          <p className="text-xs font-medium text-slate-500">
            Status Keanggotaan
          </p>
          <p className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                statusKeanggotaan === "Aktif"
                  ? "bg-emerald-500"
                  : "bg-slate-400"
              }`}
            />
            {loading ? "Memuat..." : statusKeanggotaan}
          </p>
          <p className="text-[11px] text-slate-400">
            {loading ? "Memeriksa keanggotaan..." : jenisAnggota}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
          <p className="text-xs font-medium text-slate-500">
            Tagihan Belum Dibayar
          </p>
          <p className="text-base font-semibold text-amber-800">
            {loading
              ? "Memuat..."
              : ringkasan
                ? formatRupiah(ringkasan.total_belum_dibayar)
                : "—"}
          </p>
          <p className="text-[11px] text-slate-400">
            {loading
              ? "Mengambil data S8..."
              : ringkasan
                ? !ringkasan.konfigurasi_terisi
                  ? "Nominal simpanan belum diatur"
                  : ringkasan.jumlah_tagihan_aktif > 0
                    ? `${ringkasan.jumlah_tagihan_aktif} periode belum lunas`
                    : "Seluruh tagihan lunas"
                : "Data belum tersedia"}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
          <p className="text-xs font-medium text-slate-500">
            Saldo Simpanan Sukarela
          </p>
          <p className="text-base font-semibold text-emerald-700">
            {loading
              ? "Memuat..."
              : simpanan
                ? formatRupiah(sukarela?.saldo_aktif ?? 0)
                : "—"}
          </p>
          <p className="text-[11px] text-slate-400">
            {loading
              ? "Mengambil saldo..."
              : noAnggota
                ? `Rekening: ${noAnggota}`
                : "Nomor anggota belum tersedia"}
          </p>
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
                  Tagihan &amp; Simpanan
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
                  {loading ? "Memuat..." : koperasi?.nama_koperasi ?? "—"}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                <p className="text-[11px] text-slate-500">Unit Kerja</p>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {loading ? "Memuat..." : unitKerja}
                </p>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>Akses Akun:</span>
            <Link
              href="/dashboard/anggota/keanggotaan"
              className="font-medium text-slate-700 hover:text-slate-900 underline"
            >
              Lihat KTA &amp; Profil
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
