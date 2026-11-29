"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import {
  IconBell,
  IconHelpCircle,
  IconLogOut,
  IconMenu,
  IconX,
  NavIcon,
} from "./icons";

export interface AppShellNavItem {
  id: string;
  label: string;
  href: string | null;
  badge?: string | null;
}

export interface AppShellNavSection {
  headerLabel: string;
  items: AppShellNavItem[];
}

export interface AppShellProps {
  /** Label peran di bawah brand, mis. "AREA ANGGOTA" / "AREA PENGURUS". */
  portalLabel: string;
  /** Daftar seksi menu sidebar (bisa berbeda per peran). */
  navSections: AppShellNavSection[];
  /** `id` item menu yang sedang aktif. */
  activeId: string;
  /** Judul halaman pada topbar. */
  title: string;
  /** Subjudul halaman pada topbar. */
  subtitle?: string;
  /** Badge status di sebelah judul halaman (mis. "Email Terverifikasi (Aktif)"). */
  titleBadge?: ReactNode;
  /** Info pengguna untuk blok profil sidebar bawah & avatar topbar. */
  userName: string;
  userEmail: string;
  userInitial: string;
  /** Slot pemilih peran (mis. RoleSwitcher) di blok profil bawah. */
  roleSlot?: ReactNode;
  /** Slot tambahan di sidebar bawah (mis. pemilih koperasi di Area Pengurus). */
  sidebarExtraSlot?: ReactNode;
  /** Handler logout. */
  onLogout: () => void;
  isLoggingOut?: boolean;
  /** Konten utama halaman. */
  children: ReactNode;
}

