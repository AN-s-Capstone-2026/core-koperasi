"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { SIMPANAN_TABS, adalahTabAktif } from "../_config/simpanan";

/**
 * Tab bar bersama tiga bagian Simpanan & Tagihan.
 *
 * Memakai `Link` (bukan tombol + state) karena tiap bagian adalah route
 * sendiri: navigasi tetap bekerja tanpa JavaScript, bisa di-bookmark, dan
 * tombol back browser berperilaku wajar.
 *
 * Ditandai `aria-current="page"` alih-alih pola `role="tablist"`: pola tab
 * ARIA mewajibkan `tabpanel` dan navigasi panah, sedangkan di sini perpindahan
 * terjadi lewat navigasi halaman biasa.
 */
export default function SimpananTabs() {
  const pathname = usePathname();

  return (
    <div className="border-b border-slate-200">
      <nav
        aria-label="Bagian Simpanan & Tagihan"
        className="-mb-px flex gap-6 overflow-x-auto"
      >
        {SIMPANAN_TABS.map((tab) => {
          const aktif = adalahTabAktif(pathname, tab);

          return (
            <Link
              key={tab.id}
              href={tab.href}
              aria-current={aktif ? "page" : undefined}
              className={`whitespace-nowrap border-b-2 px-1 py-3.5 text-xs font-semibold transition sm:text-sm ${
                aktif
                  ? "border-slate-900 text-slate-900"
                  : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
