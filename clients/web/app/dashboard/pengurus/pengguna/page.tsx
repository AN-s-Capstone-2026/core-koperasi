"use client";

import { useEffect, useState } from "react";

import { ManajemenPenggunaWorkspace } from "../../_components/workspace/ManajemenPenggunaWorkspace";
import PengurusShell from "../_components/PengurusShell";
import {
  BukanPengurusCard,
  FullPageSpinner,
} from "../_components/PengurusStates";
import { usePengurusSession } from "../_hooks/usePengurusSession";

export default function PengurusManajemenPenggunaPage() {
  const session = usePengurusSession();
  const [accessToken, setAccessToken] = useState("");

  const permissions = session.user?.permissions;
  const hasPermsList = Array.isArray(permissions);
  const canViewUsers = !hasPermsList || permissions.includes("user.view.all");
  const canManageUsers = !hasPermsList || permissions.includes("user.manage");

  useEffect(() => {
    if (session.loading || !session.koperasiAktif) return;
    const token =
      typeof window !== "undefined"
        ? (localStorage.getItem("access_token") ?? "")
        : "";
    if (!token) return;
    const id = window.setTimeout(() => {
      setAccessToken(token);
    }, 0);
    return () => window.clearTimeout(id);
  }, [session.loading, session.koperasiAktif]);

  if (session.loading) {
    return <FullPageSpinner />;
  }

  return (
    <PengurusShell
      session={session}
      activeId="pengguna"
      title="Manajemen Akun Pengguna"
      subtitle="Pantau daftar akun pengguna terdaftar serta kelola status aktif, nonaktif, atau kunci akses"
      topbarBadge={
        canManageUsers
          ? "Kelola Penuh"
          : canViewUsers
            ? "Mode Lihat"
            : "Terbatas"
      }
    >
      {!session.koperasiAktif ? (
        <BukanPengurusCard
          judul="Konteks Pengurus Tidak Tersedia"
          deskripsi="Halaman manajemen akun pengguna memerlukan jabatan pengurus yang berstatus Aktif pada koperasi."
          tautanLabel="Kembali ke Ringkasan Pengurus"
          tautanHref="/dashboard/pengurus"
        />
      ) : !accessToken ? null : (
        <ManajemenPenggunaWorkspace
          accessToken={accessToken}
          currentUserId={session.user?.id_user ?? null}
          permissions={permissions}
        />
      )}
    </PengurusShell>
  );
}
