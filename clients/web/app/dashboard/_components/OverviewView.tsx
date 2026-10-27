"use client";

import Link from "next/link";
import type { MeResponseData } from "@/types/auth";

interface OverviewViewProps {
  user: MeResponseData | null;
}

export default function OverviewView({ user }: OverviewViewProps) {
  return (
    <div className="space-y-6">
      {/* Welcome Banner User Umum */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-700">
            <span>
              {user?.individu
                ? "✓ Akun User & Data Individu Lengkap"
                : "✓ Akun User Berhasil Terdaftar"}
            </span>
          </div>
          <h2 className="text-lg font-semibold text-slate-900">
            Selamat Datang di Portal Pengguna Core Koperasi
          </h2>
          <p className="text-xs text-slate-500 max-w-2xl leading-relaxed">
            Ini adalah halaman dashboard umum bagi pengguna baru. Silakan lengkapi{" "}
            <span className="font-medium text-slate-700">Data Individu</span>{" "}
            Anda terlebih dahulu sebagai syarat pengajuan keanggotaan koperasi.
          </p>
        </div>
        <div className="shrink-0">
          {user?.individu ? (
            <Link
              href="/dashboard/data-individu"
              className="inline-flex items-center rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800 transition"
            >
              Lihat Data Individu
            </Link>
          ) : (
            <Link
              href="/dashboard/individu?from=umum"
              className="inline-flex items-center rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800 transition"
            >
              Lengkapi Data Individu
            </Link>
          )}
        </div>
      </section>

      {/* Summary Cards (4 Kolom) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: "Status Akun User",
            value: user?.email_terverifikasi ? "Terverifikasi" : "Terdaftar",
            note: user?.email_terverifikasi
              ? `Akun ${user.status}`
              : "Menunggu verifikasi email",
          },
          {
            label: "Profil Individu",
            value: user?.individu ? "Lengkap" : "Belum Lengkap",
            note: user?.individu
              ? "Data kependudukan terdaftar"
              : "NIK & alamat belum diisi",
          },
          {
            label: "Status Keanggotaan",
            value: "Belum Anggota",
            note: "Menunggu pendaftaran koperasi",
          },
          {
            label: "Peran & Hak Akses",
            value: "Pengguna Umum",
            note: "Akses dasar portal",
          },
        ].map((card, idx) => (
          <div
            key={idx}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2"
          >
            <p className="text-xs font-medium text-slate-500">{card.label}</p>
            <p className="text-base font-semibold text-slate-900">
              {card.value}
            </p>
            <p className="text-[11px] text-slate-400">{card.note}</p>
          </div>
        ))}
      </section>

      {/* Main Grid Area Umum & Checklist Onboarding (2 Kolom) */}
      <section className="grid lg:grid-cols-12 gap-6">
        {/* Area Informasi Keanggotaan & Simulasi */}
        <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between gap-6">
          <div className="border-b border-slate-100 pb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Status Keanggotaan Koperasi
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Informasi tahapan untuk bergabung menjadi anggota koperasi
              </p>
            </div>
            <span className="rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
              Akun Umum
            </span>
          </div>

          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-6 text-center space-y-3 my-auto">
            <p className="text-xs sm:text-sm font-semibold text-slate-800">
              Anda Saat Ini Berada di Dashboard Pengguna Umum
            </p>
            <p className="text-xs text-slate-500 max-w-lg mx-auto leading-relaxed">
              Ketika akun Anda telah terdaftar dan diverifikasi sebagai{" "}
              <strong>Anggota Koperasi</strong>, sistem akan otomatis mengarahkan
              Anda ke <strong>Dashboard Anggota</strong> (<code>/dashboard/anggota</code>) saat masuk.
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
              <Link
                href="/dashboard/data-individu"
                className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
              >
                Kelola Data Individu
              </Link>
              <Link
                href="/dashboard/anggota"
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 transition"
              >
                <span>Buka Dashboard Anggota (Simulasi)</span>
                <span>→</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Panel Samping: Tahapan / Checklist Onboarding */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Langkah Selanjutnya
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Alur tahapan pengguna baru
            </p>
          </div>

          <ol className="space-y-3 text-xs">
            {/* Langkah 1: Registrasi Akun User */}
            <li className="flex items-start gap-3 p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200/70">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                ✓
              </span>
              <div>
                <p className="font-semibold text-slate-900">
                  1. Registrasi Akun User
                </p>
                <p className="text-slate-500 mt-0.5">
                  Email dan password telah didaftarkan.
                </p>
              </div>
            </li>

            {/* Langkah 2: Verifikasi Email */}
            <li
              className={`flex items-start gap-3 p-2.5 rounded-lg border transition ${
                user?.email_terverifikasi
                  ? "bg-emerald-50/70 border-emerald-200/70"
                  : "bg-slate-50 border-slate-200/80"
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                  user?.email_terverifikasi
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-900 text-white"
                }`}
              >
                {user?.email_terverifikasi ? "✓" : "2"}
              </span>
              <div>
                <p className="font-semibold text-slate-900">
                  2. Verifikasi Email
                </p>
                <p className="text-slate-500 mt-0.5">
                  {user?.email_terverifikasi
                    ? "Email telah berhasil diverifikasi."
                    : "Konfirmasi tautan verifikasi untuk mengaktifkan status akun."}
                </p>
              </div>
            </li>

            {/* Langkah 3: Isi Biodata Individu */}
            <li
              className={`flex items-start gap-3 p-2.5 rounded-lg border transition ${
                user?.individu
                  ? "bg-emerald-50/70 border-emerald-200/70"
                  : "bg-slate-50 border-slate-200/80"
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                  user?.individu
                    ? "bg-emerald-600 text-white"
                    : user?.email_terverifikasi
                    ? "bg-slate-900 text-white"
                    : "bg-slate-200 text-slate-700"
                }`}
              >
                {user?.individu ? "✓" : "3"}
              </span>
              <div>
                <p className="font-semibold text-slate-900">
                  3. Isi Biodata Individu
                </p>
                <p className="text-slate-500 mt-0.5">
                  {user?.individu
                    ? "Biodata kependudukan telah dilengkapi."
                    : "Lengkapi NIK, Nama, TTL, No. Telepon, dan Alamat."}
                </p>
              </div>
            </li>
          </ol>
        </div>
      </section>
    </div>
  );
}
