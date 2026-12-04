"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  createBarang,
  fetchBarang,
  updateBarang,
} from "@/lib/retail";
import type { MetaPagination } from "@/types/anggota";
import type {
  Barang,
  BuatBarangInput,
  FilterBarang,
  UbahBarangInput,
} from "@/types/retail";

interface HasilAksiBarang {
  ok: boolean;
  data?: Barang;
  code?: string;
  message?: string;
}

const pesanSesi = "Sesi berakhir. Silakan login ulang.";
const token = () => localStorage.getItem("access_token");

export function useBarang(
  idKoperasi: number | null,
  idUnit: number,
  filter: FilterBarang = {},
) {
  const [items, setItems] = useState<Barang[]>([]);
  const [meta, setMeta] = useState<MetaPagination | null>(null);
  const [loading, setLoading] = useState(false);
  const [acting, setActing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [scopeSelesai, setScopeSelesai] = useState<string | null>(null);
  const mounted = useRef(true);
  const initializedScope = useRef<string | null>(null);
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
      setLoading(initializedScope.current !== scopeKey);
      const accessToken = token();
      if (!accessToken) {
        setError(pesanSesi);
        setErrorCode("UNAUTHORIZED");
        setLoading(false);
        setScopeSelesai(scopeKey);
        return;
      }

      const snapshot = JSON.parse(filterKey) as FilterBarang;
      const result = await fetchBarang(
        accessToken,
        idKoperasi,
        idUnit,
        snapshot,
      );
      if (cancelled) return;
      if (result.success) {
        setItems(result.data);
        setMeta(result.meta ?? null);
        setError(null);
        setErrorCode(null);
      } else {
        setItems([]);
        setMeta(null);
        setError(result.error.message);
        setErrorCode(result.error.code);
      }
      setLoading(false);
      setScopeSelesai(scopeKey);
      initializedScope.current = scopeKey;
    })();

    return () => {
      cancelled = true;
    };
  }, [filterKey, idKoperasi, idUnit, reloadKey, scopeKey]);

  const reload = useCallback(() => setReloadKey((value) => value + 1), []);

  const jalankan = useCallback(
    async (
      action: (accessToken: string, tenant: number) => Promise<
        | { success: true; data: Barang }
        | { success: false; error: { code: string; message: string } }
      >,
    ): Promise<HasilAksiBarang> => {
      if (idKoperasi === null)
        return {
          ok: false,
          code: "NO_TENANT",
          message: "Belum ada koperasi aktif.",
        };
      const accessToken = token();
      if (!accessToken)
        return { ok: false, code: "UNAUTHORIZED", message: pesanSesi };

      setActing(true);
      const result = await action(accessToken, idKoperasi);
      if (mounted.current) setActing(false);
      if (!result.success)
        return {
          ok: false,
          code: result.error.code,
          message: result.error.message,
        };
      if (mounted.current) reload();
      return { ok: true, data: result.data };
    },
    [idKoperasi, reload],
  );

  const create = useCallback(
    (payload: BuatBarangInput) =>
      jalankan((accessToken, tenant) =>
        createBarang(accessToken, tenant, idUnit, payload),
      ),
    [idUnit, jalankan],
  );

  const update = useCallback(
    (idBarang: number, payload: UbahBarangInput) =>
      jalankan((accessToken, tenant) =>
        updateBarang(accessToken, tenant, idUnit, idBarang, payload),
      ),
    [idUnit, jalankan],
  );

  const ready = scopeKey !== null && scopeSelesai === scopeKey;
  return {
    items: ready ? items : [],
    meta: ready ? meta : null,
    loading: scopeKey !== null && (!ready || loading),
    error: ready ? error : null,
    errorCode: ready ? errorCode : null,
    acting,
    reload,
    create,
    update,
  };
}
