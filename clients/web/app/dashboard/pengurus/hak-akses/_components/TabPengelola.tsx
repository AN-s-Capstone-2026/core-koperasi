"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertBox } from "@/app/dashboard/pengurus/_components/PengurusStates";
import {
  assignHakAksesPengelola,
  fetchHakAksesPengelola,
  fetchPengelolaAktifDropdown,
  revokeHakAksesPengelola,
} from "@/lib/hak-akses";
import type {
  HakAksesPengelolaItem,
  PengelolaDropdownItem,
  PermissionCatalogItem,
} from "@/types/hak-akses";
import { PermissionAssignmentPanel } from "./PermissionAssignmentPanel";

interface TabPengelolaProps {
  accessToken: string;
  idKoperasi: number;
  catalog: PermissionCatalogItem[];
  canManage: boolean;
}

export function TabPengelola({
  accessToken,
  idKoperasi,
  catalog,
  canManage,
}: TabPengelolaProps) {
  const [pengelolaList, setPengelolaList] = useState<PengelolaDropdownItem[]>(
    [],
  );
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [selectedKaryawanId, setSelectedKaryawanId] = useState<number | null>(
    null,
  );
  const [manualIdInput, setManualIdInput] = useState("");
  const [assignedItems, setAssignedItems] = useState<HakAksesPengelolaItem[]>(
    [],
  );
  const [loadingAssigned, setLoadingAssigned] = useState(false);
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "error" | "info";
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    async function loadPengelola() {
      setLoadingList(true);
      setListError(null);
      const res = await fetchPengelolaAktifDropdown(accessToken, idKoperasi);
      if (!active) return;

      if (!res.success) {
        setListError(
          res.status === 403
            ? "Akun Anda tidak memiliki izin pengelola.view.all untuk memuat daftar karyawan otomatis. Anda tetap dapat memasukkan ID Karyawan secara manual."
            : res.message,
        );
        setPengelolaList([]);
      } else {
        setPengelolaList(res.data);
        if (res.data.length > 0) {
          setSelectedKaryawanId(res.data[0].id_karyawan);
        }
      }
      setLoadingList(false);
    }
    void loadPengelola();
    return () => {
      active = false;
    };
  }, [accessToken, idKoperasi]);

  const loadAssigned = useCallback(
    async (idKaryawan: number) => {
      const res = await fetchHakAksesPengelola(accessToken, idKaryawan);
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
    if (!selectedKaryawanId || selectedKaryawanId <= 0) return;
    let active = true;
    async function run() {
      const res = await fetchHakAksesPengelola(
        accessToken,
        selectedKaryawanId as number,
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
  }, [selectedKaryawanId, accessToken]);

  function selectKaryawan(idKaryawan: number) {
    setFeedback(null);
    setLoadingAssigned(true);
    setSelectedKaryawanId(idKaryawan);
  }

  const selectedPengelola = useMemo(
    () =>
      pengelolaList.find((p) => p.id_karyawan === selectedKaryawanId) ?? null,
    [pengelolaList, selectedKaryawanId],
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
    if (!selectedKaryawanId || !canManage) return;
    setBusyCode(kodePermission);
    setFeedback(null);

    const res = currentlyAssigned
      ? await revokeHakAksesPengelola(
          accessToken,
          selectedKaryawanId,
          kodePermission,
        )
      : await assignHakAksesPengelola(
          accessToken,
          selectedKaryawanId,
          kodePermission,
        );

    if (!res.success) {
      setFeedback({ tone: "error", text: res.message });
    } else {
      await loadAssigned(selectedKaryawanId);
    }

    setBusyCode(null);
  }

  function handleApplyManualId(e: React.FormEvent) {
    e.preventDefault();
    const parsed = Number.parseInt(manualIdInput.trim(), 10);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setFeedback({
        tone: "error",
        text: "Masukkan ID Karyawan berupa bilangan bulat positif.",
      });
      return;
    }
    selectKaryawan(parsed);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Pilih Pengelola / Karyawan
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Atur permission operasional khusus untuk karyawan atau staf
            pengelola koperasi.
          </p>
        </div>

        {loadingList ? (
          <p className="text-xs text-slate-500">
            Memuat daftar pengelola aktif...
          </p>
        ) : pengelolaList.length > 0 ? (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <select
              value={selectedKaryawanId ?? ""}
              onChange={(e) => selectKaryawan(Number(e.target.value))}
              className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-slate-400 focus:outline-none"
            >
              {pengelolaList.map((p) => (
                <option key={p.id_karyawan} value={p.id_karyawan}>
                  {p.nama} — NIP {p.nip} ({p.posisi_fungsional})
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="space-y-3">
            {listError ? (
              <AlertBox tone="info">{listError}</AlertBox>
            ) : (
              <AlertBox tone="info">
                Belum ada pengelola berstatus Aktif pada koperasi ini. Anda
                tetap dapat memuat data dengan ID Karyawan secara manual di
                bawah ini.
              </AlertBox>
            )}
          </div>
        )}

        <form
          onSubmit={handleApplyManualId}
          className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3"
        >
          <label
            htmlFor="manual-karyawan-id"
            className="text-xs text-slate-600"
          >
            Atau cari langsung ID Karyawan:
          </label>
          <input
            id="manual-karyawan-id"
            type="number"
            min={1}
            value={manualIdInput}
            onChange={(e) => setManualIdInput(e.target.value)}
            placeholder="Contoh: 1"
            className="w-32 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition"
          >
            Muat ID
          </button>
        </form>
      </div>

      {feedback ? (
        <AlertBox tone={feedback.tone}>{feedback.text}</AlertBox>
      ) : null}

      {selectedKaryawanId ? (
        <PermissionAssignmentPanel
          targetTitle={
            selectedPengelola
              ? `Hak Akses Pengelola: ${selectedPengelola.nama}`
              : `Hak Akses Pengelola #${selectedKaryawanId}`
          }
          targetSubtitle={
            selectedPengelola
              ? `NIP ${selectedPengelola.nip} • ${selectedPengelola.posisi_fungsional}`
              : `ID Karyawan #${selectedKaryawanId}`
          }
          catalog={catalog}
          assignedCodes={assignedCodes}
          assignedDates={assignedDates}
          loadingAssigned={loadingAssigned}
          busyCode={busyCode}
          canManage={canManage}
          readOnlyNotice="Anda memerlukan permission hak_akses.manage untuk menambah atau mencabut hak akses pengelola."
          onToggle={handleToggle}
        />
      ) : null}
    </div>
  );
}
