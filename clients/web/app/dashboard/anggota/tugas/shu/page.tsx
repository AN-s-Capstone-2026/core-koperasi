"use client";

import { Suspense } from "react";
import { DashboardSpinner } from "../../../_components/DashboardShell";
import ShuInformasiWorkspace from "../../../_components/workspace/ShuInformasiWorkspace";
import { TugasAnggotaGuard } from "../_components/TugasAnggotaGuard";

export default function AnggotaTugasShuPage() {
  return (
    <TugasAnggotaGuard slug="shu">
      {({ idKoperasi }) => (
        <Suspense fallback={<DashboardSpinner />}>
          <ShuInformasiWorkspace
            idKoperasi={idKoperasi}
            basePath="/dashboard/anggota/tugas/shu"
          />
        </Suspense>
      )}
    </TugasAnggotaGuard>
  );
}
