"use client";

import { ProfilKoperasiWorkspace } from "../../../_components/workspace/ProfilKoperasiWorkspace";
import { TugasAnggotaGuard } from "../_components/TugasAnggotaGuard";

export default function AnggotaTugasKoperasiPage() {
  return (
    <TugasAnggotaGuard slug="koperasi">
      {({ permissions }) => (
        <ProfilKoperasiWorkspace
          bolehUbah={permissions.includes("koperasi.update")}
        />
      )}
    </TugasAnggotaGuard>
  );
}
