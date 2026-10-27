"use client";

import Link from "next/link";
import { DUMMY_KEANGGOTAAN_KOPERASI } from "@/lib/dummy-koperasi";
import type { MeResponseData } from "@/types/auth";

interface OverviewViewProps {
  user: MeResponseData | null;
}

export default function OverviewView({ user }: OverviewViewProps) {
  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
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
            Selamat Datang di Dashboard Core Koperasi
          </h2>
          <p className="text-xs text-slate-500 max-w-2xl leading-relaxed">
            Pantau informasi keanggotaan, tagihan simpanan wajib/pokok, saldo{" "}
            <span className="font-medium text-slate-700">
              Simpanan Sukarela
            </span>
            , serta kelengkapan{" "}
            <span className="font-medium text-slate-700">Data Individu</span>{" "}
            Anda melalui menu di samping.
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
              href="/dashboard/individu"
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
            label: "Afiliasi Koperasi",
            value: DUMMY_KEANGGOTAAN_KOPERASI.koperasi.nama_koperasi,
            note:
              "Status: " +
              DUMMY_KEANGGOTAAN_KOPERASI.keanggotaan.status_keanggotaan,
          },
          {
            label: "Peran & Hak Akses",
            value: "Anggota",
            note: "Akses portal anggota",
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

      {/* Main Grid Pintasan Modul & Checklist (2 Kolom) */}
      <section className="grid lg:grid-cols-12 gap-6">
        {/* Area Pintasan Layanan Anggota */}
        <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between">
          <div className="border-b border-slate-100 pb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Akses Cepat Modul Anggota
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Pintasan menuju halaman fitur anggota koperasi
              </p>
            </div>
            <span className="rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-mono text-slate-600">
              Menu Utama
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5 my-auto">
            <Link
              href="/dashboard/data-individu"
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
              href="/dashboard/keanggotaan"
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
              href="/dashboard/tagihan-simpanan"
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

