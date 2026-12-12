"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { ROLE_DESKRIPSI } from "@/lib/roles";
import type { Role, RoleInfo } from "@/types/role";

/**
 * Pemilih peran di blok akun sidebar.
 *
 * - Disembunyikan total bila user hanya punya satu peran.
 * - Hanya merender peran yang ada di `roles` (hasil `turunkanRole`), jadi
 *   user tidak pernah melihat opsi yang tidak sah.
 * - Peran aktif ditentukan oleh halaman yang sedang dibuka (`aktif`), bukan
 *   oleh state tersimpan, sehingga tidak bisa "dipalsukan" lewat storage.
 */
interface RoleSwitcherProps {
  roles: RoleInfo[];
  aktif: Role;
  /** Arah daftar terbuka: ke atas (sidebar bawah) atau ke bawah (menu mobile). */
  arah?: "atas" | "bawah";
  /** Tema tombol pemicu: "light" (default) atau "dark" untuk sidebar navy gelap. */
  variant?: "light" | "dark";
}

export default function RoleSwitcher({
  roles,
  aktif,
  arah = "atas",
  variant = "light",
}: RoleSwitcherProps) {
  const router = useRouter();
  const [terbuka, setTerbuka] = useState(false);
  const wadah = useRef<HTMLDivElement>(null);

  // Tutup saat klik di luar atau menekan Escape.
  useEffect(() => {
    if (!terbuka) return;

    const tutupBilaKlikLuar = (e: MouseEvent) => {
      if (wadah.current && !wadah.current.contains(e.target as Node)) {
        setTerbuka(false);
      }
    };
    const tutupBilaEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTerbuka(false);
    };

    document.addEventListener("mousedown", tutupBilaKlikLuar);
    document.addEventListener("keydown", tutupBilaEscape);
    return () => {
      document.removeEventListener("mousedown", tutupBilaKlikLuar);
      document.removeEventListener("keydown", tutupBilaEscape);
    };
  }, [terbuka]);

  if (roles.length <= 1) return null;

  const pilih = (info: RoleInfo) => {
    setTerbuka(false);
    if (info.role === aktif || !info.href) return;
    router.push(info.href);
  };

  return (
    <div ref={wadah} className="relative">
      <button
        type="button"
        onClick={() => setTerbuka((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={terbuka}
        className={
          variant === "dark"
            ? "w-full flex items-center justify-between gap-2 rounded-[9px] border border-white/10 bg-white/[0.06] px-2.5 py-1.5 text-left hover:bg-white/[0.12] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            : "w-full flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left hover:bg-slate-100 transition cursor-pointer"
        }
      >
        {variant === "dark" ? (
          <span className="flex items-center gap-1.5 min-w-0">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400" />
            <span className="truncate text-[11px] font-medium text-slate-200">
              Peran: <strong className="font-semibold text-white">{aktif}</strong>
            </span>
          </span>
        ) : (
          <span className="min-w-0">
            <span className="block text-[10px] font-medium uppercase tracking-wider text-slate-400">
              Peran Aktif
            </span>
            <span className="block truncate text-xs font-semibold text-slate-800">
              {aktif}
            </span>
          </span>
        )}
        <span
          aria-hidden="true"
          className={`text-[9px] shrink-0 ${
            variant === "dark" ? "text-slate-400" : "text-slate-500"
          }`}
        >
          {terbuka ? "▲" : "▼"}
        </span>
      </button>

      {terbuka && (
        <div
          role="menu"
          aria-label="Ganti peran"
          className={`absolute left-0 right-0 z-20 rounded-lg border border-slate-200 bg-white p-1 shadow-lg ${
            arah === "atas" ? "bottom-full mb-2" : "top-full mt-2"
          }`}
        >
          {roles.map((info) => {
            const sedangAktif = info.role === aktif;
            const nonaktif = !sedangAktif && !info.href;

            return (
              <button
                key={info.role}
                type="button"
                role="menuitem"
                disabled={nonaktif}
                aria-current={sedangAktif ? "true" : undefined}
                onClick={() => pilih(info)}
                className={`w-full flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs transition ${
                  sedangAktif
                    ? "bg-slate-900 text-white cursor-default"
                    : nonaktif
                      ? "text-slate-400 cursor-not-allowed"
                      : "text-slate-700 hover:bg-slate-100 cursor-pointer"
                }`}
              >
                <span className="min-w-0">
                  <span className="block font-medium">{info.role}</span>
                  <span
                    className={`block truncate text-[10px] ${
                      sedangAktif ? "text-slate-300" : "text-slate-400"
                    }`}
                  >
                    {ROLE_DESKRIPSI[info.role]}
                  </span>
                </span>
                {sedangAktif ? (
                  <span aria-label="Peran aktif" className="text-[11px]">
                    ✓
                  </span>
                ) : nonaktif ? (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-400">
                    Segera
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
