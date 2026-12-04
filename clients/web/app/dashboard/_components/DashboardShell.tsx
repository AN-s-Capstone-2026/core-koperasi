"use client";

import type { ReactNode } from "react";
import {
  AppShell,
  Badge,
  type AppShellNavSection,
} from "@/components/ui";
import { DASHBOARD_UMUM_NAV, type DashboardNavItem } from "../_config/nav";
import type { DashboardSession } from "../_hooks/useDashboardSession";
import RoleSwitcher from "./RoleSwitcher";
import type { Role } from "@/types/role";

export interface DashboardNavSection {
  headerLabel: string;
  items: DashboardNavItem[];
}

interface DashboardShellProps {
  session: DashboardSession;
  activeId: string;
  title: string;
  subtitle?: string;
  navItems?: DashboardNavItem[];
  extraNavSections?: DashboardNavSection[];
  portalLabel?: string;
  navHeaderLabel?: string;
  /** Menentukan apakah dropdown ganti peran ditampilkan di sidebar. */
  izinkanGantiRole?: boolean;
  activeRole?: Role;
  children: ReactNode;
}

export function DashboardSpinner() {
  return (
    <div
      className="min-h-screen flex items-center justify-center bg-[#F4F7FB]"
      style={{
        fontFamily:
          '"Plus Jakarta Sans", Inter, system-ui, -apple-system, sans-serif',
      }}
    >
      <div className="text-center space-y-2.5">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#0B1120] border-t-transparent mx-auto" />
        <p className="text-xs font-medium text-slate-500">
          Memeriksa sesi login...
        </p>
      </div>
    </div>
  );
}

export default function DashboardShell({
  session,
  activeId,
  title,
  subtitle,
  navItems = DASHBOARD_UMUM_NAV,
  extraNavSections = [],
  portalLabel = "Portal Pengguna",
  navHeaderLabel = "Menu Navigasi",
  izinkanGantiRole = false,
  activeRole = "Anggota",
  children,
}: DashboardShellProps) {
  const { user, roles, isLoggingOut, handleLogout } = session;

  const switcherRoles =
    activeRole === "Umum" && roles.length > 0
      ? [{ role: "Umum" as const, href: "/dashboard?umum=1" }, ...roles]
      : roles;

  const userName =
    user?.nama ||
    (user?.individu
      ? `${user.individu.nama_depan} ${user.individu.nama_belakang || ""}`.trim()
      : null) ||
    user?.username ||
    "Pengguna";

  const userInitial = (userName || user?.email || "U").charAt(0).toUpperCase();

  const navSections: AppShellNavSection[] = [
    {
      headerLabel: navHeaderLabel,
      items: navItems,
    },
    ...extraNavSections
      .filter((s) => s.items.length > 0)
      .map((s) => ({
        headerLabel: s.headerLabel,
        items: s.items,
      })),
  ];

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
      portalLabel={portalLabel}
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
        izinkanGantiRole && switcherRoles.length > 1 ? (
          <RoleSwitcher roles={switcherRoles} aktif={activeRole} variant="dark" />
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
