"use client";

import type { ReactNode } from "react";
import DashboardShell from "../../_components/DashboardShell";
import type { DashboardSession } from "../../_hooks/useDashboardSession";
import { PENGAWAS_NAV } from "../_config/nav";

export default function PengawasShell({
  session,
  activeId = "rapat",
  title = "Pengawasan RAT",
  subtitle = "Pemeriksaan LPJ dan penyampaian LHP",
  children,
}: {
  session: DashboardSession;
  activeId?: string;
  title?: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return <DashboardShell session={session} activeId={activeId} title={title} subtitle={subtitle} navItems={PENGAWAS_NAV} portalLabel="Area Pengawas" navHeaderLabel="Menu Pengawas" activeRole="Pengawas" izinkanGantiRole>{children}</DashboardShell>;
}
