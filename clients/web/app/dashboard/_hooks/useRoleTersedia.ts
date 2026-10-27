"use client";

import { useEffect, useState } from "react";

import { fetchMyPengurus } from "@/lib/pengurus";
import { turunkanRole } from "@/lib/roles";
import type { RoleInfo } from "@/types/role";

/**
 * Daftar peran yang sah bagi user login, untuk dashboard utama.
 *
 * Sengaja "gagal tertutup": bila token tidak ada, request gagal, atau server
 * menolak, hasilnya daftar kosong sehingga Switch Role tidak tampil. Fitur
 * ini tidak pernah menebak peran, dan tidak menangani redirect login (itu
 * sudah dikerjakan halaman dashboard sendiri).
 */
export function useRoleTersedia(): RoleInfo[] {
  const [roles, setRoles] = useState<RoleInfo[]>([]);

  useEffect(() => {
    const token = localStorage.getItem("access_token");
    if (!token) return;

    let batal = false;

    fetchMyPengurus(token)
      .then((result) => {
        if (batal) return;
        setRoles(result.success ? turunkanRole(result.data ?? []) : []);
      })
      .catch(() => {
        if (!batal) setRoles([]);
      });

    return () => {
      batal = true;
    };
  }, []);

  return roles;
}
