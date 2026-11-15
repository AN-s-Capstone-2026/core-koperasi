"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertBox } from "@/app/dashboard/pengurus/_components/PengurusStates";
import {
  assignHakAksesJabatan,
  fetchHakAksesJabatan,
  revokeHakAksesJabatan,
} from "@/lib/hak-akses";
import { fetchStrukturalKoperasi } from "@/lib/koperasi";
import type {
  HakAksesJabatanItem,
  PermissionCatalogItem,
} from "@/types/hak-akses";
import type { StrukturalItem } from "@/types/koperasi";
import { PermissionAssignmentPanel } from "./PermissionAssignmentPanel";

interface TabJabatanProps {
  accessToken: string;
  catalog: PermissionCatalogItem[];
  canManage: boolean;
}

export function TabJabatan({
  accessToken,
  catalog,
  canManage,
}: TabJabatanProps) {
  const [strukturalList, setStrukturalList] = useState<StrukturalItem[]>([]);
  const [loadingStruktural, setLoadingStruktural] = useState(true);
  const [selectedJabatanId, setSelectedJabatanId] = useState<number | null>(
    null,
  );
  const [assignedItems, setAssignedItems] = useState<HakAksesJabatanItem[]>([]);
  const [loadingAssigned, setLoadingAssigned] = useState(false);
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "error" | "info";
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    async function loadStruktural() {
      setLoadingStruktural(true);
      const list = await fetchStrukturalKoperasi();
      if (!active) return;
      setStrukturalList(list);
      const firstAktif =
        list.find((item) => item.status === "Aktif") ?? list[0] ?? null;
      setSelectedJabatanId(firstAktif ? firstAktif.id_jabatan : null);
      setLoadingStruktural(false);
    }
    void loadStruktural();
    return () => {
      active = false;
    };
  }, []);

  const loadAssigned = useCallback(
    async (idJabatan: number) => {
      const res = await fetchHakAksesJabatan(accessToken, idJabatan);
      if (!res.success) {
        setFeedback({ tone: "error", text: res.message });
        setAssignedItems([]);
      } else {
        setFeedback(null);
        setAssignedItems(res.data);
      }
      setLoadingAssigned(false);
    },
    [accessToken],
  );

  useEffect(() => {
    if (!selectedJabatanId) return;
    let active = true;
    async function run() {
      const res = await fetchHakAksesJabatan(
        accessToken,
        selectedJabatanId as number,
      );
      if (!active) return;
      if (!res.success) {
        setFeedback({ tone: "error", text: res.message });
        setAssignedItems([]);
      } else {
        setFeedback(null);
        setAssignedItems(res.data);
      }
      setLoadingAssigned(false);
    }
    void run();
    return () => {
      active = false;
    };
  }, [selectedJabatanId, accessToken]);

  function selectJabatan(idJabatan: number) {
    setFeedback(null);
    setLoadingAssigned(true);
    setSelectedJabatanId(idJabatan);
  }

  const selectedJabatan = useMemo(
    () =>
      strukturalList.find((j) => j.id_jabatan === selectedJabatanId) ?? null,
    [strukturalList, selectedJabatanId],
  );

  const assignedCodes = useMemo(
    () => new Set(assignedItems.map((i) => i.kode_permission)),
    [assignedItems],
  );

  const assignedDates = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of assignedItems) {
      map.set(item.kode_permission, item.tanggal_ditetapkan);
    }
    return map;
  }, [assignedItems]);

  async function handleToggle(
    kodePermission: string,
    currentlyAssigned: boolean,
  ) {
    if (!selectedJabatanId || !canManage) return;
    setBusyCode(kodePermission);
    setFeedback(null);

    const res = currentlyAssigned
      ? await revokeHakAksesJabatan(
          accessToken,
          selectedJabatanId,
          kodePermission,
        )
      : await assignHakAksesJabatan(
          accessToken,
          selectedJabatanId,
          kodePermission,
        );

    if (!res.success) {
      setFeedback({ tone: "error", text: res.message });
    } else {
      await loadAssigned(selectedJabatanId);
    }

    setBusyCode(null);
  }

  if (loadingStruktural) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
        Memuat daftar jabatan struktural koperasi...
      </div>
    );
  }

  if (strukturalList.length === 0) {
    return (
      <AlertBox tone="info">
        Belum ada data jabatan struktural pada koperasi (`GET /struktural`
        kosong). Tambahkan struktur organisasi terlebih dahulu sebelum mengatur
        hak akses jabatan.
      </AlertBox>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Pilih Jabatan Struktural
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Permission yang ditetapkan pada jabatan otomatis dimiliki oleh
              pengurus yang menjabat pada periode aktif.
            </p>
          </div>
          <select
            value={selectedJabatanId ?? ""}
            onChange={(e) => selectJabatan(Number(e.target.value))}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-slate-400 focus:outline-none sm:min-w-[260px]"
          >
            {strukturalList.map((j) => (
              <option key={j.id_jabatan} value={j.id_jabatan}>
                {j.nama_jabatan} ({j.status})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          {strukturalList.map((j) => {
            const active = j.id_jabatan === selectedJabatanId;
            return (
              <button
                key={j.id_jabatan}
                type="button"
                onClick={() => selectJabatan(j.id_jabatan)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {j.nama_jabatan}
                {j.status !== "Aktif" ? ` (${j.status})` : ""}
              </button>
            );
          })}
        </div>

        {selectedJabatan && selectedJabatan.status !== "Aktif" ? (
          <AlertBox tone="info">
            Jabatan <strong>{selectedJabatan.nama_jabatan}</strong> berstatus{" "}
            <strong>{selectedJabatan.status}</strong>. Backend hanya
            mengizinkan penetapan hak akses baru pada jabatan struktural yang
            berstatus Aktif.
          </AlertBox>
        ) : null}
      </div>

      {feedback ? (
        <AlertBox tone={feedback.tone}>{feedback.text}</AlertBox>
      ) : null}

      {selectedJabatan ? (
        <PermissionAssignmentPanel
          targetTitle={`Hak Akses Jabatan: ${selectedJabatan.nama_jabatan}`}
          targetSubtitle={`ID Jabatan #${selectedJabatan.id_jabatan} • Status struktural: ${selectedJabatan.status}`}
          catalog={catalog}
          assignedCodes={assignedCodes}
          assignedDates={assignedDates}
          loadingAssigned={loadingAssigned}
          busyCode={busyCode}
          canManage={canManage}
          readOnlyNotice="Anda memiliki izin melihat hak akses (hak_akses.view), tetapi memerlukan permission hak_akses.manage untuk menambah atau mencabut permission jabatan."
          onToggle={handleToggle}
        />
      ) : null}
    </div>
  );
}
