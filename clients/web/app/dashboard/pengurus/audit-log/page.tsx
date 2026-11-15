"use client";

import { useEffect, useState } from "react";
import PengurusShell from "../_components/PengurusShell";
import {
  AlertBox,
  BukanPengurusCard,
  FullPageSpinner,
} from "../_components/PengurusStates";
import { usePengurusSession } from "../_hooks/usePengurusSession";
import { TabAuditLogSistem } from "./_components/TabAuditLogSistem";
import { TabRiwayatAnggotaLookup } from "./_components/TabRiwayatAnggotaLookup";

type AuditTabId = "audit-log" | "riwayat-anggota";

export default function PengurusAuditLogPage() {
  const session = usePengurusSession();
  const [activeTab, setActiveTab] = useState<AuditTabId>("audit-log");
  const [accessToken, setAccessToken] = useState("");

  const permissions = session.user?.permissions;
  const hasPermsList = Array.isArray(permissions);
  const canViewAuditLog =
    !hasPermsList || permissions.includes("audit_log.view");
  const canViewAnggota =
    !hasPermsList || permissions.includes("anggota.view.all");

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
      ) : (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-2 shadow-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setActiveTab("audit-log")}
                className={`rounded-lg px-3 py-2.5 text-left transition ${
                  activeTab === "audit-log"
                    ? "bg-slate-900 text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <div className="text-xs font-semibold">Audit Log Sistem</div>
                <div
                  className={`mt-0.5 text-[11px] ${
                    activeTab === "audit-log"
                      ? "text-slate-300"
                      : "text-slate-400"
                  }`}
                >
                  Log seluruh perubahan data, IP, dan detail JSON diff
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("riwayat-anggota")}
                className={`rounded-lg px-3 py-2.5 text-left transition ${
                  activeTab === "riwayat-anggota"
                    ? "bg-slate-900 text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <div className="text-xs font-semibold">
                  Jejak Keputusan &amp; Riwayat Anggota
                </div>
                <div
                  className={`mt-0.5 text-[11px] ${
                    activeTab === "riwayat-anggota"
                      ? "text-slate-300"
                      : "text-slate-400"
                  }`}
                >
                  Riwayat pengangkatan, pencopotan jabatan, dan keluar anggota
                </div>
              </button>
            </div>
          </div>

          {!accessToken ? null : activeTab === "audit-log" ? (
            canViewAuditLog ? (
              <TabAuditLogSistem accessToken={accessToken} />
            ) : (
              <AlertBox tone="error">
                Anda tidak memiliki permission <code>audit_log.view</code> untuk
                melihat audit log sistem.
              </AlertBox>
            )
          ) : canViewAnggota ? (
            <TabRiwayatAnggotaLookup accessToken={accessToken} />
          ) : (
            <AlertBox tone="error">
              Anda tidak memiliki permission <code>anggota.view.all</code> untuk
              melihat riwayat keanggotaan per anggota.
            </AlertBox>
          )}
        </div>
      )}
    </PengurusShell>
  );
}
