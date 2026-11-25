"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { fetchBarang, fetchPembelian, fetchPenjualan, fetchStok } from "@/lib/retail";
import {
  fetchRingkasanUnit,
  fetchTransaksiUnit,
  fetchUnitUsaha,
  fetchUnitUsahaDetail,
} from "@/lib/unit-usaha";
import type { MetaPagination } from "@/types/anggota";
import type {
  Barang,
  FilterBarang,
  FilterPembelian,
  FilterPenjualan,
  Pembelian,
  Penjualan,
} from "@/types/retail";
import type {
  RingkasanUnitUsaha,
  TransaksiUnitUsaha,
  UnitUsaha,
  UnitUsahaFilter,
} from "@/types/unit-usaha";

type HasilBaca<T> =
  | { success: true; data: T; meta?: MetaPagination }
  | { success: false; error: { code: string; message: string } };

const pesanSesi = "Sesi berakhir. Silakan login ulang.";

/**
 * Pembacaan data Unit Usaha untuk Pengawas.
 * Hook ini hanya memanggil endpoint GET; tidak ada aksi tulis yang diekspos.
 */
export function useDataUnit<T>(options: {
  idKoperasi: number | null;
  idUnit: number | null;
  kunci: string;
  ambil: (
    accessToken: string,
    idKoperasi: number,
    idUnit: number,
  ) => Promise<HasilBaca<T>>;
}) {
  const { idKoperasi, idUnit, kunci } = options;
  const [data, setData] = useState<T | null>(null);
  const [meta, setMeta] = useState<MetaPagination | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const ambil = useRef(options.ambil);
  useEffect(() => {
    ambil.current = options.ambil;
  });

  useEffect(() => {
    let cancelled = false;
    if (idKoperasi === null || idUnit === null) return;

    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setLoading(true);
      const accessToken = localStorage.getItem("access_token");
      if (!accessToken) {
        setError(pesanSesi);
        setLoading(false);
        return;
      }

      const result = await ambil.current(accessToken, idKoperasi, idUnit);
      if (cancelled) return;
      if (result.success) {
        setData(result.data);
        setMeta(result.meta ?? null);
        setError(null);
      } else {
        setData(null);
        setMeta(null);
        setError(result.error.message);
      }
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [idKoperasi, idUnit, kunci, reloadKey]);

  const reload = useCallback(() => setReloadKey((value) => value + 1), []);

  return { data, meta, loading, error, reload };
}

export function useDirektoriUnit(idKoperasi: number | null, filter: UnitUsahaFilter = {}) {
  const [units, setUnits] = useState<UnitUsaha[]>([]);
  const [meta, setMeta] = useState<MetaPagination | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const filterKey = JSON.stringify(filter);

  useEffect(() => {
    let cancelled = false;
    if (idKoperasi === null) return;

    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setLoading(true);
      const accessToken = localStorage.getItem("access_token");
      if (!accessToken) {
        setError(pesanSesi);
        setLoading(false);
        return;
      }

      const result = await fetchUnitUsaha(
        accessToken,
        idKoperasi,
        JSON.parse(filterKey) as UnitUsahaFilter,
      );
      if (cancelled) return;
      if (result.success) {
        setUnits(result.data);
        setMeta(result.meta ?? null);
        setError(null);
      } else {
        setUnits([]);
        setMeta(null);
        setError(result.error.message);
      }
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [idKoperasi, filterKey, reloadKey]);

  const reload = useCallback(() => setReloadKey((value) => value + 1), []);
  return { units, meta, loading, error, reload };
}

export function useDetailUnit(idKoperasi: number | null, idUnit: number | null) {
  const [detail, setDetail] = useState<UnitUsaha | null>(null);
  const [summary, setSummary] = useState<RingkasanUnitUsaha | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    if (idKoperasi === null || idUnit === null) return;

    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setLoading(true);
      const accessToken = localStorage.getItem("access_token");
      if (!accessToken) {
        setError(pesanSesi);
        setLoading(false);
        return;
      }

      const [unitResult, ringkasanResult] = await Promise.all([
        fetchUnitUsahaDetail(accessToken, idKoperasi, idUnit),
        fetchRingkasanUnit(accessToken, idKoperasi, idUnit),
      ]);
      if (cancelled) return;
      if (unitResult.success) {
        setDetail(unitResult.data);
        setSummary(ringkasanResult.success ? ringkasanResult.data : null);
        setError(null);
      } else {
        setDetail(null);
        setSummary(null);
        setError(unitResult.error.message);
      }
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [idKoperasi, idUnit, reloadKey]);

  const reload = useCallback(() => setReloadKey((value) => value + 1), []);
  return { detail, summary, loading, error, reload };
}

export function useBarangPengawas(
  idKoperasi: number | null,
  idUnit: number | null,
  filter: FilterBarang = {},
) {
  const hasil = useDataUnit<Barang[]>({
    idKoperasi,
    idUnit,
    kunci: JSON.stringify(filter),
    ambil: (accessToken, koperasi, unit) => fetchBarang(accessToken, koperasi, unit, filter),
  });
  return { items: hasil.data ?? [], meta: hasil.meta, loading: hasil.loading, error: hasil.error, reload: hasil.reload };
}

export function usePembelianPengawas(
  idKoperasi: number | null,
  idUnit: number | null,
  filter: FilterPembelian = {},
) {
  const hasil = useDataUnit<Pembelian[]>({
    idKoperasi,
    idUnit,
    kunci: JSON.stringify(filter),
    ambil: (accessToken, koperasi, unit) => fetchPembelian(accessToken, koperasi, unit, filter),
  });
  return { items: hasil.data ?? [], meta: hasil.meta, loading: hasil.loading, error: hasil.error, reload: hasil.reload };
}

export function usePenjualanPengawas(
  idKoperasi: number | null,
  idUnit: number | null,
  filter: FilterPenjualan = {},
) {
  const hasil = useDataUnit<Penjualan[]>({
    idKoperasi,
    idUnit,
    kunci: JSON.stringify(filter),
    ambil: (accessToken, koperasi, unit) => fetchPenjualan(accessToken, koperasi, unit, filter),
  });
  return { items: hasil.data ?? [], meta: hasil.meta, loading: hasil.loading, error: hasil.error, reload: hasil.reload };
}

export function useStokPengawas(
  idKoperasi: number | null,
  idUnit: number | null,
  filter: { q?: string; status?: string; page?: number; limit?: number } = {},
) {
  const hasil = useDataUnit<Barang[]>({
    idKoperasi,
    idUnit,
    kunci: JSON.stringify(filter),
    ambil: (accessToken, koperasi, unit) => fetchStok(accessToken, koperasi, unit, filter),
  });
  return { items: hasil.data ?? [], meta: hasil.meta, loading: hasil.loading, error: hasil.error, reload: hasil.reload };
}

export function useLedgerPengawas(
  idKoperasi: number | null,
  idUnit: number | null,
  filter: { page?: number; limit?: number } = {},
) {
  const hasil = useDataUnit<TransaksiUnitUsaha[]>({
    idKoperasi,
    idUnit,
    kunci: JSON.stringify(filter),
    ambil: (accessToken, koperasi, unit) => fetchTransaksiUnit(accessToken, koperasi, unit, filter),
  });
  return { transactions: hasil.data ?? [], meta: hasil.meta, loading: hasil.loading, error: hasil.error, reload: hasil.reload };
}
