"use client";

import { hasAnyPermission } from "@/lib/tugas-anggota";
import { BukuAnggotaWorkspace } from "../../../_components/workspace/BukuAnggotaWorkspace";
import { TugasAnggotaGuard } from "../_components/TugasAnggotaGuard";

export default function AnggotaTugasAnggotaPage() {
  return (
    <TugasAnggotaGuard slug="anggota">
      {({ idKoperasi, permissions }) => (
        <BukuAnggotaWorkspace
          idKoperasi={idKoperasi}
          detailHrefPrefix="/dashboard/anggota/tugas/anggota"
          pendaftaranHref={
            hasAnyPermission(permissions, ["pendaftaran.review"])
              ? "/dashboard/anggota/tugas/pendaftaran"
              : undefined
          }
          showTambahDariPengelola={false}
        />
      )}
    </TugasAnggotaGuard>
  );
}
