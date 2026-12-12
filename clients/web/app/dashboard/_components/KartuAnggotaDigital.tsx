"use client";

interface KartuAnggotaDigitalProps {
  namaKoperasi: string;
  nomorAnggota: string;
  namaPemegang: string;
  jenisKeanggotaan: string;
  tanggalBergabung: string;
  unitKerja?: string | null;
  statusKeanggotaan: string;
  statusRatifikasi?: string | null;
}

function getStatusBadgeClasses(status: string): {
  wrapper: string;
  dot: string;
} {
  const normalized = status.trim().toLowerCase();
  if (normalized === "aktif" || normalized === "disetujui") {
    return {
      wrapper:
        "bg-emerald-500/15 border-emerald-400/35 text-emerald-300 shadow-[0_0_16px_-4px_rgba(16,185,129,0.45)]",
      dot: "bg-emerald-400",
    };
  }
  if (
    normalized.includes("calon") ||
    normalized.includes("tunggu") ||
    normalized.includes("pending") ||
    normalized.includes("revisi")
  ) {
    return {
      wrapper:
        "bg-amber-400/15 border-amber-400/40 text-amber-300 shadow-[0_0_16px_-4px_rgba(251,191,36,0.4)]",
      dot: "bg-amber-400",
    };
  }
  if (
    normalized.includes("keluar") ||
    normalized.includes("nonaktif") ||
    normalized.includes("tidak aktif") ||
    normalized.includes("ditolak") ||
    normalized.includes("berhenti")
  ) {
    return {
      wrapper:
        "bg-rose-500/15 border-rose-400/40 text-rose-300 shadow-[0_0_16px_-4px_rgba(244,63,94,0.4)]",
      dot: "bg-rose-400",
    };
  }
  return {
    wrapper: "bg-slate-400/15 border-slate-400/35 text-slate-200",
    dot: "bg-slate-300",
  };
}

function renderNomorAnggota(nomor: string) {
  const parts = nomor.split("-");
  if (parts.length === 1) return nomor;
  return parts.map((part, idx) => (
    <span key={`${part}-${idx}`}>
      {part.trim()}
      {idx < parts.length - 1 && (
        <span className="mx-1.5 text-slate-400/65 font-semibold">-</span>
      )}
    </span>
  ));
}

