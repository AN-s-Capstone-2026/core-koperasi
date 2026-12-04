"use client";

import { VerifikasiPendaftaranWorkspace } from "../../../_components/workspace/VerifikasiPendaftaranWorkspace";
import { TugasAnggotaGuard } from "../_components/TugasAnggotaGuard";

export default function AnggotaTugasPendaftaranPage() {
  return (
    <TugasAnggotaGuard slug="pendaftaran">
      {({ idKoperasi }) => (
        <VerifikasiPendaftaranWorkspace
          idKoperasi={idKoperasi}
          detailHrefPrefix="/dashboard/anggota/tugas/pendaftaran"
        />
      )}
    </TugasAnggotaGuard>
  );
}
