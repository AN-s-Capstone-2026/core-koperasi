"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertBox,
  InlineSpinner,
} from "@/app/dashboard/pengurus/_components/PengurusStates";
import { TabJabatanAnggota } from "@/app/dashboard/pengurus/organisasi/_components/TabJabatanAnggota";
import { TabJenisAnggota } from "@/app/dashboard/pengurus/organisasi/_components/TabJenisAnggota";
import { TabStrukturOrganisasi } from "@/app/dashboard/pengurus/organisasi/_components/TabStrukturOrganisasi";
import { TabUnitKerja } from "@/app/dashboard/pengurus/organisasi/_components/TabUnitKerja";
import {
  fetchKatalogJabatan,
  fetchStrukturalOrganisasi,
} from "@/lib/organisasi";
import type {
  JabatanKatalogItem,
  StrukturalOrganisasiItem,
} from "@/types/organisasi";

type OrganisasiTabId =
  | "struktur"
  | "jabatan-anggota"
  | "jenis-anggota"
  | "unit-kerja";

const TABS: Array<{ id: OrganisasiTabId; label: string; deskripsi: string }> = [
  {
    id: "struktur",
    label: "Struktur Organisasi",
    deskripsi: "Kelola jabatan aktif & urutan struktur",
  },
  {
    id: "jabatan-anggota",
    label: "Jabatan Pengurus",
    deskripsi: "Angkat, perbarui, dan copot pengurus",
  },
  {
    id: "jenis-anggota",
    label: "Jenis Anggota",
    deskripsi: "Kategori dan urutan keanggotaan",
  },
  {
    id: "unit-kerja",
    label: "Unit Kerja",
    deskripsi: "Daftar unit penempatan aktif",
  },
];

interface OrganisasiWorkspaceProps {
  accessToken: string;
  permissions?: readonly string[];
  hakAksesHref?: string;
}

export function OrganisasiWorkspace({
  accessToken,
  permissions,
  hakAksesHref = "/dashboard/pengurus/hak-akses",
}: OrganisasiWorkspaceProps) {
  const hasPermsList = Array.isArray(permissions);
  const canManageStruktural =
    !hasPermsList || permissions.includes("struktural.manage");
  const canAssignJabatan =
    !hasPermsList || permissions.includes("jabatan_anggota.assign");
  const canManageJenisAnggota =
    !hasPermsList || permissions.includes("jenis_anggota.manage");

  const [activeTab, setActiveTab] = useState<OrganisasiTabId>(() => {
    if (canManageStruktural) return "struktur";
    if (canAssignJabatan) return "jabatan-anggota";
    if (canManageJenisAnggota) return "jenis-anggota";
    return "struktur";
  });

  const [katalogJabatan, setKatalogJabatan] = useState<JabatanKatalogItem[]>(
    [],
  );
  const [struktural, setStruktural] = useState<StrukturalOrganisasiItem[]>([]);
  const [loadingBase, setLoadingBase] = useState(true);
  const [baseError, setBaseError] = useState<string | null>(null);

  const reloadStrukturData = useCallback(async () => {
    const [katalogRes, strukturalRes] = await Promise.all([
      fetchKatalogJabatan(),
      fetchStrukturalOrganisasi(),
    ]);

    if (!katalogRes.success) {
      setBaseError(katalogRes.message);
    } else if (!strukturalRes.success) {
      setBaseError(strukturalRes.message);
    } else {
      setBaseError(null);
      setKatalogJabatan(katalogRes.data);
      setStruktural(strukturalRes.data);
    }
    setLoadingBase(false);
  }, []);

  useEffect(() => {
    if (!accessToken) return;
    let active = true;

    async function init() {
      const [katalogRes, strukturalRes] = await Promise.all([
        fetchKatalogJabatan(),
        fetchStrukturalOrganisasi(),
      ]);
      if (!active) return;

      if (!katalogRes.success) {
        setBaseError(katalogRes.message);
      } else if (!strukturalRes.success) {
        setBaseError(strukturalRes.message);
      } else {
        setBaseError(null);
        setKatalogJabatan(katalogRes.data);
        setStruktural(strukturalRes.data);
      }
      setLoadingBase(false);
    }

    void init();
    return () => {
      active = false;
    };
  }, [accessToken]);

  const activeTabInfo = TABS.find((t) => t.id === activeTab);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-2 shadow-xs">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-1.5">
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
            {struktural.length} jabatan di struktur • {katalogJabatan.length}{" "}
            katalog jabatan
          </span>
        </div>
      ) : null}

      {loadingBase ? (
        <InlineSpinner label="Memuat struktur organisasi koperasi..." />
      ) : baseError ? (
        <AlertBox tone="error">{baseError}</AlertBox>
      ) : (
        <>
          {activeTab === "struktur" ? (
            <TabStrukturOrganisasi
              accessToken={accessToken}
              canManageStruktural={canManageStruktural}
              struktural={struktural}
              katalogJabatan={katalogJabatan}
              onRefresh={reloadStrukturData}
            />
          ) : null}

          {activeTab === "jabatan-anggota" ? (
            <TabJabatanAnggota
              accessToken={accessToken}
              canAssignJabatan={canAssignJabatan}
              struktural={struktural}
            />
          ) : null}

          {activeTab === "jenis-anggota" ? (
            <TabJenisAnggota
              accessToken={accessToken}
              canManageJenisAnggota={canManageJenisAnggota}
              hakAksesHref={hakAksesHref}
            />
          ) : null}

          {activeTab === "unit-kerja" ? (
            <TabUnitKerja accessToken={accessToken} />
          ) : null}
        </>
      )}
    </div>
  );
}
