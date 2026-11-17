"use client";

import { OrganisasiWorkspace } from "../../../_components/workspace/OrganisasiWorkspace";
import { TugasAnggotaGuard } from "../_components/TugasAnggotaGuard";

export default function AnggotaTugasOrganisasiPage() {
  return (
    <TugasAnggotaGuard slug="organisasi">
      {({ accessToken, permissions }) =>
        accessToken ? (
          <OrganisasiWorkspace
            accessToken={accessToken}
            permissions={permissions}
            hakAksesHref="/dashboard/anggota/tugas/hak-akses"
          />
        ) : null
      }
    </TugasAnggotaGuard>
  );
}
