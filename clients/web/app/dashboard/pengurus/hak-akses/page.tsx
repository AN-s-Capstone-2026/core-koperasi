"use client";

import { useEffect, useState } from "react";
import { HakAksesWorkspace } from "../../_components/workspace/HakAksesWorkspace";
import PengurusShell from "../_components/PengurusShell";
import {
  BukanPengurusCard,
  FullPageSpinner,
} from "../_components/PengurusStates";
import { usePengurusSession } from "../_hooks/usePengurusSession";

export default function PengurusHakAksesPage() {
  const session = usePengurusSession();
  const [accessToken, setAccessToken] = useState("");

  const permissions = session.user?.permissions;
  const hasPermsList = Array.isArray(permissions);
  const canViewHakAkses =
    !hasPermsList || permissions.includes("hak_akses.view");
  const canManageHakAkses =
    !hasPermsList || permissions.includes("hak_akses.manage");

  useEffect(() => {
    if (session.loading || !session.koperasiAktif) return;
    const token =
      typeof window !== "undefined"
        ? localStorage.getItem("access_token") ?? ""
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
      activeId="hak-akses"
      title="Manajemen Hak Akses (RBAC)"
      subtitle="Atur izin jabatan struktural, pengelola, jenis anggota, serta delegasi khusus"
      topbarBadge={
        canManageHakAkses
          ? "Kelola Penuh"
          : canViewHakAkses
            ? "Mode Lihat"
            : "Terbatas"
      }
    >
      {!session.koperasiAktif ? (
        <BukanPengurusCard
          judul="Konteks Pengurus Tidak Tersedia"
          deskripsi="Halaman manajemen hak akses memerlukan jabatan pengurus yang berstatus Aktif pada koperasi."
          tautanLabel="Kembali ke Ringkasan Pengurus"
          tautanHref="/dashboard/pengurus"
        />
      ) : !accessToken || session.koperasiAktif.id_koperasi === undefined ? null : (
        <HakAksesWorkspace
          accessToken={accessToken}
          idKoperasi={session.koperasiAktif.id_koperasi}
          permissions={permissions}
        />
      )}
    </PengurusShell>
  );
}
