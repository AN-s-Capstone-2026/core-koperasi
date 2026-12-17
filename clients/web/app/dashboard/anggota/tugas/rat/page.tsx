"use client";

import RatKelolaWorkspace from "../../../_components/workspace/RatKelolaWorkspace";
import { TugasAnggotaGuard } from "../_components/TugasAnggotaGuard";

export default function AnggotaTugasRatPage() {
  return (
    <TugasAnggotaGuard slug="rat">
      {({ idKoperasi, permissions }) => (
        <RatKelolaWorkspace
          idKoperasi={idKoperasi}
          canManage={permissions.includes("rat.manage")}
          canUploadDoc={permissions.includes("rat.document.manage")}
          showAllVersions={
            permissions.includes("rat.audit.view") ||
            permissions.includes("rat.manage") ||
            permissions.includes("rat.document.manage")
          }
        />
      )}
    </TugasAnggotaGuard>
  );
}
