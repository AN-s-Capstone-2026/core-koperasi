"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  { segmen: "", label: "Ringkasan" },
  { segmen: "barang", label: "Barang" },
  { segmen: "pembelian", label: "Pembelian" },
  { segmen: "penjualan", label: "Penjualan" },
  { segmen: "stok", label: "Stok" },
];

export default function PengawasUnitTabs({ idUnit }: { idUnit: number }) {
  const pathname = usePathname();
  const akar = `/dashboard/pengawas/unit-usaha/${idUnit}`;

  return (
    <nav aria-label="Bagian unit usaha" className="flex flex-wrap gap-1 border-b border-slate-300">
      {tabs.map((tab) => {
        const href = tab.segmen ? `${akar}/${tab.segmen}` : akar;
        const active = tab.segmen
          ? pathname === href
          : pathname === akar;
        return (
          <Link
            key={tab.label}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`border-b-2 px-3 py-2 text-xs font-semibold ${active ? "border-emerald-700 text-emerald-800" : "border-transparent text-slate-500 hover:text-slate-900"}`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
