"use client";

import { ManajemenPenggunaWorkspace } from "../../../_components/workspace/ManajemenPenggunaWorkspace";
import { TugasAnggotaGuard } from "../_components/TugasAnggotaGuard";

export default function AnggotaTugasPenggunaPage() {
  return (
    <TugasAnggotaGuard slug="pengguna">
      {({ accessToken, permissions, session }) =>
        accessToken ? (
          <ManajemenPenggunaWorkspace
            accessToken={accessToken}
            currentUserId={session.user?.id_user ?? null}
            permissions={permissions}
          />
        ) : null
      }
    </TugasAnggotaGuard>
  );
}
