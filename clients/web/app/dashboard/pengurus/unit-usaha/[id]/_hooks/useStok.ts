"use client";

import { useEffect, useState } from "react";
import { fetchMutasiStok, fetchStok } from "@/lib/retail";
import type { Barang, FilterMutasiStok, MutasiStok } from "@/types/retail";

export function useStok(
  idKoperasi: number | null,
  idUnit: number,
  stockFilter: { q?: string; status?: string; page?: number; limit?: number },
  movementFilter: FilterMutasiStok,
) {
  const [stock, setStock] = useState<Barang[]>([]);
  const [movements, setMovements] = useState<MutasiStok[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scopeSelesai, setScopeSelesai] = useState<string | null>(null);
  const stockKey = JSON.stringify(stockFilter);
  const movementKey = JSON.stringify(movementFilter);
  const scopeKey = idKoperasi === null ? null : `${idKoperasi}:${idUnit}`;

  useEffect(() => {
    let cancelled = false;
    if (idKoperasi === null || !Number.isInteger(idUnit)) return;
    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setLoading(true);
      const accessToken = localStorage.getItem("access_token");
      if (!accessToken) {
        setError("Sesi berakhir. Silakan login ulang.");
        setLoading(false);
        setScopeSelesai(scopeKey);
        return;
      }
      const [stockResult, movementResult] = await Promise.all([
        fetchStok(accessToken, idKoperasi, idUnit, JSON.parse(stockKey)),
        fetchMutasiStok(accessToken, idKoperasi, idUnit, JSON.parse(movementKey)),
      ]);
      if (cancelled) return;
      setStock(stockResult.success ? stockResult.data : []);
      setMovements(movementResult.success ? movementResult.data : []);
      const failed = !stockResult.success ? stockResult : !movementResult.success ? movementResult : null;
      setError(failed && !failed.success ? failed.error.message : null);
      setLoading(false);
      setScopeSelesai(scopeKey);
    })();
    return () => { cancelled = true; };
  }, [idKoperasi, idUnit, movementKey, scopeKey, stockKey]);

  const ready = scopeKey !== null && scopeSelesai === scopeKey;
  return { stock: ready ? stock : [], movements: ready ? movements : [], loading: scopeKey !== null && (!ready || loading), error: ready ? error : null };
}
