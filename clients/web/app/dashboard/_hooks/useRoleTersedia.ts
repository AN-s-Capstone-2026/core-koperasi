"use client";

import { useMemo } from "react";

import { turunkanRoleDariUser } from "@/lib/roles";
import type { MeResponseData } from "@/types/auth";
import type { RoleInfo } from "@/types/role";

/**
 * Daftar peran untuk pemilih ganti role dari respons autentikasi asli (`GET /me`).
 * Hanya mengembalikan daftar peran jika akun yang login adalah akun Pengurus.
 */
export function useRoleTersedia(currentUser?: MeResponseData | null): RoleInfo[] {
  return useMemo(() => turunkanRoleDariUser(currentUser ?? null), [currentUser]);
}
