"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { fetchCurrentUser, logoutUser } from "@/lib/auth";
import type { MeResponseData } from "@/types/auth";
import type { RoleInfo } from "@/types/role";
import { useRoleTersedia } from "./useRoleTersedia";

export interface DashboardSession {
  user: MeResponseData | null;
  loadingUser: boolean;
  isLoggingOut: boolean;
  roles: RoleInfo[];
  handleLogout: () => Promise<void>;
}

interface UseDashboardSessionOptions {
  /**
   * Bila `"umum"`, otomatis mengarahkan user ke `/dashboard/anggota`
   * jika server menyatakan user sudah berstatus anggota koperasi (`is_anggota: true`
   * atau memiliki peran Anggota dari endpoint pengurus/anggota).
   */
  area?: "umum" | "anggota";
}

export function useDashboardSession(
  options: UseDashboardSessionOptions = {},
): DashboardSession {
  const { area = "umum" } = options;
  const router = useRouter();
  const [user, setUser] = useState<MeResponseData | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const roles = useRoleTersedia(user);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    const token = localStorage.getItem("access_token");
    if (token) {
      await logoutUser(token);
    }
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    router.replace("/login");
  };

  useEffect(() => {
    const token = localStorage.getItem("access_token");
    if (!token) {
      router.replace("/login");
      return;
    }

    let cancelled = false;

    fetchCurrentUser(token)
      .then((data) => {
        if (cancelled) return;
        // Jika berada di Dashboard Umum tetapi backend menyatakan sudah anggota,
        // otomatis arahkan ke Dashboard Anggota (/dashboard/anggota).
        const isAnggota =
          data.is_anggota === true ||
          (Array.isArray(data.jabatan) && data.jabatan.length > 0);
        if (area === "umum" && isAnggota) {
          router.replace("/dashboard/anggota");
          return;
        }
        setUser(data);
        setLoadingUser(false);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error("Failed to fetch /me", err);
        localStorage.removeItem("access_token");
        localStorage.removeItem("refresh_token");
        router.replace("/login");
      });

    return () => {
      cancelled = true;
    };
  }, [router, area]);

  // Jika roles dari endpoint pengurus/anggota membuktikan user adalah Anggota
  // saat sedang di area umum, otomatis arahkan ke /dashboard/anggota.
  useEffect(() => {
    if (
      area === "umum" &&
      roles.some((r) => r.role === "Anggota")
    ) {
      router.replace("/dashboard/anggota");
    }
  }, [area, roles, router]);

  return {
    user,
    loadingUser,
    isLoggingOut,
    roles,
    handleLogout,
  };
}
