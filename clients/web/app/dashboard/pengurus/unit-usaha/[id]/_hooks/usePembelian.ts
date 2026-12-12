"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  buatKunciIdempotensiRetail,
  createPembelian,
  fetchPembelian,
  fetchPembelianDetail,
  fetchPemasok,
  fetchRingkasanBukuKas,
  reversePembelian,
} from "@/lib/retail";
import type { MetaPagination } from "@/types/anggota";
import type {
  BuatPembelianInput,
  FilterPembelian,
  Pemasok,
  Pembelian,
  RingkasanBukuKas,
} from "@/types/retail";

interface HasilPembelian {
  ok: boolean;
  data?: Pembelian;
  code?: string;
  message?: string;
  details?: unknown;
}

const token = () => localStorage.getItem("access_token");

export function usePembelian(idKoperasi: number | null, idUnit: number) {
  const [suppliers, setSuppliers] = useState<Pemasok[]>([]);
  const [summary, setSummary] = useState<RingkasanBukuKas | null>(null);
  const [loading, setLoading] = useState(false);
  const [acting, setActing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [scopeSelesai, setScopeSelesai] = useState<string | null>(null);
  const mounted = useRef(true);
  const loadedScope = useRef<string | null>(null);
  const intent = useRef<{ payload: string; key: string } | null>(null);
  const scopeKey = idKoperasi === null ? null : `${idKoperasi}:${idUnit}`;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (idKoperasi === null || !Number.isInteger(idUnit)) return;
    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setLoading(loadedScope.current !== scopeKey);
      const accessToken = token();
      if (!accessToken) {
        setError("Sesi berakhir. Silakan login ulang.");
        setLoading(false);
        setScopeSelesai(scopeKey);
        return;
      }
      const [supplierResult, summaryResult] = await Promise.all([
        fetchPemasok(accessToken, idKoperasi, {
          status: "Aktif",
          limit: 100,
        }),
        fetchRingkasanBukuKas(accessToken, idKoperasi, idUnit),
      ]);
      if (cancelled) return;
      setSuppliers(supplierResult.success ? supplierResult.data : []);
      if (summaryResult.success) {
        setSummary(summaryResult.data);
        setError(null);
      } else {
        setSummary(null);
        setError(summaryResult.error.message);
      }
      setLoading(false);
      setScopeSelesai(scopeKey);
      loadedScope.current = scopeKey;
    })();
    return () => {
      cancelled = true;
    };
  }, [idKoperasi, idUnit, reloadKey, scopeKey]);

  const reload = useCallback(() => setReloadKey((value) => value + 1), []);
  const create = useCallback(
    async (payload: BuatPembelianInput): Promise<HasilPembelian> => {
      if (idKoperasi === null)
        return { ok: false, message: "Belum ada koperasi aktif." };
      const accessToken = token();
      if (!accessToken)
        return { ok: false, code: "UNAUTHORIZED", message: "Sesi berakhir." };
      const serialized = JSON.stringify(payload);
      if (intent.current?.payload !== serialized)
        intent.current = {
          payload: serialized,
          key: buatKunciIdempotensiRetail(),
        };
      setActing(true);
      const result = await createPembelian(
        accessToken,
        idKoperasi,
        idUnit,
        payload,
        intent.current.key,
      );
      if (mounted.current) setActing(false);
      if (!result.success)
        return {
          ok: false,
          code: result.error.code,
          message: result.error.message,
          details: result.error.details,
        };
      intent.current = null;
      if (mounted.current) reload();
      return { ok: true, data: result.data };
    },
    [idKoperasi, idUnit, reload],
  );

  const ready = scopeKey !== null && scopeSelesai === scopeKey;
  return {
    suppliers: ready ? suppliers : [],
    summary: ready ? summary : null,
    loading: scopeKey !== null && (!ready || loading),
    error: ready ? error : null,
    acting,
    reload,
    create,
  };
}

export function useRiwayatPembelian(
  idKoperasi: number | null,
  idUnit: number,
  filter: FilterPembelian = {},
) {
  const [items, setItems] = useState<Pembelian[]>([]);
  const [meta, setMeta] = useState<MetaPagination | null>(null);
  const [loading, setLoading] = useState(false);
  const [acting, setActing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [scopeSelesai, setScopeSelesai] = useState<string | null>(null);
  const mounted = useRef(true);
  const reversalIntent = useRef<{ payload: string; key: string } | null>(null);
  const filterKey = JSON.stringify(filter);
  const scopeKey = idKoperasi === null ? null : `${idKoperasi}:${idUnit}`;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (idKoperasi === null || !Number.isInteger(idUnit)) return;
    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setLoading(true);
      const accessToken = token();
      if (!accessToken) {
        setError("Sesi berakhir. Silakan login ulang.");
        setLoading(false);
        setScopeSelesai(scopeKey);
        return;
      }
      const result = await fetchPembelian(
        accessToken,
        idKoperasi,
        idUnit,
        JSON.parse(filterKey) as FilterPembelian,
      );
      if (cancelled) return;
      if (result.success) {
        setItems(result.data);
        setMeta(result.meta ?? null);
        setError(null);
      } else {
        setItems([]);
        setMeta(null);
        setError(result.error.message);
      }
      setLoading(false);
      setScopeSelesai(scopeKey);
    })();
    return () => {
      cancelled = true;
    };
  }, [filterKey, idKoperasi, idUnit, reloadKey, scopeKey]);

  const reload = useCallback(() => setReloadKey((value) => value + 1), []);
  const detail = useCallback(
    async (idPembelian: number): Promise<HasilPembelian> => {
      if (idKoperasi === null) return { ok: false, message: "Belum ada koperasi aktif." };
      const accessToken = token();
      if (!accessToken) return { ok: false, code: "UNAUTHORIZED", message: "Sesi berakhir." };
      const result = await fetchPembelianDetail(accessToken, idKoperasi, idUnit, idPembelian);
      if (!result.success) return { ok: false, code: result.error.code, message: result.error.message };
      return { ok: true, data: result.data };
    },
    [idKoperasi, idUnit],
  );
  const reverse = useCallback(
    async (purchase: Pembelian, reason: string): Promise<HasilPembelian> => {
      if (idKoperasi === null) return { ok: false, message: "Belum ada koperasi aktif." };
      const accessToken = token();
      if (!accessToken) return { ok: false, code: "UNAUTHORIZED", message: "Sesi berakhir." };
      const serialized = JSON.stringify({ id_pembelian: purchase.id_pembelian, alasan: reason });
      if (reversalIntent.current?.payload !== serialized)
        reversalIntent.current = { payload: serialized, key: buatKunciIdempotensiRetail() };
      setActing(true);
      const result = await reversePembelian(accessToken, idKoperasi, idUnit, purchase.id_pembelian, reason, reversalIntent.current.key);
      if (mounted.current) setActing(false);
      if (!result.success) return { ok: false, code: result.error.code, message: result.error.message, details: result.error.details };
      reversalIntent.current = null;
      if (mounted.current) reload();
      return { ok: true, data: result.data };
    },
    [idKoperasi, idUnit, reload],
  );

  const ready = scopeKey !== null && scopeSelesai === scopeKey;
  return {
    items: ready ? items : [],
    meta: ready ? meta : null,
    loading: scopeKey !== null && (!ready || loading),
    error: ready ? error : null,
    acting,
    reload,
    detail,
    reverse,
  };
}
