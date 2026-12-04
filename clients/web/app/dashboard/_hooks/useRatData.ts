"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchDaftarRat } from "@/lib/rat";
import { pilihRatUtama } from "@/lib/rat-helpers.mjs";
import type { Rat } from "@/types/rat";

export function useRatData(idKoperasi: number | null) {
  const [daftar, setDaftar] = useState<Rat[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadedFor, setLoadedFor] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (idKoperasi === null) {
      setDaftar([]);
      setLoading(false);
      setLoadedFor(null);
      return;
    }
    const token = localStorage.getItem("access_token");
    if (!token) return;
    setLoading(true);
    setError(null);
    const result = await fetchDaftarRat(token, idKoperasi);
    if (result.success) setDaftar(result.data);
    else setError(result.error.message);
    setLoadedFor(idKoperasi);
    setLoading(false);
  }, [idKoperasi]);

  useEffect(() => {
    if (idKoperasi === null) return;
    const token = localStorage.getItem("access_token");
    if (!token) return;
    let cancelled = false;
    fetchDaftarRat(token, idKoperasi).then((result) => {
      if (cancelled) return;
      if (result.success) setDaftar(result.data);
      else setError(result.error.message);
      setLoadedFor(idKoperasi);
    });
    return () => { cancelled = true; };
  }, [idKoperasi]);

  const aktif = useMemo(
    () => pilihRatUtama(daftar) as Rat | null,
    [daftar],
  );

  return { daftar, aktif, loading: loading || (idKoperasi !== null && loadedFor !== idKoperasi), error, reload };
}
