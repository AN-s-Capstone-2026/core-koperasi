"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  { href: "/dashboard/pengurus/unit-usaha", label: "Daftar Unit" },
  { href: "/dashboard/pengurus/unit-usaha/hak-akses", label: "Template Hak Akses" },
];

export default function UnitUsahaTabs() {
  const pathname = usePathname();
  return <nav aria-label="Bagian Unit Usaha" className="flex gap-1 border-b border-slate-300">
    {tabs.map((tab) => {
      const active = tab.href.endsWith("hak-akses") ? pathname.startsWith(tab.href) : pathname === tab.href || /^\/dashboard\/pengurus\/unit-usaha\/\d+/.test(pathname);
      return <Link key={tab.href} href={tab.href} aria-current={active ? "page" : undefined} className={`border-b-2 px-3 py-2 text-xs font-semibold ${active ? "border-emerald-700 text-emerald-800" : "border-transparent text-slate-500 hover:text-slate-900"}`}>{tab.label}</Link>;
    })}
  </nav>;
}
