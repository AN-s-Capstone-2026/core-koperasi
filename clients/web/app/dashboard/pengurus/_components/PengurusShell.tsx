"use client";

import type { ReactNode } from "react";
import {
  AppShell,
  Badge,
  type AppShellNavSection,
} from "@/components/ui";
import { turunkanRoleDariUser } from "@/lib/roles";

import RoleSwitcher from "../../_components/RoleSwitcher";
import { PENGURUS_NAV } from "../_config/nav";
import type { PengurusSession } from "../_hooks/usePengurusSession";

interface PengurusShellProps {
  session: PengurusSession;
  /** `id` item nav yang sedang aktif. */
  activeId: string;
  title: string;
  subtitle?: string;
  /** Badge kecil di topbar (mis. jumlah entri). */
  topbarBadge?: string;
  children: ReactNode;
}

/** Nama tampilan user dengan fallback berlapis. */
export function namaTampilan(
  user: PengurusSession["user"] | null,
): string {
  if (!user) return "Pengurus";
  if (user.nama && user.nama.trim()) return user.nama.trim();
  const gabung = [user.nama_depan, user.nama_belakang]
    .filter((b): b is string => Boolean(b && b.trim()))
    .join(" ")
    .trim();
  if (gabung) return gabung;
  return user.username || user.email || "Pengurus";
}

export default function PengurusShell({
  session,
  activeId,
  title,
  subtitle,
  topbarBadge,
  children,
}: PengurusShellProps) {
  const userName = namaTampilan(session.user);
  const userInitial = userName.charAt(0).toUpperCase();
  const roles = turunkanRoleDariUser(session.user);

  const navSections: AppShellNavSection[] = [
    {
      headerLabel: "Menu Pengurus",
      items: PENGURUS_NAV,
    },
  ];

  const titleBadge = topbarBadge ? (
    <Badge variant="info" dot>
      {topbarBadge}
    </Badge>
  ) : session.koperasiAktif ? (
    <Badge variant="success" dot>
      {session.koperasiAktif.jabatan} ({session.koperasiAktif.status})
    </Badge>
  ) : undefined;

  const sidebarExtraSlot = session.koperasiAktif ? (
    <div className="rounded-[12px] border border-white/[0.08] bg-[#1B2436] px-3 py-2.5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
        Koperasi Aktif
      </p>
      {session.daftarKoperasi.length > 1 ? (
        <select
          value={session.koperasiAktif.id_koperasi ?? ""}
          onChange={(e) => session.pilihKoperasi(Number(e.target.value))}
          aria-label="Pilih koperasi aktif"
          className="mt-1.5 w-full rounded-[8px] border border-white/15 bg-[#111827] px-2.5 py-1.5 text-xs font-semibold text-white outline-none focus:ring-2 focus:ring-sky-400"
        >
          {session.daftarKoperasi.map((k) => (
            <option key={k.id_koperasi} value={k.id_koperasi}>
              {k.nama_koperasi}
            </option>
          ))}
        </select>
      ) : (
        <p className="mt-1 truncate text-xs font-semibold text-white">
          {session.koperasiAktif.koperasi.nama_koperasi}
        </p>
      )}
      <p className="mt-0.5 truncate text-[11px] text-slate-400">
        {session.koperasiAktif.jabatan}
      </p>
    </div>
  ) : undefined;

  return (
    <AppShell
      portalLabel="Area Pengurus"
      navSections={navSections}
      activeId={activeId}
      title={title}
      subtitle={subtitle}
      titleBadge={titleBadge}
      userName={userName}
      userEmail={session.user?.email ?? "—"}
      userInitial={userInitial}
      sidebarExtraSlot={sidebarExtraSlot}
      notifikasiKoperasiId={session.koperasiAktif?.id_koperasi ?? null}
      roleSlot={
        roles.length > 1 ? (
          <RoleSwitcher roles={roles} aktif="Pengurus" variant="dark" />
        ) : undefined
      }
      onLogout={session.handleLogout}
      isLoggingOut={session.isLoggingOut}
    >
      {children}
    </AppShell>
  );
}
