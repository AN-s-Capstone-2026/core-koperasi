"use client";

import Link from "next/link";
import { useState } from "react";

interface LayananItem {
  nomor: string;
  judul: string;
  deskripsi: string;
}

const LAYANAN_UTAMA: LayananItem[] = [
  {
    nomor: "01",
    judul: "Keanggotaan Digital",
    deskripsi:
      "Pendaftaran cepat, verifikasi data anggota, dan pengelolaan profil mandiri terintegrasi.",
  },
  {
    nomor: "02",
    judul: "Simpanan & Tagihan Transparan",
    deskripsi:
      "Transparansi mutasi simpanan pokok, wajib, sukarela, dan pencatatan tagihan real-time.",
  },
  {
    nomor: "03",
    judul: "Tata Kelola & Regulasi",
    deskripsi:
      "Dokumentasi arsip, keputusan rapat, dan pelaporan keuangan akuntabel sesuai AD/ART.",
  },
];

function IconCheckCircle({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="12" r="10" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

function IconClock({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

function IconShieldCheck({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

export default function HomePage() {
  const [aktifIndex, setAktifIndex] = useState(0);

  return (
    <div
      className="min-h-screen flex flex-col bg-gradient-to-br from-white via-[#F7FAFF] to-[#EEF3FF] text-[#0B1120] selection:bg-[#0B1120] selection:text-white"
      style={{
        fontFamily:
          '"Plus Jakarta Sans", Inter, system-ui, -apple-system, sans-serif',
      }}
    >
      {/* HEADER */}
      <header className="sticky top-0 z-20 h-[76px] border-b border-slate-200/80 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-full w-full max-w-[1440px] items-center justify-between px-6 sm:px-10 lg:px-14 xl:px-16">
          <Link
            href="/"
            className="flex items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1120] focus-visible:ring-offset-2"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] bg-[#0B1120] text-sm font-bold tracking-tight text-white shadow-xs">
              KP
            </div>
            <div className="leading-tight">
              <span className="block text-[16px] font-bold tracking-[-0.015em] text-[#0B1120]">
                Core Koperasi
              </span>
              <span className="hidden text-[11px] font-normal text-slate-500 sm:block">
                Sistem Informasi &amp; Manajemen Koperasi
              </span>
            </div>
          </Link>

          <nav
            aria-label="Navigasi utama"
            className="flex items-center gap-5 sm:gap-7"
          >
            <Link
              href="/login"
              className="rounded-lg px-2 py-1.5 text-sm font-medium text-[#0B1120] transition-colors duration-200 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1120] focus-visible:ring-offset-2"
            >
              Masuk
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center justify-center rounded-[10px] bg-[#0B1120] px-[22px] py-[10px] text-sm font-semibold text-white shadow-xs transition-all duration-200 hover:bg-[#172038] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1120] focus-visible:ring-offset-2"
            >
              Daftar Akun
            </Link>
          </nav>
        </div>
      </header>

      {/* HERO */}
      <main className="relative flex flex-1 items-center overflow-hidden">
        {/* Glow radial lembut di sisi kanan di belakang kartu */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-[-8%] top-1/2 h-[540px] w-[540px] -translate-y-1/2 rounded-full bg-[radial-gradient(circle_at_center,rgba(147,197,253,0.34)_0%,rgba(219,234,254,0.18)_42%,rgba(238,243,255,0)_72%)] blur-2xl"
        />

        <div className="relative z-10 mx-auto w-full max-w-[1440px] px-6 py-12 sm:px-10 sm:py-16 lg:px-14 lg:py-20 xl:px-16">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[1.15fr_0.85fr] lg:gap-16 xl:gap-24">
            {/* KOLOM KIRI */}
            <div className="space-y-6">
              <h1 className="max-w-[680px] text-[34px] font-extrabold leading-[1.1] tracking-[-0.02em] text-[#0B1120] sm:text-[42px] lg:text-[54px]">
                Portal Layanan Anggota, Pengelola, dan Organisasi Koperasi.
              </h1>

              <p className="max-w-[580px] text-[16px] leading-[1.6] text-slate-600 sm:text-[18px]">
                Buat akun{" "}
                <strong className="font-bold text-[#0B1120]">User</strong>{" "}
                dengan cepat menggunakan Gmail dan Username, lalu lengkapi
                profil Individu untuk terhubung dengan keanggotaan dan
                kepengurusan koperasi.
              </p>

              {/* Tombol Aksi */}
              <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
                <Link
                  href="/login"
                  className="inline-flex h-[46px] w-full items-center justify-center rounded-[10px] bg-[#0B1120] px-6 text-sm font-semibold text-white shadow-[0_8px_20px_-6px_rgba(11,17,32,0.35)] transition-all duration-200 hover:bg-[#172038] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1120] focus-visible:ring-offset-2 sm:w-auto"
                >
                  Masuk ke Akun
                </Link>
                <Link
                  href="/register"
                  className="inline-flex h-[46px] w-full items-center justify-center rounded-[10px] border border-slate-200 bg-white px-6 text-sm font-semibold text-[#0B1120] shadow-2xs transition-all duration-200 hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1120] focus-visible:ring-offset-2 sm:w-auto"
                >
                  Daftar Akun User Baru
                </Link>
              </div>

              {/* Indikator Kepercayaan */}
              <div className="border-t border-slate-200/80 pt-5">
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2.5 text-[12px] font-medium text-slate-600">
                  <div className="inline-flex items-center gap-2">
                    <IconCheckCircle className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>Verifikasi Keamanan Berlapis</span>
                  </div>
                  <div className="inline-flex items-center gap-2">
                    <IconClock className="h-4 w-4 shrink-0 text-blue-600" />
                    <span>Sinkronisasi Real-time 24/7</span>
                  </div>
                </div>
              </div>
            </div>

            {/* KOLOM KANAN: Kartu "Portal Terpadu" */}
            <div className="relative w-full lg:ml-auto lg:max-w-[490px]">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-4 rounded-[32px] bg-[radial-gradient(circle_at_60%_40%,rgba(147,197,253,0.35),rgba(238,243,255,0)_70%)] blur-xl"
              />

              <section
                aria-labelledby="portal-terpadu-heading"
                className="relative rounded-[24px] border border-slate-200/75 bg-white p-6 shadow-[0_24px_60px_-15px_rgba(11,17,32,0.12)] sm:p-7"
              >
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                    PORTAL TERPADU
                  </p>
                  <h2
                    id="portal-terpadu-heading"
                    className="mt-1 text-[18px] font-semibold tracking-[-0.01em] text-[#0B1120]"
                  >
                    Layanan Utama Koperasi
                  </h2>
                </div>

                <hr className="my-5 border-slate-100" />

                <div
                  role="tablist"
                  aria-label="Layanan Utama Koperasi"
                  className="space-y-3"
                >
                  {LAYANAN_UTAMA.map((item, idx) => {
                    const isActive = idx === aktifIndex;
                    return (
                      <button
                        key={item.nomor}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => setAktifIndex(idx)}
                        onMouseEnter={() => setAktifIndex(idx)}
                        className={`group flex w-full items-start gap-3.5 rounded-[14px] p-4 text-left transition-all duration-300 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1120] focus-visible:ring-offset-2 ${
                          isActive
                            ? "border border-[#0B1120] bg-[#0B1120] text-white shadow-[0_12px_28px_-10px_rgba(11,17,32,0.45)]"
                            : "border border-slate-200/80 bg-[#F8FAFC] text-[#0B1120] hover:border-slate-300 hover:bg-slate-100/70"
                        }`}
                      >
                        <span
                          className={`mt-0.5 shrink-0 font-mono text-[11px] font-semibold transition-colors duration-300 ${
                            isActive ? "text-white/55" : "text-slate-400"
                          }`}
                        >
                          {item.nomor}
                        </span>
                        <span className="min-w-0 space-y-1">
                          <span
                            className={`block text-[13px] font-bold leading-snug transition-colors duration-300 ${
                              isActive ? "text-white" : "text-[#0B1120]"
                            }`}
                          >
                            {item.judul}
                          </span>
                          <span
                            className={`block text-[12px] leading-relaxed transition-colors duration-300 ${
                              isActive ? "text-white/70" : "text-slate-500"
                            }`}
                          >
                            {item.deskripsi}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                <hr className="mt-5 mb-4 border-slate-100" />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-[12px] font-medium text-slate-600">
                    <IconShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>Standar Kepatuhan Koperasi</span>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 font-mono text-[10px] font-medium text-slate-600">
                    256-bit Enkripsi
                  </span>
                </div>
              </section>
            </div>
          </div>
        </div>
      </main>

      {/* FOOTER */}
      <footer className="min-h-[60px] border-t border-slate-200/80 bg-white">
        <div className="mx-auto flex min-h-[60px] w-full max-w-[1440px] flex-col items-center justify-between gap-2 px-6 py-3 sm:flex-row sm:px-10 lg:px-14 xl:px-16">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-[6px] bg-[#0B1120] text-[10px] font-bold text-white">
              KP
            </span>
            <span className="text-[12px] font-medium text-[#0B1120]">
              Core Koperasi
            </span>
          </div>
          <p className="text-center text-[12px] text-slate-500 sm:text-right">
            © 2025 Sistem Informasi &amp; Manajemen Koperasi. Hak Cipta
            Dilindungi.
          </p>
        </div>
      </footer>
    </div>
  );
}
