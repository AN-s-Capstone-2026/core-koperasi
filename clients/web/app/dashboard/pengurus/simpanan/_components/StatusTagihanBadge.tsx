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
    lencana: "bg-emerald-50 text-emerald-700 border-emerald-200",
    titik: "bg-emerald-500",
  },
  "Dibayar Sebagian": {
    lencana: "bg-blue-50 text-blue-700 border-blue-200",
    titik: "bg-blue-500",
  },
  "Jatuh Tempo": {
    lencana: "bg-red-50 text-red-700 border-red-200",
    titik: "bg-red-500",
  },
  "Belum Dibayar": {
    lencana: "bg-amber-50 text-amber-800 border-amber-200",
    titik: "bg-amber-500",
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
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-medium ${gaya.lencana}`}
    >
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 rounded-full ${gaya.titik}`}
      />
      {status}
    </span>
  );
}
