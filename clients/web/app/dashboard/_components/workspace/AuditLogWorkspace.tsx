"use client";

import { useState } from "react";
import { AlertBox } from "@/app/dashboard/pengurus/_components/PengurusStates";
import { TabAuditLogSistem } from "@/app/dashboard/pengurus/audit-log/_components/TabAuditLogSistem";
import { TabRiwayatAnggotaLookup } from "@/app/dashboard/pengurus/audit-log/_components/TabRiwayatAnggotaLookup";

type AuditTabId = "audit-log" | "riwayat-anggota";

interface AuditLogWorkspaceProps {
  accessToken: string;
  permissions?: readonly string[];
  anggotaHrefPrefix?: string;
}

export function AuditLogWorkspace({
  accessToken,
  permissions,
  anggotaHrefPrefix = "/dashboard/pengurus/anggota",
}: AuditLogWorkspaceProps) {
  const hasPermsList = Array.isArray(permissions);
  const canViewAuditLog =
    !hasPermsList || permissions.includes("audit_log.view");
  const canViewAnggota =
    !hasPermsList || permissions.includes("anggota.view.all");

  const [activeTab, setActiveTab] = useState<AuditTabId>(() =>
    canViewAuditLog || !canViewAnggota ? "audit-log" : "riwayat-anggota",
  );

  return (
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
                activeTab === "audit-log" ? "text-slate-300" : "text-slate-400"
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
        <TabRiwayatAnggotaLookup
          accessToken={accessToken}
          anggotaHrefPrefix={anggotaHrefPrefix}
        />
      ) : (
        <AlertBox tone="error">
          Anda tidak memiliki permission <code>anggota.view.all</code> untuk
          melihat riwayat keanggotaan per anggota.
        </AlertBox>
      )}
    </div>
  );
}
