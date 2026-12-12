"use client";

import { hasAnyPermission } from "@/lib/tugas-anggota";
import { DetailPendaftaranWorkspace } from "../../../../_components/workspace/DetailPendaftaranWorkspace";
import { TugasAnggotaGuard } from "../../_components/TugasAnggotaGuard";

export default function AnggotaTugasDetailPendaftaranPage() {
  return (
    <TugasAnggotaGuard
      slug="pendaftaran"
      title="Tinjauan Permohonan Pendaftaran"
      subtitle="Detail permohonan calon anggota koperasi"
    >
      {({ permissions, idKoperasi }) => (
        <DetailPendaftaranWorkspace
          idKoperasi={idKoperasi}
          backHref="/dashboard/anggota/tugas/pendaftaran"
          anggotaHref={
            hasAnyPermission(permissions, [
              "anggota.view.all",
              "anggota.manage",
              "anggota.keluarkan",
            ])
              ? "/dashboard/anggota/tugas/anggota"
              : undefined
          }
        />
      )}
    </TugasAnggotaGuard>
  );
}
