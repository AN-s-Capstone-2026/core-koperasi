"use client";

import { useEffect, useState } from "react";
import PengurusShell from "../_components/PengurusShell";
import {
  AlertBox,
  BukanPengurusCard,
  FullPageSpinner,
  InlineSpinner,
} from "../_components/PengurusStates";
import { usePengurusSession } from "../_hooks/usePengurusSession";
import { fetchKatalogPermissions } from "@/lib/hak-akses";
import type { PermissionCatalogItem } from "@/types/hak-akses";
import { TabJabatan } from "./_components/TabJabatan";
import { TabJenisAnggota } from "./_components/TabJenisAnggota";
import { TabKatalogPermission } from "./_components/TabKatalogPermission";
import { TabPengelola } from "./_components/TabPengelola";
import { TabUserIstimewa } from "./_components/TabUserIstimewa";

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

export default function PengurusHakAksesPage() {
  const session = usePengurusSession();
  const [activeTab, setActiveTab] = useState<HakAksesTabId>("jabatan");
  const [accessToken, setAccessToken] = useState<string>("");
  const [catalog, setCatalog] = useState<PermissionCatalogItem[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const permissions = session.user?.permissions;
  const hasPermsList = Array.isArray(permissions);
  const canViewHakAkses =
    !hasPermsList || permissions.includes("hak_akses.view");
  const canManageHakAkses =
    !hasPermsList || permissions.includes("hak_akses.manage");
  const canManageJenisAnggota =
    !hasPermsList || permissions.includes("jenis_anggota.manage");

  useEffect(() => {
    if (session.loading || !session.koperasiAktif || !canViewHakAkses) return;
    const token =
      typeof window !== "undefined"
        ? localStorage.getItem("access_token") ?? ""
        : "";
    if (!token) return;

    let active = true;
    async function loadCatalog() {
      const res = await fetchKatalogPermissions(token);
      if (!active) return;

      setAccessToken(token);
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
  }, [session.loading, session.koperasiAktif, canViewHakAkses]);

  if (session.loading) {
    return <FullPageSpinner />;
  }

  const activeTabInfo = TABS.find((t) => t.id === activeTab);

  return (
    <PengurusShell
      session={session}
      activeId="hak-akses"
      title="Manajemen Hak Akses (RBAC)"
      subtitle="Atur izin jabatan struktural, pengelola, jenis anggota, serta delegasi khusus"
      topbarBadge={
        canManageHakAkses
          ? "Kelola Penuh"
          : canViewHakAkses
            ? "Mode Lihat"
            : "Terbatas"
      }
    >
      {!session.koperasiAktif ? (
        <BukanPengurusCard
          judul="Konteks Pengurus Tidak Tersedia"
          deskripsi="Halaman manajemen hak akses memerlukan jabatan pengurus yang berstatus Aktif pada koperasi."
          tautanLabel="Kembali ke Ringkasan Pengurus"
          tautanHref="/dashboard/pengurus"
        />
      ) : !canViewHakAkses ? (
        <AlertBox tone="error">
          Anda tidak memiliki permission <code>hak_akses.view</code> untuk
          mengakses manajemen hak akses koperasi. Hubungi pengurus berwenang
          bila Anda memerlukan akses ini.
        </AlertBox>
      ) : (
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
      )}
    </PengurusShell>
  );
}
