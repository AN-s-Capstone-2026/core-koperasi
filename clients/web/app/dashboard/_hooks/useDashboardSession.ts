"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { fetchCurrentUser, logoutUser } from "@/lib/auth";
import { fetchMeAnggota, fetchProfilKoperasi } from "@/lib/koperasi";
import {
  adalahAkunAnggota,
  bolehAksesAreaAnggota,
} from "@/lib/roles";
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
      .then(async (data) => {
        if (cancelled) return;

        if (area === "anggota") {
          const [meAnggota, koperasi] = await Promise.all([
            data.id_anggota != null ? Promise.resolve(null) : fetchMeAnggota(token),
            data.id_koperasi != null
              ? Promise.resolve(null)
              : fetchProfilKoperasi(),
          ]);
          if (cancelled) return;

          if (!bolehAksesAreaAnggota(data, meAnggota)) {
            router.replace("/dashboard");
            return;
          }

          setUser({
            ...data,
            is_anggota:
              data.is_anggota === true || adalahAkunAnggota(data, meAnggota),
            id_anggota: data.id_anggota ?? meAnggota?.id_anggota ?? null,
            id_koperasi: data.id_koperasi ?? koperasi?.id_koperasi ?? null,
          });
          setLoadingUser(false);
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

  return {
    user,
    loadingUser,
    isLoggingOut,
    roles,
    handleLogout,
  };
}
