"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  buatKunciIdempotensi,
  createTransaksiUnit,
  fetchTransaksiUnit,
  reverseTransaksiUnit,
} from "@/lib/unit-usaha";
import type { MetaPagination } from "@/types/anggota";
import type {
  CatatTransaksiUnitInput,
  FilterTransaksiUnit,
  TransaksiUnitUsaha,
} from "@/types/unit-usaha";
import type { HasilAksiUnit } from "./useUnitUsaha";

const token = () => localStorage.getItem("access_token");

export function useTransaksiUnit(
  idKoperasi: number | null,
  idUnit: number | null,
  filter: FilterTransaksiUnit = {},
) {
  const [transactions, setTransactions] = useState<TransaksiUnitUsaha[]>([]);
  const [meta, setMeta] = useState<MetaPagination | null>(null);
  const [loading, setLoading] = useState(false);
  const [acting, setActing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [tenantSelesai, setTenantSelesai] = useState<number | null>(null);
  const mounted = useRef(true);
  const intent = useRef<{ payload: string; key: string } | null>(null);
  const reversalIntent = useRef<{ payload: string; key: string } | null>(null);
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
        setError("Sesi berakhir. Silakan login ulang.");
        setLoading(false);
        setTenantSelesai(idKoperasi);
        return;
      }
      const result = await fetchTransaksiUnit(
        accessToken,
        idKoperasi,
        idUnit,
        JSON.parse(filterKey) as FilterTransaksiUnit,
      );
      if (cancelled) return;
      if (result.success) {
        setTransactions(result.data);
        setMeta(result.meta ?? null);
        setError(null);
      } else setError(result.error.message);
      setLoading(false);
      setTenantSelesai(idKoperasi);
    })();
    return () => {
      cancelled = true;
    };
  }, [idKoperasi, idUnit, filterKey, reloadKey]);

  const reload = useCallback(() => setReloadKey((value) => value + 1), []);
  const create = useCallback(
    async (payload: CatatTransaksiUnitInput): Promise<HasilAksiUnit<TransaksiUnitUsaha>> => {
      if (idKoperasi === null || idUnit === null)
        return { ok: false, message: "Unit usaha belum dipilih." };
      const accessToken = token();
      if (!accessToken) return { ok: false, code: "UNAUTHORIZED", message: "Sesi berakhir." };
      const serialized = JSON.stringify(payload);
      if (intent.current?.payload !== serialized)
        intent.current = { payload: serialized, key: buatKunciIdempotensi() };
      setActing(true);
      const result = await createTransaksiUnit(
        accessToken,
        idKoperasi,
        idUnit,
        payload,
        intent.current.key,
      );
      if (mounted.current) setActing(false);
      if (!result.success)
        return { ok: false, code: result.error.code, message: result.error.message };
      intent.current = null;
      if (mounted.current) reload();
      return { ok: true, data: result.data };
    },
    [idKoperasi, idUnit, reload],
  );
  const reverse = useCallback(
    async (transaction: TransaksiUnitUsaha, reason: string): Promise<HasilAksiUnit<TransaksiUnitUsaha>> => {
      if (idKoperasi === null) return { ok: false, message: "Belum ada koperasi aktif." };
      const accessToken = token();
      if (!accessToken) return { ok: false, code: "UNAUTHORIZED", message: "Sesi berakhir." };
      const serialized = JSON.stringify({
        id_transaksi: transaction.id_transaksi,
        alasan: reason,
      });
      if (reversalIntent.current?.payload !== serialized)
        reversalIntent.current = {
          payload: serialized,
          key: buatKunciIdempotensi(),
        };
      setActing(true);
      const result = await reverseTransaksiUnit(
        accessToken,
        idKoperasi,
        transaction.unit.id_unit_usaha,
        transaction.id_transaksi,
        reason,
        reversalIntent.current.key,
      );
      if (mounted.current) setActing(false);
      if (!result.success)
        return { ok: false, code: result.error.code, message: result.error.message };
      reversalIntent.current = null;
      if (mounted.current) reload();
      return { ok: true, data: result.data };
    },
    [idKoperasi, reload],
  );

  const ready = idKoperasi !== null && tenantSelesai === idKoperasi;
  return {
    transactions: ready ? transactions : [],
    meta: ready ? meta : null,
    loading: idKoperasi !== null && (!ready || loading),
    error: ready ? error : null,
    acting,
    reload,
    create,
    reverse,
  };
}
