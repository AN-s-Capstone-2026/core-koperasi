"use client";

import { HakAksesWorkspace } from "../../../_components/workspace/HakAksesWorkspace";
import { TugasAnggotaGuard } from "../_components/TugasAnggotaGuard";

export default function AnggotaTugasHakAksesPage() {
  return (
    <TugasAnggotaGuard slug="hak-akses">
      {({ accessToken, permissions }) =>
        accessToken ? (
          <HakAksesWorkspace
            accessToken={accessToken}
            permissions={permissions}
          />
        ) : null
      }
    </TugasAnggotaGuard>
  );
}
