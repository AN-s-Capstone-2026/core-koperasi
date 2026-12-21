"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchDaftarRat, fetchRat } from "@/lib/rat";
import { pilihRatUtama } from "@/lib/rat-helpers.mjs";
import type { Rat } from "@/types/rat";

async function loadDaftarDanDetail(
  token: string,
  idKoperasi: number,
): Promise<
  | { ok: true; daftar: Rat[]; detailAktif: Rat | null }
  | { ok: false; message: string }
> {
  const result = await fetchDaftarRat(token, idKoperasi);
  if (!result.success) {
    return { ok: false, message: result.error.message };
  }
  const daftar = (result.data ?? []).map((item) => ({
    ...item,
    agenda: Array.isArray(item.agenda) ? item.agenda : [],
    dokumen: Array.isArray(item.dokumen) ? item.dokumen : [],
    riwayat: Array.isArray(item.riwayat) ? item.riwayat : [],
  }));

  const utama = pilihRatUtama(daftar) as Rat | null;
  if (!utama) {
    return { ok: true, daftar, detailAktif: null };
  }

  const detail = await fetchRat(token, idKoperasi, utama.id_rat);
  if (detail.success && detail.data) {
    const normalized: Rat = {
      ...detail.data,
      agenda: Array.isArray(detail.data.agenda) ? detail.data.agenda : [],
      dokumen: Array.isArray(detail.data.dokumen) ? detail.data.dokumen : [],
      riwayat: Array.isArray(detail.data.riwayat) ? detail.data.riwayat : [],
    };
    return { ok: true, daftar, detailAktif: normalized };
  }

  return { ok: true, daftar, detailAktif: utama };
}

export function useRatData(idKoperasi: number | null) {
  const [daftar, setDaftar] = useState<Rat[]>([]);
  const [detailAktif, setDetailAktif] = useState<Rat | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadedFor, setLoadedFor] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (idKoperasi === null) {
      setDaftar([]);
      setDetailAktif(null);
      setLoading(false);
      setLoadedFor(null);
      return;
    }
    const token = localStorage.getItem("access_token");
    if (!token) return;
    setLoading(true);
    setError(null);
    const res = await loadDaftarDanDetail(token, idKoperasi);
    if (res.ok) {
      setDaftar(res.daftar);
      setDetailAktif(res.detailAktif);
    } else {
      setError(res.message);
    }
    setLoadedFor(idKoperasi);
    setLoading(false);
  }, [idKoperasi]);

  useEffect(() => {
    if (idKoperasi === null) return;
    const token = localStorage.getItem("access_token");
    if (!token) return;
    let cancelled = false;
    loadDaftarDanDetail(token, idKoperasi).then((res) => {
      if (cancelled) return;
      if (res.ok) {
        setDaftar(res.daftar);
        setDetailAktif(res.detailAktif);
      } else {
        setError(res.message);
      }
      setLoadedFor(idKoperasi);
    });
    return () => {
      cancelled = true;
    };
  }, [idKoperasi]);

  const aktif = useMemo(
    () => detailAktif ?? (pilihRatUtama(daftar) as Rat | null),
    [detailAktif, daftar],
  );

  return {
    daftar,
    aktif,
    loading: loading || (idKoperasi !== null && loadedFor !== idKoperasi),
    error,
    reload,
  };
}
