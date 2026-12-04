"use client";

import { useEffect, useState } from "react";
import { AuditLogWorkspace } from "../../_components/workspace/AuditLogWorkspace";
import PengurusShell from "../_components/PengurusShell";
import {
  BukanPengurusCard,
  FullPageSpinner,
} from "../_components/PengurusStates";
import { usePengurusSession } from "../_hooks/usePengurusSession";

export default function PengurusAuditLogPage() {
  const session = usePengurusSession();
  const [accessToken, setAccessToken] = useState("");

  const permissions = session.user?.permissions;
  const hasPermsList = Array.isArray(permissions);
  const canViewAuditLog =
    !hasPermsList || permissions.includes("audit_log.view");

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
      activeId="audit-log"
      title="Audit Log & Jejak Keputusan"
      subtitle="Penelusuran keputusan pemberhentian, pencopotan jabatan, dan aktivitas sistem"
      topbarBadge={canViewAuditLog ? "Audit Aktif" : "Terbatas"}
    >
      {!session.koperasiAktif ? (
        <BukanPengurusCard
          judul="Konteks Pengurus Tidak Tersedia"
          deskripsi="Halaman audit log dan keputusan memerlukan jabatan pengurus yang berstatus Aktif."
          tautanLabel="Kembali ke Ringkasan Pengurus"
          tautanHref="/dashboard/pengurus"
        />
      ) : session.koperasiAktif.id_koperasi === undefined ? null : (
        <AuditLogWorkspace
          accessToken={accessToken}
          idKoperasi={session.koperasiAktif.id_koperasi}
          permissions={permissions}
          anggotaHrefPrefix="/dashboard/pengurus/anggota"
        />
      )}
    </PengurusShell>
  );
}
