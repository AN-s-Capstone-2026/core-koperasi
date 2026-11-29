"use client";

import Link from "next/link";
import type { MeResponseData } from "@/types/auth";

interface IndividuViewProps {
  user: MeResponseData | null;
  formHref?: string;
}

function formatTanggalIndonesia(tanggalStr?: string | null): string {
  if (!tanggalStr) return "-";
  try {
    const d = new Date(tanggalStr);
    if (isNaN(d.getTime())) return tanggalStr;
    return d.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  } catch {
    return tanggalStr;
  }
}

function formatJenisKelamin(jk?: string | null): string {
  if (!jk) return "-";
  const lower = jk.toLowerCase();
  if (jk === "L" || lower === "laki-laki" || lower === "l") return "Laki-laki";
  if (jk === "P" || lower === "perempuan" || lower === "p") return "Perempuan";
  return jk;
}

export default function IndividuView({
  user,
  formHref = "/dashboard/individu",
}: IndividuViewProps) {
  if (user?.individu) {
    return (
      <div className="space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between pb-6 mb-6 border-b border-slate-100 gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 border border-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-[0_2px_10px_-2px_rgba(16,185,129,0.55)] mb-2">
                <span className="h-1.5 w-1.5 rounded-full bg-white" />
                Data Terverifikasi
              </div>
              <h2 className="text-xl font-semibold text-slate-900">
                Data Identitas Individu
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Informasi kependudukan dan domisili yang terhubung dengan akun koperasi Anda.
              </p>
            </div>

            <Link
              href={formHref}
              className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
            >
              Perbarui Data
            </Link>
          </div>

          {/* Grid Rincian Data Individu */}
          <div className="space-y-6">
            {/* Bagian Identitas Kependudukan */}
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                Identitas Kependudukan
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="p-3.5 rounded-lg bg-slate-50/70 border border-slate-200/80">
                  <p className="text-[11px] font-medium text-slate-500">
                    Nama Lengkap
                  </p>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">
                    {user.individu.nama_depan}{" "}
                    {user.individu.nama_belakang || ""}
                  </p>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50/70 border border-slate-200/80">
                  <p className="text-[11px] font-medium text-slate-500">
                    Nomor Induk Kependudukan (NIK)
                  </p>
                  <p className="text-sm font-semibold font-mono text-slate-900 mt-0.5">
                    {user.individu.nik}
                  </p>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50/70 border border-slate-200/80">
                  <p className="text-[11px] font-medium text-slate-500">
                    Jenis Kelamin
                  </p>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">
                    {formatJenisKelamin(user.individu.jenis_kelamin)}
                  </p>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50/70 border border-slate-200/80">
                  <p className="text-[11px] font-medium text-slate-500">
                    Tempat, Tanggal Lahir
                  </p>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">
                    {user.individu.tempat_lahir
                      ? `${user.individu.tempat_lahir}, ${formatTanggalIndonesia(user.individu.tanggal_lahir)}`
                      : formatTanggalIndonesia(user.individu.tanggal_lahir)}
                  </p>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50/70 border border-slate-200/80 sm:col-span-2 lg:col-span-2">
                  <p className="text-[11px] font-medium text-slate-500">
                    Nomor Telepon
                  </p>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">
                    {user.individu.no_telepon &&
                    user.individu.no_telepon.length > 0
                      ? user.individu.no_telepon.join(", ")
                      : "-"}
                  </p>
                </div>
              </div>
            </div>

            {/* Bagian Alamat Domisili */}
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                Alamat & Domisili
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-3.5 rounded-lg bg-slate-50/70 border border-slate-200/80">
                  <p className="text-[11px] font-medium text-slate-500">
                    Kota / Kabupaten
                  </p>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">
                    {user.individu.kota || "-"}
                  </p>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50/70 border border-slate-200/80">
                  <p className="text-[11px] font-medium text-slate-500">
                    Kecamatan
                  </p>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">
                    {user.individu.kecamatan || "-"}
                  </p>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50/70 border border-slate-200/80">
                  <p className="text-[11px] font-medium text-slate-500">
                    Desa / Kelurahan
                  </p>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">
                    {user.individu.desa || "-"}
                  </p>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50/70 border border-slate-200/80">
                  <p className="text-[11px] font-medium text-slate-500">
                    RT / RW
                  </p>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">
                    {user.individu.rt_rw || "-"}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-8 sm:p-12 shadow-xs text-center max-w-2xl mx-auto space-y-5">
      <div className="h-14 w-14 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-2xl mx-auto text-slate-700">
        📋
      </div>
      <div className="space-y-1.5">
        <h2 className="text-lg font-semibold text-slate-900">
          Data Individu Belum Dilengkapi
        </h2>
        <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
          Anda belum melengkapi data identitas kependudukan (NIK, nama lengkap, dan domisili). Lengkapi data ini agar akun Anda dapat diverifikasi untuk keanggotaan koperasi.
        </p>
      </div>
      <div className="pt-2">
        <Link
          href={formHref}
          className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-5 py-2.5 text-xs sm:text-sm font-medium text-white hover:bg-slate-800 transition cursor-pointer"
        >
          Lengkapi Data Individu Sekarang
        </Link>
      </div>
    </div>
  );
}
