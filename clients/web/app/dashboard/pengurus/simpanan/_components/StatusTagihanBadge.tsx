"use client";

import type { StatusTagihan } from "@/types/simpanan";

/**
 * Badge status tagihan.
 *
 * Status **diturunkan backend** dari `nominal`, `terbayar`, dan `jatuh_tempo`
 * (kontrak §A6); komponen ini hanya memetakan nilai ke warna, tanpa menghitung
 * ulang. Warna disamakan dengan `TagihanSimpananView` di dasbor anggota agar
 * arti warnanya konsisten di kedua area.
 */

const GAYA: Record<StatusTagihan, { lencana: string; titik: string }> = {
  Lunas: {
    lencana:
      "bg-emerald-500 text-white border-emerald-600 shadow-[0_2px_10px_-2px_rgba(16,185,129,0.55)]",
    titik: "bg-white",
  },
  "Dibayar Sebagian": {
    lencana:
      "bg-blue-600 text-white border-blue-700 shadow-[0_2px_10px_-2px_rgba(37,99,235,0.5)]",
    titik: "bg-white",
  },
  "Jatuh Tempo": {
    lencana:
      "bg-red-600 text-white border-red-700 shadow-[0_2px_10px_-2px_rgba(220,38,38,0.5)]",
    titik: "bg-white",
  },
  "Belum Dibayar": {
    lencana:
      "bg-amber-400 text-amber-950 border-amber-500 shadow-[0_2px_10px_-2px_rgba(245,158,11,0.45)]",
    titik: "bg-amber-950",
  },
};

export default function StatusTagihanBadge({
  status,
}: {
  status: StatusTagihan;
}) {
  const gaya = GAYA[status] ?? GAYA["Belum Dibayar"];

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-bold ${gaya.lencana}`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-full ${gaya.titik}`}
      />
      {status}
    </span>
  );
}
