"use client";

import { useEffect, useState } from "react";
import {
  AlertBox,
  InlineSpinner,
} from "@/app/dashboard/pengurus/_components/PengurusStates";
import {
  fetchAuditLogDetail,
  fetchAuditLogList,
} from "@/lib/audit-keputusan";
import {
  ENTITAS_AUDIT_LABELS,
  formatLabelAksi,
  formatLabelEntitas,
  formatRingkasJson,
} from "@/lib/audit-keputusan-helpers";
import type {
  AuditLogDetailItem,
  AuditLogItem,
} from "@/types/audit-keputusan";

interface TabAuditLogSistemProps {
  accessToken: string;
}

const LIMIT_PER_PAGE = 25;

function formatWaktu(iso: string): string {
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

export function TabAuditLogSistem({ accessToken }: TabAuditLogSistemProps) {
  const [items, setItems] = useState<AuditLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [entitasFilter, setEntitasFilter] = useState("");
  const [aksiFilter, setAksiFilter] = useState("");
  const [idUserInput, setIdUserInput] = useState("");
  const [tanggalDari, setTanggalDari] = useState("");
  const [tanggalSampai, setTanggalSampai] = useState("");

  const [selectedDetail, setSelectedDetail] =
    useState<AuditLogDetailItem | null>(null);
  const [loadingDetailId, setLoadingDetailId] = useState<number | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadLogs() {
      const parsedUser = Number.parseInt(idUserInput.trim(), 10);
      const res = await fetchAuditLogList(accessToken, {
        entitas: entitasFilter || undefined,
        aksi: aksiFilter || undefined,
        id_user: Number.isFinite(parsedUser) && parsedUser > 0 ? parsedUser : undefined,
        tanggal_dari: tanggalDari || undefined,
        tanggal_sampai: tanggalSampai || undefined,
        page,
        limit: LIMIT_PER_PAGE,
      });
      if (!active) return;
      if (!res.success) {
        setError(res.message);
        setItems([]);
        setTotal(0);
      } else {
        setError(null);
        setItems(res.data);
        setTotal(res.meta?.total ?? res.data.length);
      }
      setLoading(false);
    }
    void loadLogs();
    return () => {
      active = false;
    };
  }, [
    accessToken,
    entitasFilter,
    aksiFilter,
    idUserInput,
    tanggalDari,
    tanggalSampai,
    page,
  ]);

  async function handleOpenDetail(idLog: number) {
    setLoadingDetailId(idLog);
    setDetailError(null);
    const res = await fetchAuditLogDetail(accessToken, idLog);
    if (!res.success) {
      setDetailError(res.message);
    } else {
      setSelectedDetail(res.data);
    }
    setLoadingDetailId(null);
  }

  function resetFilters() {
    setLoading(true);
    setEntitasFilter("");
    setAksiFilter("");
    setIdUserInput("");
    setTanggalDari("");
    setTanggalSampai("");
    setPage(1);
  }

  const totalPages = Math.max(1, Math.ceil(total / LIMIT_PER_PAGE));

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Audit Log Aktivitas & Perubahan Data
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Jejak lengkap seluruh aksi sensitif (pemberhentian, pencopotan,
              verifikasi, dan perubahan hak akses).
            </p>
          </div>
          <button
            type="button"
            onClick={resetFilters}
            className="self-start sm:self-auto rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Reset Filter
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-slate-600">
              Entitas
            </label>
            <select
              value={entitasFilter}
              onChange={(e) => {
                setLoading(true);
                setEntitasFilter(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900"
            >
              <option value="">Semua Entitas</option>
              {Object.entries(ENTITAS_AUDIT_LABELS)
                .filter(([k]) => k !== "user")
                .map(([key, label]) => (
                  <option key={key} value={key}>
                    {label} ({key})
                  </option>
                ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-slate-600">
              Aksi
            </label>
            <select
              value={aksiFilter}
              onChange={(e) => {
                setLoading(true);
                setAksiFilter(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900"
            >
              <option value="">Semua Aksi</option>
              <option value="CREATE">CREATE</option>
              <option value="UPDATE">UPDATE</option>
              <option value="DELETE">DELETE</option>
              <option value="APPROVE">APPROVE</option>
              <option value="REJECT">REJECT</option>
              <option value="VERIFY">VERIFY</option>
              <option value="SUBMIT">SUBMIT</option>
              <option value="LOGIN">LOGIN</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-slate-600">
              ID User Aktor
            </label>
            <input
              type="number"
              min={1}
              value={idUserInput}
              onChange={(e) => {
                setLoading(true);
                setIdUserInput(e.target.value);
                setPage(1);
              }}
              placeholder="Contoh: 1"
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-slate-600">
              Tanggal Dari
            </label>
            <input
              type="date"
              value={tanggalDari}
              onChange={(e) => {
                setLoading(true);
                setTanggalDari(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-slate-600">
              Tanggal Sampai
            </label>
            <input
              type="date"
              value={tanggalSampai}
              min={tanggalDari || undefined}
              onChange={(e) => {
                setLoading(true);
                setTanggalSampai(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900"
            />
          </div>
        </div>
      </div>

      {detailError ? <AlertBox tone="error">{detailError}</AlertBox> : null}

      {loading ? (
        <InlineSpinner label="Memuat catatan audit log..." />
      ) : error ? (
        <AlertBox tone="error">{error}</AlertBox>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
          Tidak ada catatan audit log yang sesuai dengan filter.
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
              <thead className="bg-slate-50/70 text-[11px] font-medium uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Waktu</th>
                  <th className="px-4 py-3">Aktor</th>
                  <th className="px-4 py-3">Aksi &amp; Entitas</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Keterangan</th>
                  <th className="px-4 py-3 text-right">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((log) => (
                  <tr key={log.id_log} className="hover:bg-slate-50/50">
                    <td className="px-4 py-3 whitespace-nowrap text-[11px] text-slate-600">
                      <div>{formatWaktu(log.timestamp)}</div>
                      <div className="font-mono text-[10px] text-slate-400">
                        #{log.id_log}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-medium text-slate-900">
                        {log.email || (log.id_user ? `User #${log.id_user}` : "Sistem")}
                      </div>
                      {log.ip_address ? (
                        <div className="font-mono text-[10px] text-slate-400">
                          IP {log.ip_address}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-slate-900">
                          {formatLabelAksi(log.aksi)}
                        </span>
                        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono text-slate-600">
                          {log.aksi}
                        </code>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {formatLabelEntitas(log.entitas)}
                        {log.id_entitas ? ` • ID #${log.id_entitas}` : ""}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                          log.status === "Sukses"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                            : "border-rose-200 bg-rose-50 text-rose-700"
                        }`}
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600 max-w-xs truncate">
                      {log.keterangan || "—"}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={loadingDetailId === log.id_log}
                        onClick={() => void handleOpenDetail(log.id_log)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        {loadingDetailId === log.id_log ? "Memuat..." : "Lihat"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-600">
            <span>
              Halaman {page} dari {totalPages} ({total} log)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => {
                  setLoading(true);
                  setPage((p) => Math.max(1, p - 1));
                }}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1 font-medium hover:bg-slate-50 disabled:opacity-40"
              >
                Sebelumnya
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => {
                  setLoading(true);
                  setPage((p) => p + 1);
                }}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1 font-medium hover:bg-slate-50 disabled:opacity-40"
              >
                Berikutnya
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedDetail ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Detail Audit Log #{selectedDetail.id_log}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {formatLabelAksi(selectedDetail.aksi)} •{" "}
                  {formatLabelEntitas(selectedDetail.entitas)}
                  {selectedDetail.id_entitas
                    ? ` (#${selectedDetail.id_entitas})`
                    : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDetail(null)}
                className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Tutup
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-[11px] font-medium text-slate-400">Aktor</p>
                <p className="text-slate-800 mt-0.5">
                  {selectedDetail.email ||
                    (selectedDetail.id_user
                      ? `User #${selectedDetail.id_user}`
                      : "Sistem")}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-400">Waktu</p>
                <p className="text-slate-800 mt-0.5">
                  {formatWaktu(selectedDetail.timestamp)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-400">
                  Alamat IP
                </p>
                <p className="font-mono text-slate-800 mt-0.5">
                  {selectedDetail.ip_address || "—"}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-400">
                  Status Aksi
                </p>
                <p className="text-slate-800 mt-0.5">{selectedDetail.status}</p>
              </div>
              {selectedDetail.user_agent ? (
                <div className="sm:col-span-2">
                  <p className="text-[11px] font-medium text-slate-400">
                    User-Agent
                  </p>
                  <p className="text-[11px] text-slate-600 break-all mt-0.5">
                    {selectedDetail.user_agent}
                  </p>
                </div>
              ) : null}
              {selectedDetail.keterangan ? (
                <div className="sm:col-span-2">
                  <p className="text-[11px] font-medium text-slate-400">
                    Keterangan
                  </p>
                  <p className="text-slate-800 mt-0.5">
                    {selectedDetail.keterangan}
                  </p>
                </div>
              ) : null}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Data Sebelumnya (`data_lama`)
                </p>
                <pre className="text-[11px] font-mono text-slate-700 whitespace-pre-wrap break-words">
                  {formatRingkasJson(selectedDetail.data_lama)}
                </pre>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Data Baru (`data_baru`)
                </p>
                <pre className="text-[11px] font-mono text-slate-700 whitespace-pre-wrap break-words">
                  {formatRingkasJson(selectedDetail.data_baru)}
                </pre>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
