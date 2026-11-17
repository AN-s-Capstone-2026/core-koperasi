"use client";

import { AuditLogWorkspace } from "../../../_components/workspace/AuditLogWorkspace";
import { TugasAnggotaGuard } from "../_components/TugasAnggotaGuard";

export default function AnggotaTugasAuditLogPage() {
  return (
    <TugasAnggotaGuard slug="audit-log">
      {({ accessToken, permissions }) => (
        <AuditLogWorkspace
          accessToken={accessToken}
          permissions={permissions}
          anggotaHrefPrefix="/dashboard/anggota/tugas/anggota"
        />
      )}
    </TugasAnggotaGuard>
  );
}
