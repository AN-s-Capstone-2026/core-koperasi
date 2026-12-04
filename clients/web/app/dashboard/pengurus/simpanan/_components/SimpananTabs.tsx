"use client";

import { usePathname } from "next/navigation";
import { NavTabBar } from "@/components/ui";
import { SIMPANAN_TABS, adalahTabAktif } from "../_config/simpanan";

/**
 * Tab bar bersama tiga bagian Simpanan & Tagihan berbasis route (`<Link>`).
 */
export default function SimpananTabs({
  basePath = SIMPANAN_TABS[0].href,
  permissions,
}: {
  basePath?: string;
  permissions?: readonly string[];
}) {
  const pathname = usePathname();
  const required: Record<string, string[]> = {
    tagihan: ["simpanan.view"],
    transaksi: ["simpanan.view", "simpanan.record"],
    pengaturan: ["simpanan.view", "simpanan.config"],
  };

  return (
    <NavTabBar
      ariaLabel="Bagian Simpanan & Tagihan"
      tabs={SIMPANAN_TABS.filter(
        (tab) =>
          !permissions ||
          required[tab.id].some((permission) => permissions.includes(permission)),
      ).map((tab) => ({
        id: tab.id,
        label: tab.label,
        href: tab.href.replace(SIMPANAN_TABS[0].href, basePath),
        active: adalahTabAktif(pathname.replace(basePath, SIMPANAN_TABS[0].href), tab),
      }))}
    />
  );
}