function SidebarNavItem({
  item,
  activeId,
  onSelect,
}: {
  item: AppShellNavItem;
  activeId: string;
  onSelect?: () => void;
}) {
  const isActive = activeId === item.id;

  const baseClass =
    "group flex w-full items-center justify-between gap-2.5 rounded-[10px] px-3 py-2 text-[13px] font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400";

  const stateClass = isActive
    ? "bg-white text-[#0B1120] font-semibold shadow-[0_6px_18px_-6px_rgba(0,0,0,0.35)]"
    : "text-slate-300 hover:bg-white/[0.07] hover:text-white";

  if (!item.href) {
    return (
      <div
        aria-disabled="true"
        className={`${baseClass} text-slate-500 cursor-not-allowed`}
      >
        <span className="flex items-center gap-3 min-w-0">
          <NavIcon id={item.id} className="h-4 w-4 shrink-0 opacity-60" />
          <span className="truncate">{item.label}</span>
        </span>
        {item.badge && (
          <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-slate-400">
            {item.badge}
          </span>
        )}
      </div>
    );
  }

  return (
    <Link
      href={item.href}
      onClick={onSelect}
      aria-current={isActive ? "page" : undefined}
      className={`${baseClass} ${stateClass}`}
    >
      <span className="flex items-center gap-3 min-w-0">
        <NavIcon
          id={item.id}
          className={`h-4 w-4 shrink-0 transition-colors ${
            isActive
              ? "text-[#0B1120]"
              : "text-slate-400 group-hover:text-white"
          }`}
        />
        <span className="truncate">{item.label}</span>
      </span>
      {item.badge && (
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            isActive
              ? "bg-slate-100 text-[#0B1120]"
              : "bg-white/10 text-slate-300"
          }`}
        >
          {item.badge}
        </span>
      )}
    </Link>
  );
}

/**
 * Shell layout bersama (Sidebar Navy Gelap + Topbar + Mobile Drawer)
 * yang dipakai lintas peran (Anggota, Pengurus, Umum, Pengelola).
 */
export function AppShell({
  portalLabel,
  navSections,
  activeId,
  title,
  subtitle,
  titleBadge,
  userName,
  userEmail,
  userInitial,
  roleSlot,
  sidebarExtraSlot,
  onLogout,
  isLoggingOut = false,
  children,
}: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const sidebarContent = (onSelectItem?: () => void) => (
    <div className="flex h-full flex-col bg-[#111827] text-white">
      {/* Brand Header */}
      <div className="flex h-[72px] shrink-0 items-center justify-between px-5 border-b border-white/[0.08]">
        <Link
          href="/"
          className="flex items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-sky-500/20 border border-sky-400/30 text-sky-300 font-extrabold text-xs">
            KP
          </div>
          <div className="leading-tight">
            <span className="block text-[14px] font-bold tracking-[-0.015em] text-white">
              Core Koperasi
            </span>
            <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400 mt-0.5">
              {portalLabel}
            </span>
          </div>
        </Link>

        {onSelectItem && (
          <button
            type="button"
            onClick={onSelectItem}
            aria-label="Tutup menu navigasi"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition lg:hidden cursor-pointer"
          >
            <IconX className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Navigation Sections */}
      <nav
        aria-label="Navigasi dashboard"
        className="no-scrollbar flex-1 overflow-y-auto px-3.5 py-4 space-y-4"
      >
        {navSections.map((section) =>
          section.items.length > 0 ? (
            <div key={section.headerLabel} className="space-y-1">
              <div className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400/80">
                {section.headerLabel}
              </div>
              {section.items.map((item) => (
                <SidebarNavItem
                  key={item.id}
                  item={item}
                  activeId={activeId}
                  onSelect={onSelectItem}
                />
              ))}
            </div>
          ) : null,
        )}
      </nav>

      {/* Sidebar Bottom: Blok Profil + Peran + Logout */}
      <div className="shrink-0 p-3.5 border-t border-white/[0.08] space-y-2.5">
        {sidebarExtraSlot}

        <div className="rounded-[14px] border border-white/[0.08] bg-[#1B2436] p-3 space-y-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-500/20 border border-sky-400/30 text-sky-300 text-xs font-bold">
              {userInitial}
            </div>
            <div className="min-w-0 flex-1">
              <p
                className="truncate text-[12px] font-semibold text-white leading-tight"
                title={userName}
              >
                {userName}
              </p>
              <p
                className="truncate text-[11px] text-slate-400 mt-0.5"
                title={userEmail}
              >
                {userEmail}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1 border-t border-white/[0.07]">
            <div className="min-w-0 flex-1">
              {roleSlot ?? (
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-medium text-slate-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
                  <span>{portalLabel}</span>
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={onLogout}
              disabled={isLoggingOut}
              title={isLoggingOut ? "Mengeluarkan Akun..." : "Keluar (Logout)"}
              aria-label="Keluar dari akun"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border border-white/10 bg-white/[0.05] text-slate-300 hover:bg-rose-500/20 hover:border-rose-400/30 hover:text-rose-200 disabled:opacity-50 transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <IconLogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div
      className="min-h-screen flex bg-[#F4F7FB] text-[#0B1120]"
      style={{
        fontFamily:
          '"Plus Jakarta Sans", Inter, system-ui, -apple-system, sans-serif',
      }}
    >
      {/* Sidebar Desktop */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-[256px] lg:flex-col z-20">
        {sidebarContent()}
      </aside>

      {/* Mobile Drawer Overlay */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi"
        >
          <div
            className="fixed inset-0 bg-[#0B1120]/50 backdrop-blur-[2px]"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative z-50 w-[272px] max-w-[85vw] h-full shadow-2xl">
            {sidebarContent(() => setDrawerOpen(false))}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col lg:pl-[256px] min-h-screen min-w-0">
        {/* Topbar */}
        <header className="sticky top-0 z-10 flex min-h-[72px] items-center justify-between gap-4 border-b border-slate-200/70 bg-white/95 backdrop-blur-md px-5 py-3 sm:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Buka menu navigasi"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-slate-200 bg-white text-[#0B1120] hover:bg-slate-50 transition lg:hidden cursor-pointer"
            >
              <IconMenu className="h-4 w-4" />
            </button>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="truncate text-[16px] sm:text-[18px] font-extrabold tracking-[-0.02em] text-[#0B1120]">
                  {title}
                </h1>
                {titleBadge}
              </div>
              {subtitle && (
                <p className="mt-0.5 truncate text-[12px] text-slate-500 hidden sm:block">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          {/* Aksi Cepat Kanan */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              aria-label="Notifikasi"
              title="Notifikasi"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200/80 bg-[#F8FAFC] text-slate-500 hover:bg-slate-100 hover:text-[#0B1120] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1120]"
            >
              <IconBell className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Pusat bantuan"
              title="Bantuan"
              className="hidden sm:flex h-9 w-9 items-center justify-center rounded-full border border-slate-200/80 bg-[#F8FAFC] text-slate-500 hover:bg-slate-100 hover:text-[#0B1120] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1120]"
            >
              <IconHelpCircle className="h-4 w-4" />
            </button>
            <div
              title={userName}
              className="ml-1 flex h-9 w-9 items-center justify-center rounded-full bg-[#0B1120] text-xs font-bold text-white shadow-xs"
            >
              {userInitial}
            </div>
          </div>
        </header>

        {/* Canvas Konten */}
        <main className="ck-app-main flex-1 w-full max-w-[1280px] mx-auto px-5 py-6 sm:px-8 sm:py-7 space-y-6">
          {children}
        </main>
      </div>
    </div>
  );
}
