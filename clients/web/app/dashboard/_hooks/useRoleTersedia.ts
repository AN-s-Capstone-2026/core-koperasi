"use client";

import { useMemo } from "react";

import { turunkanRoleDariUser } from "@/lib/roles";
import type { MeResponseData } from "@/types/auth";
import type { RoleInfo } from "@/types/role";

/**
 * Daftar peran yang sah bagi user login, untuk dashboard utama.
 *
 * Hanya mengambil peran dari respons autentikasi nyata `GET /me`.
 * Endpoint fitur mock tidak boleh menambah hak akses dashboard.
 */
export function useRoleTersedia(currentUser?: MeResponseData | null): RoleInfo[] {
  return useMemo(
    () => (currentUser ? turunkanRoleDariUser(currentUser) : []),
    [currentUser],
  );
}
