"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { fetchCurrentUser, logoutUser } from "@/lib/auth";
import { fetchMeAnggota } from "@/lib/koperasi";
import {
  adalahAkunAnggota,
  adalahAkunPengurus,
  bolehAksesAreaAnggota,
} from "@/lib/roles";
import type { MeResponseData } from "@/types/auth";
import type { RoleInfo } from "@/types/role";
import type { Role } from "@/types/role";
import { useRoleTersedia } from "./useRoleTersedia";
import {
  tujuanGuardDashboard,
  turunkanRoleDariUser,
} from "@/lib/roles";

export interface DashboardSession {
  user: MeResponseData | null;
  loadingUser: boolean;
  isLoggingOut: boolean;
  roles: RoleInfo[];
  handleLogout: () => Promise<void>;
}

interface UseDashboardSessionOptions {
  /**
   * Area umum mengarahkan user ke beranda role utamanya. Area anggota dan
   * `requiredRole` menolak akses bila flag role tersebut tidak ada di `/me`.
   */
  area?: "umum" | "anggota";
  requiredRole?: Role;
}

export function useDashboardSession(
  options: UseDashboardSessionOptions = {},
): DashboardSession {
  const { area = "umum", requiredRole } = options;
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
      .then(async (data) => {
        if (cancelled) return;
        let userTerverifikasi = data;
        if (area === "anggota") {
          const perluCekAnggota =
            data.is_anggota !== true && !adalahAkunPengurus(data);
          const meAnggota = perluCekAnggota
            ? await fetchMeAnggota(token)
            : null;
          if (cancelled) return;

          if (!bolehAksesAreaAnggota(data, meAnggota)) {
            router.replace("/dashboard");
            return;
          }

          userTerverifikasi = {
            ...data,
            is_anggota:
              data.is_anggota === true || adalahAkunAnggota(data, meAnggota),
            // Identitas keanggotaan resmi dari `GET /me/anggota` (T-944).
            // Tanpa ini OverviewAnggotaView tidak punya sumber `no_anggota`,
            // status, dan unit kerja yang nyata.
            anggota: meAnggota ?? data.anggota,
          };
        }

        const authoritativeRoles = turunkanRoleDariUser(userTerverifikasi);
        const roleWajib = requiredRole ?? (area === "anggota" ? "Anggota" : null);
        const sengajaModeUmum =
          typeof window !== "undefined" &&
          new URLSearchParams(window.location.search).get("umum") === "1";

        const redirect = tujuanGuardDashboard(
          authoritativeRoles,
          roleWajib,
          !requiredRole && area === "umum" && !sengajaModeUmum,
        );
        if (redirect) {
          router.replace(redirect);
          return;
        }

        setUser(userTerverifikasi);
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
  }, [router, area, requiredRole]);

  return {
    user,
    loadingUser,
    isLoggingOut,
    roles,
    handleLogout,
  };
}
