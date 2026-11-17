"use client";

import { VerifikasiDokumenWorkspace } from "../../../_components/workspace/VerifikasiDokumenWorkspace";
import { TugasAnggotaGuard } from "../_components/TugasAnggotaGuard";

export default function AnggotaTugasDokumenPage() {
  return (
    <TugasAnggotaGuard slug="dokumen">
      {({ permissions }) => (
        <VerifikasiDokumenWorkspace
          canVerify={permissions.includes("dokumen.verify")}
        />
      )}
    </TugasAnggotaGuard>
  );
}
