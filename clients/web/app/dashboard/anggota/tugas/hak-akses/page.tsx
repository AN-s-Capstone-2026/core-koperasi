"use client";

import { HakAksesWorkspace } from "../../../_components/workspace/HakAksesWorkspace";
import { TugasAnggotaGuard } from "../_components/TugasAnggotaGuard";

export default function AnggotaTugasHakAksesPage() {
  return (
    <TugasAnggotaGuard slug="hak-akses">
      {({ accessToken, idKoperasi, permissions }) =>
        accessToken ? (
          <HakAksesWorkspace
            accessToken={accessToken}
            idKoperasi={idKoperasi}
            permissions={permissions}
          />
        ) : null
      }
    </TugasAnggotaGuard>
  );
}
