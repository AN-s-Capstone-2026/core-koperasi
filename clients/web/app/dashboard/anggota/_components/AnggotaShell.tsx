"use client";

import type { ReactNode } from "react";
import {
  AppShell,
  Badge,
  type AppShellNavSection,
} from "@/components/ui";
import { getTugasNavItemsForPermissions } from "@/lib/tugas-anggota";
import RoleSwitcher from "../../_components/RoleSwitcher";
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
  const { user, roles, isLoggingOut, handleLogout } = session;

  const tugasNavItems = getTugasNavItemsForPermissions(user?.permissions);

  const navSections: AppShellNavSection[] = [
    {
      headerLabel: "Menu Anggota",
      items: ANGGOTA_NAV,
    },
    ...(tugasNavItems.length > 0
      ? [
          {
            headerLabel: "Tugas & Wewenang",
            items: tugasNavItems,
          },
        ]
      : []),
  ];

  const userName =
    user?.nama ||
    (user?.individu
      ? `${user.individu.nama_depan} ${user.individu.nama_belakang || ""}`.trim()
      : null) ||
    user?.username ||
    "Anggota";

  const userInitial = (userName || user?.email || "A").charAt(0).toUpperCase();

  const titleBadge = user?.email_terverifikasi ? (
    <Badge variant="success" dot>
      Email Terverifikasi ({user.status})
    </Badge>
  ) : (
    <Badge variant="warning" dot>
      Belum Terverifikasi
    </Badge>
  );

  return (
    <AppShell
      portalLabel="Area Anggota"
      navSections={navSections}
      activeId={activeId}
      title={title}
      subtitle={subtitle}
      titleBadge={titleBadge}
      userName={userName}
      userEmail={user?.email ?? "—"}
      userInitial={userInitial}
      notifikasiKoperasiId={user?.id_koperasi ?? null}
      roleSlot={
        roles.length > 1 ? (
          <RoleSwitcher roles={roles} aktif="Anggota" variant="dark" />
        ) : undefined
      }
      onLogout={() => {
        void handleLogout();
      }}
      isLoggingOut={isLoggingOut}
    >
      {children}
    </AppShell>
  );
}
