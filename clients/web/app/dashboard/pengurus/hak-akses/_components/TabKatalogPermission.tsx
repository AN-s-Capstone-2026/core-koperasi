"use client";

import { useMemo, useState } from "react";
import {
  getCakupanPermissionInfo,
  kelompokkanPermissionByModul,
  PERMISSION_LABEL_INDONESIA,
  type CakupanPermission,
} from "@/lib/hak-akses-helpers";
import type { PermissionCatalogItem } from "@/types/hak-akses";

interface TabKatalogPermissionProps {
  catalog: PermissionCatalogItem[];
}

export function TabKatalogPermission({ catalog }: TabKatalogPermissionProps) {
  const [search, setSearch] = useState("");
  const [selectedModul, setSelectedModul] = useState<string>("semua");
  const [selectedCakupan, setSelectedCakupan] = useState<
    "semua" | CakupanPermission
  >("semua");

  const modulOptions = useMemo(() => {
    const grouped = kelompokkanPermissionByModul(catalog);
    return grouped.map((g) => ({ modul: g.modul, label: g.label }));
  }, [catalog]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter((item) => {
      if (
        selectedModul !== "semua" &&
        item.modul.trim().toLowerCase() !== selectedModul
      ) {
        return false;
      }
      if (selectedCakupan !== "semua") {
        const info = getCakupanPermissionInfo(item.kode_permission);
        if (info.cakupan !== selectedCakupan) return false;
      }
      if (!q) return true;
      const meta = PERMISSION_LABEL_INDONESIA[item.kode_permission];
      return (
        item.kode_permission.toLowerCase().includes(q) ||
        item.modul.toLowerCase().includes(q) ||
        item.aksi.toLowerCase().includes(q) ||
        item.deskripsi.toLowerCase().includes(q) ||
        (meta?.nama.toLowerCase().includes(q) ?? false)
      );
    });
  }, [catalog, search, selectedModul, selectedCakupan]);

  const grouped = useMemo(
    () => kelompokkanPermissionByModul(filtered),
    [filtered],
  );

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Katalog Master Permission Sistem
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Daftar seluruh kode permission yang dikenali oleh backend RBAC
              koperasi (`GET /permissions`).
            </p>
          </div>
          <span className="self-start sm:self-auto rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-mono text-slate-600">
            {filtered.length} / {catalog.length} permission
          </span>
        </div>

        <div className="flex flex-col md:flex-row gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode permission, aksi, atau deskripsi..."
            className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
          />
          <select
            value={selectedModul}
            onChange={(e) => setSelectedModul(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none md:min-w-[220px]"
          >
            <option value="semua">Semua Modul</option>
            {modulOptions.map((opt) => (
              <option key={opt.modul} value={opt.modul}>
                {opt.label} ({opt.modul})
              </option>
            ))}
          </select>
          <select
            aria-label="Filter cakupan permission katalog"
            value={selectedCakupan}
            onChange={(e) =>
              setSelectedCakupan(e.target.value as "semua" | CakupanPermission)
            }
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none md:min-w-[210px]"
          >
            <option value="semua">Semua Cakupan</option>
            <option value="anggota-tugas">Tersedia di Tugas Anggota</option>
            <option value="pengelola-unit">Khusus Pengelola Unit / Pengurus</option>
            <option value="pengurus-only">Khusus Pengurus</option>
            <option value="pengawas-only">Khusus Pengawas</option>
          </select>
        </div>
      </div>

      {grouped.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          Tidak ada permission yang cocok dengan filter pencarian.
        </div>
      ) : (
        <div className="space-y-4">
          {grouped.map((group) => (
            <section
              key={group.modul}
              className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-3">
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                    {group.label}
                  </h3>
                  <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-mono text-slate-600">
                    {group.modul}
                  </span>
                </div>
                <span className="text-[11px] text-slate-500">
                  {group.items.length} item
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
                  <thead className="bg-slate-50/40 text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-2.5">Kode Permission</th>
                      <th className="px-5 py-2.5">Nama</th>
                      <th className="px-5 py-2.5">Cakupan</th>
                      <th className="px-5 py-2.5">Aksi</th>
                      <th className="px-5 py-2.5">Deskripsi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {group.items.map((item) => {
                      const meta = PERMISSION_LABEL_INDONESIA[item.kode_permission];
                      const cakupanInfo = getCakupanPermissionInfo(
                        item.kode_permission,
                      );
                      return (
                        <tr
                          key={item.kode_permission}
                          className="hover:bg-slate-50/50"
                        >
                          <td className="px-5 py-3 font-mono text-[11px] text-slate-800 whitespace-nowrap">
                            {item.kode_permission}
                          </td>
                          <td className="px-5 py-3 font-medium text-slate-900 whitespace-nowrap">
                            {meta?.nama ?? item.kode_permission}
                          </td>
                          <td className="px-5 py-3 whitespace-nowrap">
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${cakupanInfo.badgeClass}`}
                            >
                              {cakupanInfo.shortLabel}
                            </span>
                          </td>
                          <td className="px-5 py-3 whitespace-nowrap">
                            <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                              {item.aksi}
                            </span>
                          </td>
                          <td className="px-5 py-3 text-slate-600 space-y-1">
                            <div>{item.deskripsi || meta?.ringkasan || "—"}</div>
                            {cakupanInfo.catatan ? (
                              <div className="text-[11px] text-amber-800/90">
                                {cakupanInfo.catatan}
                              </div>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
