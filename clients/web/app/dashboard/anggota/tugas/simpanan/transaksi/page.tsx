"use client";

import { hasAnyPermission } from "@/lib/tugas-anggota";

import { SimpananTransaksiWorkspace } from "../../../../_components/workspace/SimpananTransaksiWorkspace";
import SimpananTabs from "../../../../pengurus/simpanan/_components/SimpananTabs";
import { TugasAnggotaGuard } from "../../_components/TugasAnggotaGuard";

const BASE_PATH = "/dashboard/anggota/tugas/simpanan";

export default function AnggotaTugasSimpananTransaksiPage() {
  return (
    <TugasAnggotaGuard
      slug="simpanan"
      title="Transaksi Simpanan"
      subtitle="Catat setoran simpanan anggota dan pantau riwayat transaksi koperasi sesuai hak akses Anda."
    >
      {({ accessToken, idKoperasi, permissions }) => {
        if (!accessToken) return null;
        const canAccessAnggota = hasAnyPermission(permissions, [
          "anggota.view.all",
          "anggota.manage",
          "anggota.keluarkan",
        ]);
        return (
          <div className="space-y-6">
            <SimpananTabs basePath={BASE_PATH} permissions={permissions} />
            <SimpananTransaksiWorkspace
              idKoperasi={idKoperasi}
              permissions={permissions}
              basePath={BASE_PATH}
              anggotaHrefPrefix={
                canAccessAnggota ? "/dashboard/anggota/tugas/anggota" : null
              }
            />
          </div>
        );
      }}
    </TugasAnggotaGuard>
  );
}
