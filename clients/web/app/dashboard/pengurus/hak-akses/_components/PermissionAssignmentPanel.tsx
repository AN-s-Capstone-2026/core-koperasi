"use client";

import { useMemo, useState } from "react";
import { InlineSpinner } from "@/app/dashboard/pengurus/_components/PengurusStates";
import {
  getCakupanPermissionInfo,
  kelompokkanPermissionByModul,
  PERMISSION_LABEL_INDONESIA,
  type CakupanPermission,
} from "@/lib/hak-akses-helpers";
import type { PermissionCatalogItem } from "@/types/hak-akses";

interface PermissionAssignmentPanelProps {
  targetTitle: string;
  targetSubtitle?: string;
  catalog: PermissionCatalogItem[];
  assignedCodes: Set<string>;
  assignedDates?: Map<string, string>;
  loadingAssigned: boolean;
  busyCode: string | null;
  canManage: boolean;
  readOnlyNotice?: string;
  onToggle: (kodePermission: string, currentlyAssigned: boolean) => Promise<void>;
}

type StatusFilter = "semua" | "aktif" | "belum";
type CakupanFilter = "semua" | CakupanPermission;

export function PermissionAssignmentPanel({
  targetTitle,
  targetSubtitle,
  catalog,
  assignedCodes,
  assignedDates,
  loadingAssigned,
  busyCode,
  canManage,
  readOnlyNotice,
  onToggle,
}: PermissionAssignmentPanelProps) {
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState<StatusFilter>("semua");
  const [filterCakupan, setFilterCakupan] = useState<CakupanFilter>("semua");

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter((item) => {
      const isActive = assignedCodes.has(item.kode_permission);
      if (filterStatus === "aktif" && !isActive) return false;
      if (filterStatus === "belum" && isActive) return false;

      if (filterCakupan !== "semua") {
        const info = getCakupanPermissionInfo(item.kode_permission);
        if (info.cakupan !== filterCakupan) return false;
      }

      if (!q) return true;
      const meta = PERMISSION_LABEL_INDONESIA[item.kode_permission];
      return (
        item.kode_permission.toLowerCase().includes(q) ||
        item.modul.toLowerCase().includes(q) ||
        item.deskripsi.toLowerCase().includes(q) ||
        (meta?.nama.toLowerCase().includes(q) ?? false)
      );
    });
  }, [catalog, assignedCodes, filterStatus, filterCakupan, search]);

  const grouped = useMemo(
    () => kelompokkanPermissionByModul(filteredCatalog),
    [filteredCatalog],
  );

  const totalAssignedInCatalog = useMemo(
    () => catalog.filter((item) => assignedCodes.has(item.kode_permission)).length,
    [catalog, assignedCodes],
  );

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {targetTitle}
            </h3>
            {targetSubtitle ? (
              <p className="text-xs text-slate-500 mt-0.5">{targetSubtitle}</p>
            ) : null}
          </div>
          <div className="inline-flex items-center gap-2 self-start sm:self-auto rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span>
              {loadingAssigned
                ? "Memuat..."
                : `${totalAssignedInCatalog} / ${catalog.length} permission aktif`}
            </span>
          </div>
        </div>

        {!canManage && readOnlyNotice ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
            {readOnlyNotice}
          </div>
        ) : null}

        <div className="flex flex-col md:flex-row md:items-center gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode permission, modul, atau deskripsi..."
            className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
          />
          <select
            aria-label="Filter cakupan permission"
            value={filterCakupan}
            onChange={(e) => setFilterCakupan(e.target.value as CakupanFilter)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
          >
            <option value="semua">Semua Cakupan</option>
            <option value="anggota-tugas">Tersedia di Tugas Anggota</option>
            <option value="pengelola-unit">Khusus Pengelola Unit / Pengurus</option>
            <option value="pengurus-only">Khusus Pengurus</option>
            <option value="pengawas-only">Khusus Pengawas</option>
          </select>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs">
            {(
              [
                { id: "semua", label: "Semua" },
                { id: "aktif", label: "Aktif" },
                { id: "belum", label: "Belum Aktif" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilterStatus(opt.id)}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  filterStatus === opt.id
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loadingAssigned ? (
        <InlineSpinner label="Memuat daftar hak akses..." />
      ) : grouped.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          Tidak ada permission yang sesuai dengan filter pencarian.
        </div>
      ) : (
        <div className="space-y-4">
          {grouped.map((group) => {
            const activeInGroup = group.items.filter((item) =>
              assignedCodes.has(item.kode_permission),
            ).length;

            return (
              <section
                key={group.modul}
                className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden"
              >
                <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-3">
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                      {group.label}
                    </h4>
                    <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-mono text-slate-600">
                      {group.modul}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    {activeInGroup} / {group.items.length} aktif
                  </span>
                </div>

                <div className="divide-y divide-slate-100">
                  {group.items.map((item) => {
                    const isAssigned = assignedCodes.has(item.kode_permission);
                    const isBusy = busyCode === item.kode_permission;
                    const meta = PERMISSION_LABEL_INDONESIA[item.kode_permission];
                    const cakupanInfo = getCakupanPermissionInfo(item.kode_permission);
                    const tanggalDitetapkan = assignedDates?.get(
                      item.kode_permission,
                    );

                    return (
                      <div
                        key={item.kode_permission}
                        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/50 transition"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-slate-900">
                              {meta?.nama ?? item.kode_permission}
                            </span>
                            <code className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-mono text-slate-700">
                              {item.kode_permission}
                            </code>
                            <span className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                              {item.aksi}
                            </span>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${cakupanInfo.badgeClass}`}
                            >
                              {cakupanInfo.shortLabel}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500">
                            {item.deskripsi || meta?.ringkasan || "—"}
                          </p>
                          {cakupanInfo.catatan ? (
                            <p className="text-[11px] text-amber-800/90">
                              {cakupanInfo.catatan}
                            </p>
                          ) : null}
                          {isAssigned && tanggalDitetapkan ? (
                            <p className="text-[11px] text-emerald-700">
                              Ditetapkan: {tanggalDitetapkan.slice(0, 10)}
                            </p>
                          ) : null}
                        </div>

                        <div className="shrink-0 flex items-center gap-2">
                          <button
                            type="button"
                            disabled={!canManage || busyCode !== null}
                            onClick={() =>
                              void onToggle(item.kode_permission, isAssigned)
                            }
                            className={`inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition min-w-[112px] ${
                              isAssigned
                                ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                            } disabled:opacity-50 disabled:cursor-not-allowed`}
                          >
                            {isBusy ? (
                              <>
                                <span
                                  className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent"
                                  aria-hidden="true"
                                />
                                <span>Menyimpan...</span>
                              </>
                            ) : isAssigned ? (
                              <>
                                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                                <span>Aktif</span>
                              </>
                            ) : (
                              <span>Aktifkan</span>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
