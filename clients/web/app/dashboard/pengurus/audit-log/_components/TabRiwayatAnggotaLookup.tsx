"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AlertBox } from "@/app/dashboard/pengurus/_components/PengurusStates";
import { RiwayatKeputusanList } from "@/app/dashboard/pengurus/_components/RiwayatKeputusanList";
import { fetchRiwayatAnggota } from "@/lib/audit-keputusan";
import { fetchAnggotaAktifDropdown } from "@/lib/organisasi";
import type { AnggotaHistoryItem } from "@/types/audit-keputusan";
import type { AnggotaDropdownItem } from "@/types/organisasi";

interface TabRiwayatAnggotaLookupProps {
  accessToken: string;
  idKoperasi: number;
  anggotaHrefPrefix?: string;
}

export function TabRiwayatAnggotaLookup({
  accessToken,
  idKoperasi,
  anggotaHrefPrefix = "/dashboard/pengurus/anggota",
}: TabRiwayatAnggotaLookupProps) {
  const [anggotaList, setAnggotaList] = useState<AnggotaDropdownItem[]>([]);
  const [listRestricted, setListRestricted] = useState(false);
  const [selectedAnggotaId, setSelectedAnggotaId] = useState<number | null>(
    null,
  );
  const [manualIdInput, setManualIdInput] = useState("");

  const [history, setHistory] = useState<AnggotaHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadAnggota() {
      const res = await fetchAnggotaAktifDropdown(accessToken, idKoperasi);
      if (!active) return;
      if (!res.success) {
        setListRestricted(true);
        setAnggotaList([]);
      } else {
        setListRestricted(false);
        setAnggotaList(res.data);
        if (res.data.length > 0) {
          setSelectedAnggotaId(res.data[0].id_anggota);
        }
      }
    }
    void loadAnggota();
    return () => {
      active = false;
    };
  }, [accessToken, idKoperasi]);

  const reloadHistory = useCallback(
    async (idAnggota: number) => {
      const res = await fetchRiwayatAnggota(accessToken, idAnggota);
      if (!res.success) {
        setHistoryError(res.message);
        setHistory([]);
      } else {
        setHistoryError(null);
        setHistory(res.data);
      }
      setLoadingHistory(false);
    },
    [accessToken],
  );

  useEffect(() => {
    if (!selectedAnggotaId || selectedAnggotaId <= 0) return;
    let active = true;
    async function run() {
      const res = await fetchRiwayatAnggota(
        accessToken,
        selectedAnggotaId as number,
      );
      if (!active) return;
      if (!res.success) {
        setHistoryError(res.message);
        setHistory([]);
      } else {
        setHistoryError(null);
        setHistory(res.data);
      }
      setLoadingHistory(false);
    }
    void run();
    return () => {
      active = false;
    };
  }, [selectedAnggotaId, accessToken]);

  function selectAnggota(id: number) {
    setHistoryError(null);
    setLoadingHistory(true);
    setSelectedAnggotaId(id);
  }

  function handleApplyManual(e: React.FormEvent) {
    e.preventDefault();
    const parsed = Number.parseInt(manualIdInput.trim(), 10);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setHistoryError("Masukkan ID Anggota berupa bilangan bulat positif.");
      return;
    }
    selectAnggota(parsed);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Jejak Keputusan &amp; Riwayat per Anggota
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Lihat gabungan log audit dan catatan keputusan resmi (pengangkatan,
              pencopotan jabatan, dan pemberhentian keanggotaan).
            </p>
          </div>
          {selectedAnggotaId ? (
            <Link
              href={`${anggotaHrefPrefix}/${selectedAnggotaId}`}
              className="self-start sm:self-auto rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
            >
              Buka Detail Anggota #{selectedAnggotaId} →
            </Link>
          ) : null}
        </div>

        {anggotaList.length > 0 ? (
          <select
            value={selectedAnggotaId ?? ""}
            onChange={(e) => selectAnggota(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
          >
            {anggotaList.map((a) => (
              <option key={a.id_anggota} value={a.id_anggota}>
                {a.no_anggota} — {a.nama} ({a.nama_jenis})
              </option>
            ))}
          </select>
        ) : listRestricted ? (
          <AlertBox tone="info">
            Dropdown daftar anggota membutuhkan izin{" "}
            <code>anggota.view.all</code>. Anda tetap dapat memasukkan ID
            Anggota di bawah ini.
          </AlertBox>
        ) : null}

        <form
          onSubmit={handleApplyManual}
          className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3"
        >
          <label
            htmlFor="lookup-riwayat-anggota"
            className="text-xs text-slate-600"
          >
            Cari langsung ID Anggota (termasuk anggota keluar):
          </label>
          <input
            id="lookup-riwayat-anggota"
            type="number"
            min={1}
            value={manualIdInput}
            onChange={(e) => setManualIdInput(e.target.value)}
            placeholder="Contoh: 1"
            className="w-32 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900"
          />
          <button
            type="submit"
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            Muat Riwayat
          </button>
        </form>
      </div>

      {selectedAnggotaId ? (
        <RiwayatKeputusanList
          items={history}
          loading={loadingHistory}
          error={historyError}
          onRefresh={() => {
            setLoadingHistory(true);
            void reloadHistory(selectedAnggotaId);
          }}
        />
      ) : null}
    </div>
  );
}
