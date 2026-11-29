import Link from "next/link";
import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  const headline = "Satu Portal untuk Keanggotaan Koperasi.";
  const subteks = "Kelola akun, profil, dan hak akses dalam satu tempat.";

  return (
    <div
      className="min-h-screen flex flex-col lg:grid lg:grid-cols-[380px_1fr] xl:grid-cols-[410px_1fr] bg-[#F8FAFC] text-[#0B1120]"
      style={{
        fontFamily:
          '"Plus Jakarta Sans", Inter, system-ui, -apple-system, sans-serif',
      }}
    >
      {/* PANEL KIRI: Branding & Dekoratif (Desktop >=1024px) */}
      <aside
        aria-hidden="true"
        className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-gradient-to-b from-[#0A1A3A] via-[#0B1630] to-[#0B1120] p-8 xl:p-9 text-white"
      >
        {/* Pola grid tipis transparan (32px x 32px, opacity ~5.5%) */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(255,255,255,0.055) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.055) 1px, transparent 1px)",
            backgroundSize: "32px 32px",
          }}
        />

        {/* Glow radial biru di tengah-bawah */}
        <div className="pointer-events-none absolute -bottom-24 left-1/2 h-[420px] w-[420px] -translate-x-1/2 rounded-full bg-[radial-gradient(circle_at_center,rgba(56,189,248,0.22)_0%,rgba(59,130,246,0.1)_42%,rgba(11,17,32,0)_72%)] blur-2xl" />

        {/* ATAS: Headline */}
        <div className="relative z-10 space-y-3 pt-1">
          <h1 className="max-w-[340px] text-[34px] font-extrabold leading-[1.15] tracking-[-0.02em] text-white">
            {headline}
          </h1>
          <p className="max-w-[270px] text-[14px] leading-relaxed text-white/75">
            {subteks}
          </p>
        </div>

        {/* TENGAH: Ilustrasi Jaringan SVG + Badge Pill */}
        <div className="relative z-10 my-4 flex flex-col items-center justify-center">
          <svg
            viewBox="0 0 360 250"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="h-[225px] w-full max-w-[350px] overflow-visible"
          >
            <defs>
              <radialGradient id="authCenterGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.45" />
                <stop offset="60%" stopColor="#3B82F6" stopOpacity="0.12" />
                <stop offset="100%" stopColor="#0B1120" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="authMintGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#34D399" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#0B1120" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Lingkaran konsentris tipis di belakang ilustrasi */}
            <circle
              cx="180"
              cy="122"
              r="42"
              stroke="rgba(255,255,255,0.09)"
              strokeWidth="1"
            />
            <circle
              cx="180"
              cy="122"
              r="82"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="1"
              strokeDasharray="3 4"
            />
            <circle
              cx="180"
              cy="122"
              r="128"
              stroke="rgba(255,255,255,0.06)"
              strokeWidth="1"
            />

            {/* Glow lembut di pusat */}
            <circle cx="180" cy="122" r="56" fill="url(#authCenterGlow)" />

            {/* Garis penghubung ke 3 node satelit */}
            <line
              x1="180"
              y1="122"
              x2="104"
              y2="68"
              stroke="rgba(56,189,248,0.32)"
              strokeWidth="1.2"
            />
            <line
              x1="180"
              y1="122"
              x2="258"
              y2="78"
              stroke="rgba(52,211,153,0.32)"
              strokeWidth="1.2"
            />
            <line
              x1="180"
              y1="122"
              x2="180"
              y2="196"
              stroke="rgba(59,130,246,0.35)"
              strokeWidth="1.2"
            />

            {/* Node Pusat dengan ring bercahaya biru terang */}
            <circle
              cx="180"
              cy="122"
              r="16"
              fill="rgba(56,189,248,0.14)"
              stroke="#38BDF8"
              strokeWidth="1.8"
              className="motion-safe:animate-pulse"
            />
            <circle cx="180" cy="122" r="6" fill="#38BDF8" />

            {/* Node Satelit 1: KEANGGOTAAN (kiri atas, biru) */}
            <circle cx="104" cy="68" r="18" fill="url(#authCenterGlow)" />
            <circle
              cx="104"
              cy="68"
              r="9"
              fill="rgba(56,189,248,0.18)"
              stroke="#38BDF8"
              strokeWidth="1.4"
            />
            <circle cx="104" cy="68" r="4" fill="#38BDF8" />
            <text
              x="104"
              y="46"
              textAnchor="middle"
              fill="rgba(255,255,255,0.72)"
              fontSize="9"
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              letterSpacing="1.6"
            >
              KEANGGOTAAN
            </text>

            {/* Node Satelit 2: MANAJEMEN (kanan atas, hijau mint) */}
            <circle cx="258" cy="78" r="18" fill="url(#authMintGlow)" />
            <circle
              cx="258"
              cy="78"
              r="9"
              fill="rgba(52,211,153,0.18)"
              stroke="#34D399"
              strokeWidth="1.4"
            />
            <circle cx="258" cy="78" r="4" fill="#34D399" />
            <text
              x="258"
              y="56"
              textAnchor="middle"
              fill="rgba(255,255,255,0.72)"
              fontSize="9"
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              letterSpacing="1.6"
            >
              MANAJEMEN
            </text>

            {/* Node Satelit 3: KEUANGAN (bawah, biru) */}
            <circle cx="180" cy="196" r="18" fill="url(#authCenterGlow)" />
            <circle
              cx="180"
              cy="196"
              r="9"
              fill="rgba(59,130,246,0.2)"
              stroke="#3B82F6"
              strokeWidth="1.4"
            />
            <circle cx="180" cy="196" r="4" fill="#38BDF8" />
            <text
              x="180"
              y="222"
              textAnchor="middle"
              fill="rgba(255,255,255,0.72)"
              fontSize="9"
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              letterSpacing="1.6"
            >
              KEUANGAN
            </text>

            {/* Titik-titik kecil bercahaya tersebar */}
            <circle
              cx="256"
              cy="18"
              r="3.5"
              fill="#38BDF8"
              className="motion-safe:animate-pulse"
            />
            <circle cx="72" cy="144" r="2.2" fill="#38BDF8" opacity="0.7" />
            <circle cx="288" cy="148" r="2.5" fill="#38BDF8" opacity="0.75" />
            <circle cx="48" cy="212" r="3" fill="#34D399" opacity="0.85" />
            <circle cx="298" cy="208" r="2.5" fill="#38BDF8" opacity="0.8" />
            <circle cx="132" cy="164" r="1.8" fill="#34D399" opacity="0.6" />
          </svg>
        </div>

        {/* BAWAH: 2 Kartu Kaca + Copyright */}
        <div className="relative z-10 space-y-6">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-[14px] border border-white/[0.12] bg-white/[0.07] p-3.5 backdrop-blur-md">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 shrink-0 rounded-full bg-[#38BDF8]" />
                <p className="text-[13px] font-semibold text-white">
                  Registrasi Ringkas
                </p>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-white/60">
                Buat akun User dengan cepat, lengkapi data Individu setelah
                masuk.
              </p>
            </div>

            <div className="rounded-[14px] border border-white/[0.12] bg-white/[0.07] p-3.5 backdrop-blur-md">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 shrink-0 rounded-full bg-[#34D399]" />
                <p className="text-[13px] font-semibold text-white">
                  Otorisasi Terpadu
                </p>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-white/60">
                Hak akses berbasis Jabatan, Jenis Anggota, &amp; Hak Istimewa.
              </p>
            </div>
          </div>

          <p className="text-[11px] text-white/50">
            © 2026 Core Koperasi. Seluruh hak cipta dilindungi.
          </p>
        </div>
      </aside>

      {/* PANEL KANAN: Area Form (#F8FAFC) */}
      <div className="flex min-h-screen flex-1 flex-col bg-[#F8FAFC]">
        {/* Top Bar Putih */}
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200/80 bg-white px-5 lg:justify-end lg:px-10">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 rounded-lg lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1120] focus-visible:ring-offset-2"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-[#0B1120] text-xs font-extrabold text-white">
              KP
            </span>
            <span className="text-sm font-bold text-[#0B1120]">
              Core Koperasi
            </span>
          </Link>

          <Link
            href="/"
            className="rounded-lg px-2 py-1 text-[13px] font-medium text-slate-500 transition-colors duration-200 hover:text-[#0B1120] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1120] focus-visible:ring-offset-2"
          >
            ← Kembali ke Beranda
          </Link>
        </header>

        {/* Area Konten Form */}
        <main className="relative flex flex-1 flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-white via-[#F7FAFF] to-[#EEF3FF] px-4 py-8 sm:px-6 lg:p-10">
          {/* Glow radial biru lembut di belakang kartu form (serasi dengan landing page) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 h-[560px] w-[560px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle_at_center,rgba(147,197,253,0.38)_0%,rgba(219,234,254,0.22)_45%,rgba(238,243,255,0)_72%)] blur-2xl"
          />

          {/* Logo KP kecil di atas kartu khusus mobile/tablet */}
          <div className="relative z-10 mb-5 flex flex-col items-center gap-2 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-[11px] bg-[#0B1120] text-sm font-extrabold text-white shadow-sm">
              KP
            </div>
            <p className="text-[11px] font-medium text-slate-500">
              Sistem Informasi &amp; Manajemen Koperasi
            </p>
          </div>

          <div className="relative z-10 flex w-full justify-center">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
