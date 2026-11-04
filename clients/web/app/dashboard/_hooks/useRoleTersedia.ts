"use client";

import { useEffect, useState } from "react";

import { fetchMyPengurus } from "@/lib/pengurus";
import { turunkanRole, turunkanRoleDariUser } from "@/lib/roles";
import type { MeResponseData } from "@/types/auth";
import type { RoleInfo } from "@/types/role";

/**
 * Daftar peran yang sah bagi user login, untuk dashboard utama.
 *
 * Mengambil peran dari respons `GET /me` (field jabatan, is_pengurus)
 * dan memadukannya dengan `GET /me/pengurus` bila tersedia.
 */
export function useRoleTersedia(currentUser?: MeResponseData | null): RoleInfo[] {
  const [roles, setRoles] = useState<RoleInfo[]>(() =>
    currentUser ? turunkanRoleDariUser(currentUser) : [],
  );

  useEffect(() => {
    if (currentUser) {
      const fromUser = turunkanRoleDariUser(currentUser);
      if (fromUser.length > 0) {
        setRoles(fromUser);
      }
    }
  }, [currentUser]);

  useEffect(() => {
    const token = localStorage.getItem("access_token");
    if (!token) return;

    let batal = false;

    fetchMyPengurus(token)
      .then((result) => {
        if (batal) return;
        if (result.success && result.data && result.data.length > 0) {
          setRoles(turunkanRole(result.data));
        } else if (currentUser) {
          setRoles(turunkanRoleDariUser(currentUser));
        }
      })
      .catch(() => {
        if (!batal && currentUser) {
          setRoles(turunkanRoleDariUser(currentUser));
        }
      });

    return () => {
      batal = true;
    };
  }, [currentUser]);

  return roles;
}
