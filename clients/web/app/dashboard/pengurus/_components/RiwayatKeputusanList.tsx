"use client";

import { useMemo, useState } from "react";
import {
  AlertBox,
  InlineSpinner,
} from "@/app/dashboard/pengurus/_components/PengurusStates";
import {
  ekstrakPasanganDetail,
  filterRiwayatAnggota,
  formatLabelAksi,
} from "@/lib/audit-keputusan-helpers";
import type { AnggotaHistoryItem } from "@/types/audit-keputusan";

interface RiwayatKeputusanListProps {
  items: AnggotaHistoryItem[];
  loading: boolean;
  error: string | null;
  onRefresh?: () => void;
}

function formatWaktuLengkap(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function DetailDataTerstruktur({
  judul,
  data,
  hideValue,
}: {
  judul: string;
  data: unknown;
  hideValue?: string | null;
}) {
  const fields = ekstrakPasanganDetail(data).filter((field) => {
    if (
      hideValue &&
      field.key === "catatan" &&
      field.value.trim() === hideValue.trim()
    ) {
      return false;
    }
    return true;
  });

  if (fields.length === 0) return null;

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
        {judul}
      </p>
      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-xs">
        {fields.map((field) => {
          const isLong = field.value.length > 48 || field.key === "catatan" || field.key === "alasan" || field.key === "keterangan";
          const isStatus = field.key.toLowerCase() === "status";
          return (
            <div key={field.key} className={isLong ? "sm:col-span-2" : ""}>
              <dt className="text-[11px] font-medium text-slate-500">
                {field.label}
              </dt>
              <dd className="mt-0.5 text-slate-800 break-words">
                {isStatus ? (
                  <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                    {field.value}
                  </span>
                ) : (
                  <span className="font-medium">{field.value}</span>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

export function RiwayatKeputusanList({
  items,
  loading,
  error,
  onRefresh,
}: RiwayatKeputusanListProps) {
  const [filterTipe, setFilterTipe] = useState<"semua" | "keputusan" | "audit">(
    "semua",
  );

  const filtered = useMemo(
    () => filterRiwayatAnggota(items, filterTipe),
    [items, filterTipe],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs self-start">
          {(
            [
              { id: "semua", label: "Semua Jejak" },
              { id: "keputusan", label: "Keputusan" },
              { id: "audit", label: "Audit Log" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilterTipe(opt.id)}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                filterTipe === opt.id
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] font-mono text-slate-500">
            {filtered.length} entri
          </span>
          {onRefresh ? (
            <button
              type="button"
              onClick={onRefresh}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
            >
              Muat Ulang
            </button>
          ) : null}
        </div>
      </div>

      {loading ? (
        <InlineSpinner label="Memuat jejak riwayat dan keputusan..." />
      ) : error ? (
        <AlertBox tone="error">{error}</AlertBox>
      ) : filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/50 p-8 text-center text-xs text-slate-500">
          Belum ada catatan riwayat atau keputusan pada filter ini.
        </div>
      ) : (
        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white overflow-hidden">
          {filtered.map((item, idx) => {
            const isKeputusan = item.tipe.toLowerCase() === "keputusan";
            const hasLama = ekstrakPasanganDetail(item.data_lama).length > 0;
            const hasBaru = ekstrakPasanganDetail(item.data_baru).length > 0;

            return (
              <article
                key={`${item.tipe}-${item.aksi}-${item.timestamp}-${idx}`}
                className="p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                        isKeputusan
                          ? "border-amber-500 bg-amber-400 text-amber-950"
                          : "border-slate-300 bg-slate-200 text-slate-800"
                      }`}
                    >
                      {isKeputusan ? "Keputusan" : "Audit"}
                    </span>
                    <span className="text-xs font-semibold text-slate-900">
                      {formatLabelAksi(item.aksi)}
                    </span>
                    <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono text-slate-600">
                      {item.aksi}
                    </code>
                  </div>

                  <time className="text-[11px] text-slate-500">
                    {formatWaktuLengkap(item.timestamp)}
                  </time>
                </div>

                {item.keterangan ? (
                  <p className="text-xs text-slate-700">{item.keterangan}</p>
                ) : null}

                {hasLama || hasBaru ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                    {hasLama ? (
                      <DetailDataTerstruktur
                        judul="Data Sebelumnya"
                        data={item.data_lama}
                      />
                    ) : null}
                    {hasBaru ? (
                      <DetailDataTerstruktur
                        judul={isKeputusan ? "Detail Keputusan" : "Data Baru"}
                        data={item.data_baru}
                        hideValue={isKeputusan ? item.keterangan : null}
                      />
                    ) : null}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
