"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { SIMPANAN_BASE } from "../_config/simpanan";

interface SimpananTabsProps {
  /** Base route modul simpanan (default `/dashboard/pengurus/simpanan`). */
  basePath?: string;
  /** Jika diisi (area tugas anggota), tab difilter sesuai permission aktif. */
  permissions?: readonly string[];
}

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
export default function SimpananTabs({
  basePath = SIMPANAN_BASE,
  permissions,
}: SimpananTabsProps) {
  const pathname = usePathname();
  const normBase = basePath.endsWith("/") ? basePath.slice(0, -1) : basePath;

  const hasPerm = (kode: string) =>
    !Array.isArray(permissions) || permissions.includes(kode);

  const tabs = [
    {
      id: "tagihan",
      label: "Tagihan",
      href: normBase,
      indeks: true,
      visible: hasPerm("simpanan.view"),
    },
    {
      id: "transaksi",
      label: "Transaksi",
      href: `${normBase}/transaksi`,
      indeks: false,
      visible: hasPerm("simpanan.record") || hasPerm("simpanan.view"),
    },
    {
      id: "pengaturan",
      label: "Pengaturan",
      href: `${normBase}/pengaturan`,
      indeks: false,
      visible: hasPerm("simpanan.config") || hasPerm("simpanan.view"),
    },
  ].filter((tab) => tab.visible);

  return (
    <div className="border-b border-slate-200">
      <nav
        aria-label="Bagian Simpanan & Tagihan"
        className="-mb-px flex gap-6 overflow-x-auto"
      >
        {tabs.map((tab) => {
          const aktif = tab.indeks
            ? pathname === tab.href
            : pathname === tab.href || pathname.startsWith(`${tab.href}/`);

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
