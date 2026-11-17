"use client";

import type { ReactNode } from "react";
import { getTugasNavItemsForPermissions } from "@/lib/tugas-anggota";
import DashboardShell from "../../_components/DashboardShell";
import type { DashboardSession } from "../../_hooks/useDashboardSession";
import { ANGGOTA_NAV } from "../_config/nav";

interface AnggotaShellProps {
  session: DashboardSession;
  activeId: string;
  title: string;
  subtitle?: string;
  children: ReactNode;
}

export default function AnggotaShell({
  session,
  activeId,
  title,
  subtitle,
  children,
}: AnggotaShellProps) {
  const tugasNavItems = getTugasNavItemsForPermissions(
    session.user?.permissions,
  );

  return (
    <DashboardShell
      session={session}
      activeId={activeId}
      title={title}
      subtitle={subtitle}
      navItems={ANGGOTA_NAV}
      extraNavSections={
        tugasNavItems.length > 0
          ? [{ headerLabel: "Tugas & Wewenang", items: tugasNavItems }]
          : undefined
      }
      portalLabel="Area Anggota"
      navHeaderLabel="Menu Anggota"
      izinkanGantiRole
    >
      {children}
    </DashboardShell>
  );
}