export default function KartuAnggotaDigital({
  namaKoperasi,
  nomorAnggota,
  namaPemegang,
  jenisKeanggotaan,
  tanggalBergabung,
  unitKerja,
  statusKeanggotaan,
  statusRatifikasi,
}: KartuAnggotaDigitalProps) {
  const statusStyle = getStatusBadgeClasses(statusKeanggotaan);

  return (
    <div className="flex justify-center py-1">
      <div className="group w-full max-w-[540px] [perspective:1200px]">
        <section
          aria-label="Kartu Tanda Anggota Digital"
          className="relative w-full sm:aspect-[1.586/1] overflow-hidden rounded-[24px] sm:rounded-[28px] bg-[linear-gradient(135deg,#0A1128_0%,#0E1D42_52%,#16306B_100%)] p-5 sm:p-7 text-white border border-white/12 shadow-[0_24px_54px_-16px_rgba(10,17,40,0.48),0_10px_24px_-10px_rgba(22,48,107,0.28)] transition-all duration-300 ease-out motion-safe:group-hover:-translate-y-1 motion-safe:group-hover:[transform:rotateX(2deg)_rotateY(-2deg)_translateY(-4px)] motion-safe:group-hover:shadow-[0_32px_64px_-18px_rgba(10,17,40,0.58),0_14px_30px_-12px_rgba(22,48,107,0.36)] flex flex-col justify-between"
        >
          {/* Kilau diagonal halus yang bergeser saat hover */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(118deg,transparent_24%,rgba(255,255,255,0.06)_44%,rgba(148,197,255,0.09)_50%,transparent_66%)] transition-transform duration-500 ease-out motion-safe:group-hover:translate-x-4"
          />

          {/* Dekorasi SVG lingkaran konsentris & crosshair di kanan-bawah */}
          <svg
            aria-hidden="true"
            viewBox="0 0 360 280"
            fill="none"
            className="pointer-events-none absolute -right-6 -bottom-8 h-[78%] w-[68%] opacity-[0.13] select-none"
          >
            {/* Crosshair tipis */}
            <line
              x1="0"
              y1="190"
              x2="360"
              y2="190"
              stroke="#38BDF8"
              strokeWidth="1"
            />
            <line
              x1="230"
              y1="0"
              x2="230"
              y2="280"
              stroke="#38BDF8"
              strokeWidth="1"
            />
            {/* Lingkaran konsentris (dalam solid, tengah solid, luar putus-putus) */}
            <circle
              cx="230"
              cy="190"
              r="68"
              stroke="#38BDF8"
              strokeWidth="1.2"
            />
            <circle
              cx="230"
              cy="190"
              r="116"
              stroke="#2DD4BF"
              strokeWidth="1.2"
            />
            <circle
              cx="230"
              cy="190"
              r="164"
              stroke="#38BDF8"
              strokeWidth="1.4"
              strokeDasharray="6 7"
            />
          </svg>

          {/* Konten Utama Kartu */}
          <div className="relative z-10 flex flex-1 flex-col justify-between gap-4 sm:gap-0">
            {/* 1. Baris Atas: Logo KP + Nama Koperasi & Status Badge */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
                <div className="flex h-11 w-11 sm:h-14 sm:w-14 shrink-0 items-center justify-center rounded-[14px] sm:rounded-[16px] bg-white/[0.06] border border-white/15 backdrop-blur-xs shadow-inner">
                  <span className="text-base sm:text-xl font-extrabold tracking-tight text-white">
                    KP
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="text-[8.5px] sm:text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                    Kartu Tanda Anggota Digital
                  </p>
                  <h3 className="mt-0.5 text-base sm:text-[22px] font-bold tracking-tight text-white leading-tight truncate">
                    {namaKoperasi}
                  </h3>
                </div>
              </div>

              <div className="flex flex-col items-end gap-1 shrink-0">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] sm:text-xs font-semibold backdrop-blur-xs ${statusStyle.wrapper}`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 sm:h-2 sm:w-2 rounded-full ${statusStyle.dot}`}
                  />
                  <span>{statusKeanggotaan}</span>
                </span>
                {statusRatifikasi && (
                  <span className="text-[9px] font-medium tracking-wider uppercase text-slate-400/90">
                    Ratifikasi: {statusRatifikasi}
                  </span>
                )}
              </div>
            </div>

            {/* 2. Baris Chip: EMV Gold + Contactless + SMART ID • AUTHENTIC */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {/* Chip EMV Emas */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 56 40"
                  fill="none"
                  className="h-7 w-10 sm:h-9 sm:w-[50px] shrink-0 rounded-[7px] shadow-[0_3px_10px_rgba(0,0,0,0.4)]"
                >
                  <defs>
                    <linearGradient
                      id="emvGold"
                      x1="0"
                      y1="0"
                      x2="56"
                      y2="40"
                      gradientUnits="userSpaceOnUse"
                    >
                      <stop offset="0%" stopColor="#F8E7A1" />
                      <stop offset="38%" stopColor="#DFB14B" />
                      <stop offset="72%" stopColor="#B88322" />
                      <stop offset="100%" stopColor="#F3D678" />
                    </linearGradient>
                  </defs>
                  <rect
                    width="56"
                    height="40"
                    rx="7"
                    fill="url(#emvGold)"
                    stroke="#FDEEB3"
                    strokeOpacity="0.65"
                    strokeWidth="1"
                  />
                  {/* Kontur garis chip EMV */}
                  <rect
                    x="18"
                    y="11"
                    width="20"
                    height="18"
                    rx="3"
                    stroke="#7C5410"
                    strokeOpacity="0.65"
                    strokeWidth="1.2"
                  />
                  <line
                    x1="0"
                    y1="14"
                    x2="18"
                    y2="14"
                    stroke="#7C5410"
                    strokeOpacity="0.55"
                    strokeWidth="1.1"
                  />
                  <line
                    x1="0"
                    y1="26"
                    x2="18"
                    y2="26"
                    stroke="#7C5410"
                    strokeOpacity="0.55"
                    strokeWidth="1.1"
                  />
                  <line
                    x1="38"
                    y1="14"
                    x2="56"
                    y2="14"
                    stroke="#7C5410"
                    strokeOpacity="0.55"
                    strokeWidth="1.1"
                  />
                  <line
                    x1="38"
                    y1="26"
                    x2="56"
                    y2="26"
                    stroke="#7C5410"
                    strokeOpacity="0.55"
                    strokeWidth="1.1"
                  />
                  <line
                    x1="28"
                    y1="0"
                    x2="28"
                    y2="11"
                    stroke="#7C5410"
                    strokeOpacity="0.55"
                    strokeWidth="1.1"
                  />
                  <line
                    x1="28"
                    y1="29"
                    x2="28"
                    y2="40"
                    stroke="#7C5410"
                    strokeOpacity="0.55"
                    strokeWidth="1.1"
                  />
                </svg>

                {/* Ikon Contactless / NFC */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  className="h-5 w-5 sm:h-6 sm:w-6 text-slate-400/80"
                >
                  <path
                    d="M8.5 8.5a5 5 0 0 1 0 7"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                  <path
                    d="M11.8 6a8.5 8.5 0 0 1 0 12"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                  <path
                    d="M15.1 3.6a12 12 0 0 1 0 16.8"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
              </div>

              <span className="rounded-md border border-white/15 bg-white/[0.03] px-2.5 py-1 font-mono text-[8.5px] sm:text-[10px] font-medium uppercase tracking-[0.18em] text-slate-300/85">
                SMART ID • AUTHENTIC
              </span>
            </div>

            {/* 3. Nomor Anggota */}
            <div>
              <p className="text-[8.5px] sm:text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                Nomor Anggota
              </p>
              <p className="mt-1 font-mono text-2xl sm:text-[34px] font-bold tracking-[0.2em] text-white leading-none [text-shadow:0_2px_10px_rgba(0,0,0,0.5)] truncate">
                {renderNomorAnggota(nomorAnggota)}
              </p>
            </div>

            {/* Garis pemisah tipis */}
            <div aria-hidden="true" className="h-px w-full bg-white/10" />

            {/* 4. Pemegang Kartu & 5. Tiga Kolom Info */}
            <div className="space-y-3 sm:space-y-3.5">
              <div>
                <p className="text-[8.5px] sm:text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                  Nama Pemegang Kartu
                </p>
                <p className="mt-0.5 text-base sm:text-[20px] font-bold uppercase tracking-[0.04em] text-white leading-snug truncate">
                  {namaPemegang}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
                <div className="min-w-0">
                  <p className="text-[8px] sm:text-[9.5px] font-semibold uppercase tracking-[0.15em] text-slate-400">
                    Jenis
                  </p>
                  <p className="mt-0.5 text-[11px] sm:text-[13px] font-semibold text-white truncate">
                    {jenisKeanggotaan}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-[8px] sm:text-[9.5px] font-semibold uppercase tracking-[0.15em] text-slate-400">
                    Bergabung
                  </p>
                  <p className="mt-0.5 text-[11px] sm:text-[13px] font-semibold text-white truncate">
                    {tanggalBergabung}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-[8px] sm:text-[9.5px] font-semibold uppercase tracking-[0.15em] text-slate-400">
                    Unit Kerja
                  </p>
                  <p className="mt-0.5 text-[11px] sm:text-[13px] font-semibold text-white truncate">
                    {unitKerja || "—"}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
