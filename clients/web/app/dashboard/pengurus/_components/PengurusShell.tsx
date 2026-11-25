"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";

import { turunkanRoleDariUser } from "@/lib/roles";

import RoleSwitcher from "../../_components/RoleSwitcher";
import { PENGURUS_NAV } from "../_config/nav";
import type { PengurusSession } from "../_hooks/usePengurusSession";

/**
 * Shell khusus area pengurus.
 *
 * Sengaja dibuat sebagai komponen terpisah (bukan memakai shell dashboard
 * umum) agar:
 * - user yang bukan pengurus tidak pernah melihat menu ini;
 * - file eksisting `app/dashboard/page.tsx` tidak perlu disentuh.
 */
interface PengurusShellProps {
  session: PengurusSession;
  /** `id` item nav yang sedang aktif. */
  activeId: string;
  title: string;
  subtitle?: string;
  /** Badge kecil di topbar kanan (mis. jumlah entri). */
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const inisial = namaTampilan(session.user).charAt(0).toUpperCase();
  // Opsi ganti role hanya dibuka bila user login benar-benar berstatus Pengurus (`GET /me`).
  const roles = turunkanRoleDariUser(session.user);

  return (
    <div className="min-h-screen flex overflow-x-hidden bg-slate-50 text-slate-900">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200">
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
                Area Pengurus
              </span>
            </div>
          </Link>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
          <div className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Menu Pengurus
          </div>
          {PENGURUS_NAV.map((item) => {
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
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          {session.koperasiAktif && (
            <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
              <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                Koperasi Aktif
              </p>
              {session.daftarKoperasi.length > 1 ? (
                <select
                  value={session.koperasiAktif.id_koperasi ?? ""}
                  onChange={(e) =>
                    session.pilihKoperasi(Number(e.target.value))
                  }
                  aria-label="Pilih koperasi aktif"
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-slate-200"
                >
                  {session.daftarKoperasi.map((k) => (
                    <option key={k.id_koperasi} value={k.id_koperasi}>
                      {k.nama_koperasi}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="mt-0.5 truncate text-xs font-semibold text-slate-800">
                  {session.koperasiAktif.koperasi.nama_koperasi}
                </p>
              )}
              <p className="mt-1 truncate text-[11px] text-slate-500">
                {session.koperasiAktif.jabatan}
              </p>
            </div>
          )}

          <div className="flex items-center gap-2.5 px-1">
            <div className="h-8 w-8 shrink-0 rounded-full bg-slate-900 text-white flex items-center justify-center text-xs font-semibold">
              {inisial}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-slate-900">
                {namaTampilan(session.user)}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {session.user?.email ?? "—"}
              </p>
            </div>
          </div>

          <RoleSwitcher roles={roles} aktif="Pengurus" />

          <button
            type="button"
            onClick={session.handleLogout}
            disabled={session.isLoggingOut}
            className="w-full inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition cursor-pointer"
          >
            {session.isLoggingOut ? "Mengeluarkan Akun..." : "Logout"}
          </button>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="min-w-0 flex-1 flex flex-col overflow-x-hidden lg:pl-64 min-h-screen">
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
            {topbarBadge && (
              <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700">
                <span className="h-1.5 w-1.5 rounded-full bg-slate-500" />
                {topbarBadge}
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
            {roles.length > 1 && (
              <div className="pb-2 mb-1 border-b border-slate-100">
                <RoleSwitcher roles={roles} aktif="Pengurus" arah="bawah" />
              </div>
            )}
            {session.koperasiAktif && session.daftarKoperasi.length > 1 && (
              <div className="pb-2 mb-1 border-b border-slate-100">
                <label
                  htmlFor="koperasi-mobile"
                  className="block text-[10px] font-medium uppercase tracking-wider text-slate-400 mb-1"
                >
                  Koperasi Aktif
                </label>
                <select
                  id="koperasi-mobile"
                  value={session.koperasiAktif.id_koperasi ?? ""}
                  onChange={(e) =>
                    session.pilihKoperasi(Number(e.target.value))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-slate-200"
                >
                  {session.daftarKoperasi.map((k) => (
                    <option key={k.id_koperasi} value={k.id_koperasi}>
                      {k.nama_koperasi}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {PENGURUS_NAV.map((item) => {
              const isActive = activeId === item.id;
              const kelas = `w-full flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium ${
                isActive
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`;

              if (item.href) {
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={kelas}
                  >
                    <span>{item.label}</span>
                    {item.badge && (
                      <span className="text-[10px] opacity-75">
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
                  className="w-full flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-slate-400 cursor-not-allowed"
                >
                  <span>{item.label}</span>
                  {item.badge && (
                    <span className="text-[10px] opacity-75">{item.badge}</span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <main className="min-w-0 flex-1 overflow-x-hidden p-6 sm:p-8 max-w-6xl w-full mx-auto space-y-6">
          {children}
        </main>
      </div>
    </div>
  );
}
