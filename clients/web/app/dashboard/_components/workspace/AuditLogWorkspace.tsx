"use client";

import { useState } from "react";
import { SegmentedTabs } from "@/components/ui";
import { AlertBox } from "@/app/dashboard/pengurus/_components/PengurusStates";
import { TabAuditLogSistem } from "@/app/dashboard/pengurus/audit-log/_components/TabAuditLogSistem";
import { TabRiwayatAnggotaLookup } from "@/app/dashboard/pengurus/audit-log/_components/TabRiwayatAnggotaLookup";

type AuditTabId = "audit-log" | "riwayat-anggota";

interface AuditLogWorkspaceProps {
  accessToken: string;
  idKoperasi: number;
  permissions?: readonly string[];
  anggotaHrefPrefix?: string;
}

export function AuditLogWorkspace({
  accessToken,
  idKoperasi,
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
      <SegmentedTabs
        ariaLabel="Navigasi Audit & Keputusan"
        activeId={activeTab}
        onChange={setActiveTab}
        columnsClassName="grid-cols-1 sm:grid-cols-2"
        tabs={[
          {
            id: "audit-log",
            label: "Audit Log Sistem",
            description: "Log seluruh perubahan data, IP, dan detail JSON diff",
          },
          {
            id: "riwayat-anggota",
            label: "Jejak Keputusan & Riwayat Anggota",
            description:
              "Riwayat pengangkatan, pencopotan jabatan, dan keluar anggota",
          },
        ]}
      />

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
          idKoperasi={idKoperasi}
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
