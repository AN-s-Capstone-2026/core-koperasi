"use client";

import { useEffect, useState } from "react";
import {
  AlertBox,
  InlineSpinner,
} from "@/app/dashboard/pengurus/_components/PengurusStates";
import { TabJabatan } from "@/app/dashboard/pengurus/hak-akses/_components/TabJabatan";
import { TabJenisAnggota } from "@/app/dashboard/pengurus/hak-akses/_components/TabJenisAnggota";
import { TabKatalogPermission } from "@/app/dashboard/pengurus/hak-akses/_components/TabKatalogPermission";
import { TabPengelola } from "@/app/dashboard/pengurus/hak-akses/_components/TabPengelola";
import { TabUserIstimewa } from "@/app/dashboard/pengurus/hak-akses/_components/TabUserIstimewa";
import { fetchKatalogPermissions } from "@/lib/hak-akses";
import type { PermissionCatalogItem } from "@/types/hak-akses";

type HakAksesTabId =
  | "jabatan"
  | "pengelola"
  | "jenis-anggota"
  | "user-istimewa"
  | "katalog";

const TABS: Array<{ id: HakAksesTabId; label: string; deskripsi: string }> = [
  {
    id: "jabatan",
    label: "Jabatan Struktural",
    deskripsi: "Hak akses bawaan per jabatan pengurus",
  },
  {
    id: "pengelola",
    label: "Pengelola / Karyawan",
    deskripsi: "Hak akses operasional staf pengelola",
  },
  {
    id: "jenis-anggota",
    label: "Jenis Anggota",
    deskripsi: "Permission per kategori keanggotaan",
  },
  {
    id: "user-istimewa",
    label: "User Istimewa & Delegasi",
    deskripsi: "Delegasi sementara, override, dan exception",
  },
  {
    id: "katalog",
    label: "Katalog Permission",
    deskripsi: "Referensi semua permission sistem",
  },
];

interface HakAksesWorkspaceProps {
  accessToken: string;
  permissions?: readonly string[];
}

export function HakAksesWorkspace({
  accessToken,
  permissions,
}: HakAksesWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<HakAksesTabId>("jabatan");
  const [catalog, setCatalog] = useState<PermissionCatalogItem[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const hasPermsList = Array.isArray(permissions);
  const canViewHakAkses =
    !hasPermsList || permissions.includes("hak_akses.view");
  const canManageHakAkses =
    !hasPermsList || permissions.includes("hak_akses.manage");
  const canManageJenisAnggota =
    !hasPermsList || permissions.includes("jenis_anggota.manage");

  useEffect(() => {
    if (!accessToken || !canViewHakAkses) return;
    let active = true;

    async function loadCatalog() {
      const res = await fetchKatalogPermissions(accessToken);
      if (!active) return;

      if (!res.success) {
        setCatalogError(res.message);
        setCatalog([]);
      } else {
        setCatalogError(null);
        setCatalog(res.data);
      }
      setLoadingCatalog(false);
    }

    void loadCatalog();
    return () => {
      active = false;
    };
  }, [accessToken, canViewHakAkses]);

  if (!canViewHakAkses) {
    return (
      <AlertBox tone="error">
        Anda tidak memiliki permission <code>hak_akses.view</code> untuk
        mengakses manajemen hak akses koperasi. Hubungi pengurus berwenang
        bila Anda memerlukan akses ini.
      </AlertBox>
    );
  }

  const activeTabInfo = TABS.find((t) => t.id === activeTab);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-2 shadow-xs">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-1.5">
          {TABS.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-lg px-3 py-2.5 text-left transition ${
                  selected
                    ? "bg-slate-900 text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <div className="text-xs font-semibold">{tab.label}</div>
                <div
                  className={`mt-0.5 text-[11px] line-clamp-1 ${
                    selected ? "text-slate-300" : "text-slate-400"
                  }`}
                >
                  {tab.deskripsi}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {activeTabInfo ? (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-500">
          <span>{activeTabInfo.deskripsi}</span>
          <span className="font-mono text-[11px] text-slate-400">
            {catalog.length} permission terdaftar
          </span>
        </div>
      ) : null}

      {loadingCatalog ? (
        <InlineSpinner label="Memuat katalog permission sistem..." />
      ) : catalogError ? (
        <AlertBox tone="error">{catalogError}</AlertBox>
      ) : (
        <>
          {activeTab === "jabatan" ? (
            <TabJabatan
              accessToken={accessToken}
              catalog={catalog}
              canManage={canManageHakAkses}
            />
          ) : null}

          {activeTab === "pengelola" ? (
            <TabPengelola
              accessToken={accessToken}
              catalog={catalog}
              canManage={canManageHakAkses}
            />
          ) : null}

          {activeTab === "jenis-anggota" ? (
            <TabJenisAnggota
              accessToken={accessToken}
              catalog={catalog}
              canManageJenisAnggota={canManageJenisAnggota}
            />
          ) : null}

          {activeTab === "user-istimewa" ? (
            <TabUserIstimewa
              accessToken={accessToken}
              catalog={catalog}
              canManage={canManageHakAkses}
            />
          ) : null}

          {activeTab === "katalog" ? (
            <TabKatalogPermission catalog={catalog} />
          ) : null}
        </>
      )}
    </div>
  );
}
