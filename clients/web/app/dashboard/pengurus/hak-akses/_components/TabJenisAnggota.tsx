"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertBox } from "@/app/dashboard/pengurus/_components/PengurusStates";
import { fetchOpsiJenisAnggota } from "@/lib/anggota";
import {
  assignHakAksesJenisAnggota,
  fetchHakAksesJenisAnggota,
  revokeHakAksesJenisAnggota,
} from "@/lib/hak-akses";
import type { OpsiJenisAnggota } from "@/types/anggota";
import type { PermissionCatalogItem } from "@/types/hak-akses";
import { PermissionAssignmentPanel } from "./PermissionAssignmentPanel";

interface TabJenisAnggotaProps {
  accessToken: string;
  idKoperasi: number;
  catalog: PermissionCatalogItem[];
  canManageJenisAnggota: boolean;
}

export function TabJenisAnggota({
  accessToken,
  idKoperasi,
  catalog,
  canManageJenisAnggota,
}: TabJenisAnggotaProps) {
  const [jenisList, setJenisList] = useState<OpsiJenisAnggota[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [selectedJenisId, setSelectedJenisId] = useState<number | null>(null);
  const [assignedList, setAssignedList] = useState<PermissionCatalogItem[]>([]);
  const [loadingAssigned, setLoadingAssigned] = useState(false);
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "error" | "info";
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    async function loadJenis() {
      setLoadingList(true);
      const res = await fetchOpsiJenisAnggota(accessToken, idKoperasi);
      if (!active) return;
      if (res.success && Array.isArray(res.data)) {
        setJenisList(res.data);
        if (res.data.length > 0) {
          setSelectedJenisId(res.data[0].id_jenis_anggota);
        }
      } else {
        setJenisList([]);
      }
      setLoadingList(false);
    }
    void loadJenis();
    return () => {
      active = false;
    };
  }, [accessToken, idKoperasi]);

  const loadAssigned = useCallback(
    async (idJenis: number) => {
      const res = await fetchHakAksesJenisAnggota(accessToken, idJenis);
      if (!res.success) {
        setFeedback({ tone: "error", text: res.message });
        setAssignedList([]);
      } else {
        setFeedback(null);
        setAssignedList(res.data);
      }
      setLoadingAssigned(false);
    },
    [accessToken],
  );

  useEffect(() => {
    if (!selectedJenisId) return;
    let active = true;
    async function run() {
      const res = await fetchHakAksesJenisAnggota(
        accessToken,
        selectedJenisId as number,
      );
      if (!active) return;
      if (!res.success) {
        setFeedback({ tone: "error", text: res.message });
        setAssignedList([]);
      } else {
        setFeedback(null);
        setAssignedList(res.data);
      }
      setLoadingAssigned(false);
    }
    void run();
    return () => {
      active = false;
    };
  }, [selectedJenisId, accessToken]);

  function selectJenis(idJenis: number) {
    setFeedback(null);
    setLoadingAssigned(true);
    setSelectedJenisId(idJenis);
  }

  const selectedJenis = useMemo(
    () =>
      jenisList.find((item) => item.id_jenis_anggota === selectedJenisId) ??
      null,
    [jenisList, selectedJenisId],
  );

  const assignedCodes = useMemo(
    () => new Set(assignedList.map((i) => i.kode_permission)),
    [assignedList],
  );

  async function handleToggle(
    kodePermission: string,
    currentlyAssigned: boolean,
  ) {
    if (!selectedJenisId || !canManageJenisAnggota) return;
    setBusyCode(kodePermission);
    setFeedback(null);

    const res = currentlyAssigned
      ? await revokeHakAksesJenisAnggota(
          accessToken,
          selectedJenisId,
          kodePermission,
        )
      : await assignHakAksesJenisAnggota(
          accessToken,
          selectedJenisId,
          kodePermission,
        );

    if (!res.success) {
      setFeedback({ tone: "error", text: res.message });
    } else {
      await loadAssigned(selectedJenisId);
    }

    setBusyCode(null);
  }

  if (loadingList) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
        Memuat daftar jenis keanggotaan...
      </div>
    );
  }

  if (jenisList.length === 0) {
    return (
      <AlertBox tone="info">
        Belum ada jenis anggota aktif yang terdaftar di koperasi.
      </AlertBox>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Pilih Jenis Keanggotaan
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Permission bawaan pada jenis anggota berlaku bagi setiap anggota
            aktif dengan kategori keanggotaan tersebut. Hanya permission bertanda{" "}
            <strong className="text-emerald-700">Tugas Anggota</strong> yang
            membuka menu tambahan di Dashboard Anggota; izin bertanda{" "}
            <strong className="text-amber-700">Pengelola Unit</strong> hanya
            berlaku bagi akun yang didaftarkan sebagai Pengelola Unit Usaha.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {jenisList.map((item) => {
            const active = item.id_jenis_anggota === selectedJenisId;
            return (
              <button
                key={item.id_jenis_anggota}
                type="button"
                onClick={() => selectJenis(item.id_jenis_anggota)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {item.nama_jenis}
              </button>
            );
          })}
        </div>
      </div>

      {feedback ? (
        <AlertBox tone={feedback.tone}>{feedback.text}</AlertBox>
      ) : null}

      {selectedJenis ? (
        <PermissionAssignmentPanel
          targetTitle={`Permission Bawaan: ${selectedJenis.nama_jenis}`}
          targetSubtitle={`ID Jenis Anggota #${selectedJenis.id_jenis_anggota}`}
          catalog={catalog}
          assignedCodes={assignedCodes}
          loadingAssigned={loadingAssigned}
          busyCode={busyCode}
          canManage={canManageJenisAnggota}
          readOnlyNotice="Mengubah permission jenis anggota membutuhkan izin jenis_anggota.manage (terpisah dari hak_akses.manage)."
          onToggle={handleToggle}
        />
      ) : null}
    </div>
  );
}
