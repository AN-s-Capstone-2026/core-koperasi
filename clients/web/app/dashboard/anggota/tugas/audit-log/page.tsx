"use client";

import { AuditLogWorkspace } from "../../../_components/workspace/AuditLogWorkspace";
import { TugasAnggotaGuard } from "../_components/TugasAnggotaGuard";

export default function AnggotaTugasAuditLogPage() {
  return (
    <TugasAnggotaGuard slug="audit-log">
      {({ accessToken, idKoperasi, permissions }) => (
        <AuditLogWorkspace
          accessToken={accessToken}
          idKoperasi={idKoperasi}
          permissions={permissions}
          anggotaHrefPrefix="/dashboard/anggota/tugas/anggota"
        />
      )}
    </TugasAnggotaGuard>
  );
}
