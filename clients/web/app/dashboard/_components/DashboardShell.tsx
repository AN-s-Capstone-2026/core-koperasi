"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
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
  /** Hanya aktif di Area Anggota; Dashboard Umum tidak menampilkan ganti role. */
  izinkanGantiRole?: boolean;
  activeRole?: Role;
  children: ReactNode;
}

function renderSidebarItem(item: DashboardNavItem, activeId: string) {
  const isActive = activeId === item.id;
  const kelas = `w-full flex items-center justify-between rounded-lg px-3 py-2.5 text-xs font-medium transition ${
    isActive
      ? "bg-slate-900 text-white"
      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
  }`;

  if (item.href) {
    return (
      <Link key={item.id} href={item.href} className={kelas}>
        <span>{item.label}</span>
        {item.badge && (
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
              isActive
                ? "bg-slate-800 text-slate-200"
                : "bg-slate-100 text-slate-500"
            }`}
          >
            {item.badge}
          </span>
        )}
      </Link>
    );
  }

  return (
    <div
      key={item.id}
      aria-disabled="true"
      className="w-full flex items-center justify-between rounded-lg px-3 py-2.5 text-xs font-medium text-slate-400 cursor-not-allowed"
    >
      <span>{item.label}</span>
      {item.badge && (
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-400">
          {item.badge}
        </span>
      )}
    </div>
  );
}

function renderMobileItem(
  item: DashboardNavItem,
  activeId: string,
  onSelect: () => void,
) {
  const isActive = activeId === item.id;
  const kelas = `w-full flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium ${
    isActive ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
  }`;

  if (item.href) {
    return (
      <Link key={item.id} href={item.href} onClick={onSelect} className={kelas}>
        <span>{item.label}</span>
        {item.badge && (
          <span className="text-[10px] opacity-75">{item.badge}</span>
        )}
      </Link>
    );
  }

  return (
    <div
      key={item.id}
      aria-disabled="true"
      className="w-full flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-slate-400 cursor-not-allowed"
    >
      <span>{item.label}</span>
      {item.badge && (
        <span className="text-[10px] opacity-75">{item.badge}</span>
      )}
    </div>
  );
}

export function DashboardSpinner() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <div className="text-center space-y-2">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-900 border-t-transparent mx-auto" />
        <p className="text-xs text-slate-500">Memeriksa sesi login...</p>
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { user, roles, isLoggingOut, handleLogout } = session;
  const namaTampil =
    user?.nama ||
    (user?.individu
      ? `${user.individu.nama_depan} ${user.individu.nama_belakang || ""}`.trim()
      : null) ||
    user?.username ||
    "Pengguna";
  const inisial = (namaTampil || user?.email || "U").charAt(0).toUpperCase();

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200">
        {/* Brand */}
        <div className="h-16 px-6 flex items-center justify-between border-b border-slate-200">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-slate-900 text-white flex items-center justify-center font-bold text-xs">
              KP
            </div>
            <div>
              <span className="block font-semibold text-sm text-slate-900 leading-none">
                Core Koperasi
              </span>
              <span className="block text-[11px] text-slate-500 mt-1">
                {portalLabel}
              </span>
            </div>
          </Link>
        </div>

        {/* Navigation List */}
        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
          <div className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {navHeaderLabel}
          </div>
          {navItems.map((item) => renderSidebarItem(item, activeId))}

          {extraNavSections.map((section) =>
            section.items.length > 0 ? (
              <div
                key={section.headerLabel}
                className="pt-4 mt-4 border-t border-slate-100 space-y-1"
              >
                <div className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {section.headerLabel}
                </div>
                {section.items.map((item) => renderSidebarItem(item, activeId))}
              </div>
            ) : null,
          )}
        </nav>

        {/* Sidebar Footer */}
        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="flex items-center gap-2.5 px-1">
            <div className="h-8 w-8 shrink-0 rounded-full bg-slate-900 text-white flex items-center justify-center text-xs font-semibold">
              {inisial}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-slate-900" title={namaTampil}>
                {namaTampil}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {user?.email ?? "—"}
              </p>
            </div>
          </div>

          {izinkanGantiRole && roles.length > 1 && (
            <RoleSwitcher
              roles={roles}
              aktif={activeRole}
            />
          )}

          <button
            type="button"
            onClick={handleLogout}
            disabled={isLoggingOut}
            className="w-full inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition cursor-pointer"
          >
            {isLoggingOut ? "Mengeluarkan Akun..." : "Logout"}
          </button>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex-1 flex flex-col lg:pl-64 min-h-screen">
        {/* Topbar */}
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between sticky top-0 z-10">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="lg:hidden rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Menu
            </button>
            <div>
              <h1 className="text-sm sm:text-base font-semibold text-slate-900">
                {title}
              </h1>
              {subtitle && (
                <p className="text-[11px] text-slate-500 hidden sm:block">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            {user?.email_terverifikasi ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[11px] font-medium text-emerald-800">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Email Terverifikasi ({user.status})
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-1 text-[11px] font-medium text-amber-800">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                Status: Belum Terverifikasi
              </span>
            )}

            <div className="h-8 w-8 rounded-full bg-slate-900 text-white flex items-center justify-center text-xs font-semibold">
              {inisial}
            </div>
          </div>
        </header>

        {/* Mobile Menu Dropdown */}
        {mobileMenuOpen && (
          <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-3 space-y-1">
            {izinkanGantiRole && roles.length > 1 && (
              <div className="pb-2 mb-1 border-b border-slate-100">
                <RoleSwitcher
                  roles={roles}
                  aktif={activeRole}
                  arah="bawah"
                />
              </div>
            )}
            {navItems.map((item) =>
              renderMobileItem(item, activeId, () => setMobileMenuOpen(false)),
            )}
            {extraNavSections.map((section) =>
              section.items.length > 0 ? (
                <div
                  key={section.headerLabel}
                  className="pt-2 mt-2 border-t border-slate-100 space-y-1"
                >
                  <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {section.headerLabel}
                  </div>
                  {section.items.map((item) =>
                    renderMobileItem(item, activeId, () =>
                      setMobileMenuOpen(false),
                    ),
                  )}
                </div>
              ) : null,
            )}
          </div>
        )}

        {/* Content Area */}
        <main className="flex-1 p-6 sm:p-8 max-w-6xl w-full mx-auto space-y-6">
          {children}
        </main>
      </div>
    </div>
  );
}
