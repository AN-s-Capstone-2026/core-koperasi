"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertBox,
  InlineSpinner,
} from "@/app/dashboard/pengurus/_components/PengurusStates";
import { fetchUnitKerjaList } from "@/lib/organisasi";
import { kelompokkanUnitKerjaByJenis } from "@/lib/organisasi-helpers";
import type { UnitKerjaItem } from "@/types/organisasi";

interface TabUnitKerjaProps {
  accessToken: string;
}

export function TabUnitKerja({ accessToken }: TabUnitKerjaProps) {
  const [items, setItems] = useState<UnitKerjaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    let active = true;
    async function loadUnits() {
      const res = await fetchUnitKerjaList(accessToken);
      if (!active) return;
      if (!res.success) {
        setError(res.message);
        setItems([]);
      } else {
        setError(null);
        setItems(res.data);
      }
      setLoading(false);
    }
    void loadUnits();
    return () => {
      active = false;
    };
  }, [accessToken]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (u) =>
        u.nama_unit.toLowerCase().includes(q) ||
        u.jenis.toLowerCase().includes(q),
    );
  }, [items, search]);

  const grouped = useMemo(
    () => kelompokkanUnitKerjaByJenis(filtered),
    [filtered],
  );

  return (
    <div className="space-y-4">
      <AlertBox tone="info">
        Daftar unit kerja berikut diambil langsung dari endpoint{" "}
        <code>GET /unit-kerja</code> sebagai referensi unit aktif untuk
        penempatan anggota. Penambahan atau pengubahan master unit kerja saat
        ini belum tersedia pada API backend (mode baca saja).
      </AlertBox>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Daftar Unit Kerja Aktif
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Dikelompokkan berdasarkan jenis unit di lingkungan koperasi.
            </p>
          </div>
          <span className="self-start sm:self-auto rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-mono text-slate-600">
            {filtered.length} / {items.length} unit
          </span>
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama unit kerja atau jenis unit..."
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
        />
      </div>

      {loading ? (
        <InlineSpinner label="Memuat daftar unit kerja..." />
      ) : error ? (
        <AlertBox tone="error">{error}</AlertBox>
      ) : grouped.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          {items.length === 0
            ? "Belum ada unit kerja aktif yang tercatat."
            : "Tidak ada unit kerja yang sesuai dengan pencarian."}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {grouped.map((group) => (
            <section
              key={group.jenis}
              className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                  {group.jenis}
                </h3>
                <span className="text-[11px] text-slate-500">
                  {group.items.length} unit
                </span>
              </div>

              <ul className="divide-y divide-slate-100">
                {group.items.map((unit) => (
                  <li
                    key={unit.id_unit_kerja}
                    className="flex items-center justify-between px-5 py-3 text-xs"
                  >
                    <span className="font-medium text-slate-900">
                      {unit.nama_unit}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      ID #{unit.id_unit_kerja}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
