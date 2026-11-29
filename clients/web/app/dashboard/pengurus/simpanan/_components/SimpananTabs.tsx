"use client";

import { usePathname } from "next/navigation";
import { NavTabBar } from "@/components/ui";
import { SIMPANAN_TABS, adalahTabAktif } from "../_config/simpanan";

/**
 * Tab bar bersama tiga bagian Simpanan & Tagihan berbasis route (`<Link>`).
 */
export default function SimpananTabs() {
  const pathname = usePathname();

  return (
    <NavTabBar
      ariaLabel="Bagian Simpanan & Tagihan"
      tabs={SIMPANAN_TABS.map((tab) => ({
        id: tab.id,
        label: tab.label,
        href: tab.href,
        active: adalahTabAktif(pathname, tab),
      }))}
    />
  );
}
