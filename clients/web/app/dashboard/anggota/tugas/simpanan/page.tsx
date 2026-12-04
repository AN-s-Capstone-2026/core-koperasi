"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { hasAnyPermission } from "@/lib/tugas-anggota";

import { SimpananTagihanWorkspace } from "../../../_components/workspace/SimpananTagihanWorkspace";
import SimpananTabs from "../../../pengurus/simpanan/_components/SimpananTabs";
import { TugasAnggotaGuard } from "../_components/TugasAnggotaGuard";

const BASE_PATH = "/dashboard/anggota/tugas/simpanan";

function SimpananLandingContent({
  idKoperasi,
  permissions,
}: {
  idKoperasi: number;
  permissions: string[];
}) {
  const router = useRouter();
  const canView = permissions.includes("simpanan.view");
  const canRecord = permissions.includes("simpanan.record");
  const canConfig = permissions.includes("simpanan.config");

  useEffect(() => {
    if (canView) return;
    if (canRecord) {
      router.replace(`${BASE_PATH}/transaksi`);
    } else if (canConfig) {
      router.replace(`${BASE_PATH}/pengaturan`);
    }
  }, [canView, canRecord, canConfig, router]);

  const canAccessAnggota = hasAnyPermission(permissions, [
    "anggota.view.all",
    "anggota.manage",
    "anggota.keluarkan",
  ]);

  return (
    <div className="space-y-6">
      <SimpananTabs basePath={BASE_PATH} permissions={permissions} />
      <SimpananTagihanWorkspace
        idKoperasi={idKoperasi}
        permissions={permissions}
        basePath={BASE_PATH}
        anggotaHrefPrefix={
          canAccessAnggota ? "/dashboard/anggota/tugas/anggota" : null
        }
      />
    </div>
  );
}

export default function AnggotaTugasSimpananPage() {
  return (
    <TugasAnggotaGuard slug="simpanan">
      {({ accessToken, idKoperasi, permissions }) =>
        accessToken ? (
          <SimpananLandingContent
            idKoperasi={idKoperasi}
            permissions={permissions}
          />
        ) : null
      }
    </TugasAnggotaGuard>
  );
}
