"use client";

import { useEffect, useState } from "react";
import { OrganisasiWorkspace } from "../../_components/workspace/OrganisasiWorkspace";
import PengurusShell from "../_components/PengurusShell";
import {
  BukanPengurusCard,
  FullPageSpinner,
} from "../_components/PengurusStates";
import { usePengurusSession } from "../_hooks/usePengurusSession";

export default function PengurusOrganisasiPage() {
  const session = usePengurusSession();
  const [accessToken, setAccessToken] = useState("");

  const permissions = session.user?.permissions;
  const hasPermsList = Array.isArray(permissions);
  const canManageStruktural =
    !hasPermsList || permissions.includes("struktural.manage");
  const canAssignJabatan =
    !hasPermsList || permissions.includes("jabatan_anggota.assign");
  const canManageJenisAnggota =
    !hasPermsList || permissions.includes("jenis_anggota.manage");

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
      activeId="organisasi"
      title="Struktur Organisasi, Jenis Anggota & Unit"
      subtitle="Pengaturan jabatan struktural, penugasan pengurus, kategori keanggotaan, dan unit kerja"
      topbarBadge={
        canManageStruktural || canAssignJabatan || canManageJenisAnggota
          ? "Kelola Organisasi"
          : "Mode Lihat"
      }
    >
      {!session.koperasiAktif ? (
        <BukanPengurusCard
          judul="Konteks Pengurus Tidak Tersedia"
          deskripsi="Halaman pengelolaan organisasi memerlukan jabatan pengurus yang berstatus Aktif pada koperasi."
          tautanLabel="Kembali ke Ringkasan Pengurus"
          tautanHref="/dashboard/pengurus"
        />
      ) : !accessToken || session.koperasiAktif.id_koperasi === undefined ? null : (
        <OrganisasiWorkspace
          accessToken={accessToken}
          idKoperasi={session.koperasiAktif.id_koperasi}
          permissions={permissions}
          hakAksesHref="/dashboard/pengurus/hak-akses"
        />
      )}
    </PengurusShell>
  );
}
