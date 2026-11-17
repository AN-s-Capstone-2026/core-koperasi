"use client";

import { DetailAnggotaWorkspace } from "../../../../_components/workspace/DetailAnggotaWorkspace";
import { TugasAnggotaGuard } from "../../_components/TugasAnggotaGuard";

export default function AnggotaTugasDetailAnggotaPage() {
  return (
    <TugasAnggotaGuard
      slug="anggota"
      title="Detail Anggota"
      subtitle="Rincian keanggotaan, jabatan, dan riwayat keputusan anggota"
    >
      {({ idKoperasi, permissions }) => (
        <DetailAnggotaWorkspace
          idKoperasi={idKoperasi}
          permissions={permissions}
          backHref="/dashboard/anggota/tugas/anggota"
        />
      )}
    </TugasAnggotaGuard>
  );
}
