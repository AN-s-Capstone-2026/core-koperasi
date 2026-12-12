"use client";

import { usePathname } from "next/navigation";
import { NavTabBar } from "@/components/ui";

const tabs = [
  { id: "daftar", href: "/dashboard/pengurus/unit-usaha", label: "Daftar Unit" },
  {
    id: "hak-akses",
    href: "/dashboard/pengurus/unit-usaha/hak-akses",
    label: "Template Hak Akses",
  },
];

export default function UnitUsahaTabs() {
  const pathname = usePathname();
  return (
    <NavTabBar
      ariaLabel="Bagian Unit Usaha"
      tabs={tabs.map((tab) => ({
        id: tab.id,
        label: tab.label,
        href: tab.href,
        active: tab.href.endsWith("hak-akses")
          ? pathname.startsWith(tab.href)
          : pathname === tab.href ||
            /^\/dashboard\/pengurus\/unit-usaha\/\d+/.test(pathname),
      }))}
    />
  );
}
