"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  assignPengelola,
  createUnitUsaha,
  fetchPengelolaOptions,
  fetchJenisUnitUsaha,
  fetchUnitUsaha,
  updateUnitUsaha,
} from "@/lib/unit-usaha";
import type { MetaPagination } from "@/types/anggota";
import type {
  PengelolaAssignmentOption,
  JenisUnitUsaha,
  UbahUnitUsahaInput,
  UnitUsaha,
  UnitUsahaFilter,
  UnitUsahaInput,
} from "@/types/unit-usaha";

export interface HasilAksiUnit<T> {
  ok: boolean;
  data?: T;
  code?: string;
  message?: string;
}

const pesanSesi = "Sesi berakhir. Silakan login ulang.";
const token = () => localStorage.getItem("access_token");

export function useUnitUsaha(
  idKoperasi: number | null,
  filter: UnitUsahaFilter = {},
) {
  const [units, setUnits] = useState<UnitUsaha[]>([]);
  const [meta, setMeta] = useState<MetaPagination | null>(null);
  const [pengelola, setPengelola] = useState<PengelolaAssignmentOption[]>([]);
  const [jenisUnit, setJenisUnit] = useState<JenisUnitUsaha[]>([]);
  const [loading, setLoading] = useState(false);
  const [acting, setActing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [tenantSelesai, setTenantSelesai] = useState<number | null>(null);
  const mounted = useRef(true);
  const filterKey = JSON.stringify(filter);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (idKoperasi === null) return;

    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setLoading(true);
      const accessToken = token();
      if (!accessToken) {
        setError(pesanSesi);
        setLoading(false);
        setTenantSelesai(idKoperasi);
        return;
      }

      const snapshot = JSON.parse(filterKey) as UnitUsahaFilter;
      const [unitResult, pengelolaResult, jenisResult] = await Promise.all([
        fetchUnitUsaha(accessToken, idKoperasi, snapshot),
        fetchPengelolaOptions(accessToken, idKoperasi),
        fetchJenisUnitUsaha(accessToken, idKoperasi),
      ]);
      if (cancelled) return;
      if (unitResult.success) {
        setUnits(unitResult.data);
        setMeta(unitResult.meta ?? null);
        setError(null);
      } else setError(unitResult.error.message);
      if (pengelolaResult.success) setPengelola(pengelolaResult.data);
      if (jenisResult.success) setJenisUnit(jenisResult.data);
      setLoading(false);
      setTenantSelesai(idKoperasi);
    })();

    return () => {
      cancelled = true;
    };
  }, [idKoperasi, filterKey, reloadKey]);

  const reload = useCallback(() => setReloadKey((value) => value + 1), []);

  const jalankan = useCallback(
    async <T,>(action: (accessToken: string, tenant: number) => Promise<
      | { success: true; data: T }
      | { success: false; error: { code: string; message: string } }
    >): Promise<HasilAksiUnit<T>> => {
      if (idKoperasi === null)
        return { ok: false, code: "NO_TENANT", message: "Belum ada koperasi aktif." };
      const accessToken = token();
      if (!accessToken)
        return { ok: false, code: "UNAUTHORIZED", message: pesanSesi };
      setActing(true);
      const result = await action(accessToken, idKoperasi);
      if (mounted.current) setActing(false);
      if (!result.success)
        return { ok: false, code: result.error.code, message: result.error.message };
      if (mounted.current) reload();
      return { ok: true, data: result.data };
    },
    [idKoperasi, reload],
  );

  const create = useCallback(
    (payload: UnitUsahaInput) =>
      jalankan((accessToken, tenant) =>
        createUnitUsaha(accessToken, tenant, payload),
      ),
    [jalankan],
  );
  const update = useCallback(
    (idUnit: number, payload: UbahUnitUsahaInput) =>
      jalankan((accessToken, tenant) =>
        updateUnitUsaha(accessToken, tenant, idUnit, payload),
      ),
    [jalankan],
  );
  const assign = useCallback(
    (idPengelola: number, idUnit: number | null, roleUnit?: string) =>
      jalankan((accessToken, tenant) =>
        assignPengelola(accessToken, tenant, idPengelola, idUnit, roleUnit),
      ),
    [jalankan],
  );

  const ready = idKoperasi !== null && tenantSelesai === idKoperasi;
  return {
    units: ready ? units : [],
    meta: ready ? meta : null,
    pengelola: ready ? pengelola : [],
    jenisUnit: ready ? jenisUnit : [],
    loading: idKoperasi !== null && (!ready || loading),
    error: ready ? error : null,
    acting,
    reload,
    create,
    update,
    assign,
  };
}
