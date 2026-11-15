"use client";

import { useCallback, useEffect, useState } from "react";
import PengurusShell from "../_components/PengurusShell";
import {
  AlertBox,
  BukanPengurusCard,
  FullPageSpinner,
  InlineSpinner,
} from "../_components/PengurusStates";
import { usePengurusSession } from "../_hooks/usePengurusSession";
import {
  fetchKatalogJabatan,
  fetchStrukturalOrganisasi,
} from "@/lib/organisasi";
import type {
  JabatanKatalogItem,
  StrukturalOrganisasiItem,
} from "@/types/organisasi";
import { TabJabatanAnggota } from "./_components/TabJabatanAnggota";
import { TabJenisAnggota } from "./_components/TabJenisAnggota";
import { TabStrukturOrganisasi } from "./_components/TabStrukturOrganisasi";
import { TabUnitKerja } from "./_components/TabUnitKerja";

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

export default function PengurusOrganisasiPage() {
  const session = usePengurusSession();
  const [activeTab, setActiveTab] = useState<OrganisasiTabId>("struktur");
  const [accessToken, setAccessToken] = useState<string>("");

  const [katalogJabatan, setKatalogJabatan] = useState<JabatanKatalogItem[]>(
    [],
  );
  const [struktural, setStruktural] = useState<StrukturalOrganisasiItem[]>([]);
  const [loadingBase, setLoadingBase] = useState(true);
  const [baseError, setBaseError] = useState<string | null>(null);

  const permissions = session.user?.permissions;
  const hasPermsList = Array.isArray(permissions);
  const canManageStruktural =
    !hasPermsList || permissions.includes("struktural.manage");
  const canAssignJabatan =
    !hasPermsList || permissions.includes("jabatan_anggota.assign");
  const canManageJenisAnggota =
    !hasPermsList || permissions.includes("jenis_anggota.manage");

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
    if (session.loading || !session.koperasiAktif) return;
    const token =
      typeof window !== "undefined"
        ? localStorage.getItem("access_token") ?? ""
        : "";
    if (!token) return;

    let active = true;
    async function init() {
      const [katalogRes, strukturalRes] = await Promise.all([
        fetchKatalogJabatan(),
        fetchStrukturalOrganisasi(),
      ]);
      if (!active) return;

      setAccessToken(token);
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
  }, [session.loading, session.koperasiAktif]);

  if (session.loading) {
    return <FullPageSpinner />;
  }

  const activeTabInfo = TABS.find((t) => t.id === activeTab);

  return (
    <PengurusShell
      session={session}
      activeId="organisasi"
      title="Struktur Organisasi, Jenis Anggota & Unit"
      subtitle="Pengaturan jabatan struktural, penugasan pengurus, kategori keanggotaan, dan unit kerja"
      topbarBadge={
        canManageStruktural || canAssignJabatan || canManageJenisAnggota
          ? "Kelola Organisasi"
          : "Mode Lihat"
      }
    >
      {!session.koperasiAktif ? (
        <BukanPengurusCard
          judul="Konteks Pengurus Tidak Tersedia"
          deskripsi="Halaman pengelolaan organisasi memerlukan jabatan pengurus yang berstatus Aktif pada koperasi."
          tautanLabel="Kembali ke Ringkasan Pengurus"
          tautanHref="/dashboard/pengurus"
        />
      ) : (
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
                {struktural.length} jabatan di struktur •{" "}
                {katalogJabatan.length} katalog jabatan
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
                />
              ) : null}

              {activeTab === "unit-kerja" ? (
                <TabUnitKerja accessToken={accessToken} />
              ) : null}
            </>
          )}
        </div>
      )}
    </PengurusShell>
  );
}
