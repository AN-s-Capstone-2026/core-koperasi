"use client";

import { hasAnyPermission } from "@/lib/tugas-anggota";

import { SimpananPengaturanWorkspace } from "../../../../_components/workspace/SimpananPengaturanWorkspace";
import SimpananTabs from "../../../../pengurus/simpanan/_components/SimpananTabs";
import { TugasAnggotaGuard } from "../../_components/TugasAnggotaGuard";

const BASE_PATH = "/dashboard/anggota/tugas/simpanan";

export default function AnggotaTugasSimpananPengaturanPage() {
  return (
    <TugasAnggotaGuard
      slug="simpanan"
      title="Pengaturan Simpanan"
      subtitle="Pantau atau kelola nominal simpanan pokok/wajib dan override periode sesuai hak akses Anda."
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
            <SimpananPengaturanWorkspace
              idKoperasi={idKoperasi}
              permissions={permissions}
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
