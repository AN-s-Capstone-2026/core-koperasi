"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchBukuKas, fetchRingkasanBukuKas } from "@/lib/retail";
import type { MetaPagination } from "@/types/anggota";
import type { AksesBukuKas, BarisBukuKas, FilterBukuKas, RingkasanBukuKas } from "@/types/retail";

export function useBukuKas(idKoperasi: number | null, filter: FilterBukuKas) {
  const [rows, setRows] = useState<BarisBukuKas[]>([]);
  const [summary, setSummary] = useState<RingkasanBukuKas | null>(null);
  const [access, setAccess] = useState<AksesBukuKas | null>(null);
  const [meta, setMeta] = useState<MetaPagination | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scopeSelesai, setScopeSelesai] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const filterKey = JSON.stringify(filter);
  const scopeKey = idKoperasi === null ? null : `${idKoperasi}:${filter.id_unit_usaha ?? "all"}`;

  useEffect(() => {
    let cancelled = false;
    if (idKoperasi === null || !filter.id_unit_usaha) return;
    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setLoading(true);
      const token = localStorage.getItem("access_token");
      if (!token) { setError("Sesi berakhir."); setLoading(false); setScopeSelesai(scopeKey); return; }
      const snapshot = JSON.parse(filterKey) as FilterBukuKas;
      const [list, totals] = await Promise.all([
        fetchBukuKas(token, idKoperasi, snapshot),
        fetchRingkasanBukuKas(token, idKoperasi, snapshot.id_unit_usaha!),
      ]);
      if (cancelled) return;
      if (list.success && totals.success) {
        setRows(list.data); setMeta(list.meta ?? null); setAccess(list.access); setSummary(totals.data); setError(null);
      } else {
        setRows([]); setMeta(null); setAccess(null); setSummary(null);
        setError(!list.success ? list.error.message : !totals.success ? totals.error.message : "Buku Kas gagal dimuat.");
      }
      setLoading(false); setScopeSelesai(scopeKey);
    })();
    return () => { cancelled = true; };
  }, [filter.id_unit_usaha, filterKey, idKoperasi, reloadKey, scopeKey]);

  const ready = scopeKey !== null && scopeSelesai === scopeKey;
  const reload = useCallback(() => setReloadKey((value) => value + 1), []);
  return { rows: ready ? rows : [], summary: ready ? summary : null, access: ready ? access : null, meta: ready ? meta : null, loading: scopeKey !== null && (!ready || loading), error: ready ? error : null, reload };
}
