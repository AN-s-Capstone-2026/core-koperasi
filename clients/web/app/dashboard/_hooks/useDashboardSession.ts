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

export function useDashboardSession(): DashboardSession {
  const router = useRouter();
  const [user, setUser] = useState<MeResponseData | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const roles = useRoleTersedia();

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
  }, [router]);

  return {
    user,
    loadingUser,
    isLoggingOut,
    roles,
    handleLogout,
  };
}

