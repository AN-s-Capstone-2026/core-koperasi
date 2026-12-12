"use client";

import { useCallback, useEffect, useState } from "react";

import { fetchRingkasanDana } from "@/lib/unit-usaha";
import type { RingkasanDanaKoperasi } from "@/types/unit-usaha";

export function useRingkasanDana(
  idKoperasi: number | null,
  asOf?: string,
) {
  const [data, setData] = useState<RingkasanDanaKoperasi | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [tenantSelesai, setTenantSelesai] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (idKoperasi === null) return;

    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setLoading(true);
      const accessToken = localStorage.getItem("access_token");
      if (!accessToken) {
        setError("Sesi berakhir. Silakan login ulang.");
        setLoading(false);
        setTenantSelesai(idKoperasi);
        return;
      }
      const result = await fetchRingkasanDana(accessToken, idKoperasi, asOf);
      if (cancelled) return;
      if (result.success) {
        setData(result.data);
        setError(null);
      }
      else setError(result.error.message);
      setLoading(false);
      setTenantSelesai(idKoperasi);
    })();
    return () => {
      cancelled = true;
    };
  }, [idKoperasi, asOf, reloadKey]);

  const reload = useCallback(() => setReloadKey((value) => value + 1), []);
  const ready = idKoperasi !== null && tenantSelesai === idKoperasi;
  return {
    data: ready ? data : null,
    error: ready ? error : null,
    loading: idKoperasi !== null && (!ready || loading),
    reload,
  };
}
