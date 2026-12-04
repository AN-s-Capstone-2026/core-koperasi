"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { buatKunciIdempotensiRetail, createPenjualan, fetchPenjualan, fetchPenjualanDetail, reversePenjualan } from "@/lib/retail";
import type { MetaPagination } from "@/types/anggota";
import type { BuatPenjualanInput, FilterPenjualan, Penjualan } from "@/types/retail";

type Result = { ok: boolean; data?: Penjualan; code?: string; message?: string; details?: unknown };
const token = () => localStorage.getItem("access_token");

export function usePenjualan(idKoperasi: number | null, idUnit: number, filter: FilterPenjualan = {}) {
  const [items, setItems] = useState<Penjualan[]>([]); const [meta, setMeta] = useState<MetaPagination | null>(null);
  const [loading, setLoading] = useState(false); const [acting, setActing] = useState(false); const [error, setError] = useState<string | null>(null); const [reloadKey, setReloadKey] = useState(0);
  const intent = useRef<{ payload: string; key: string } | null>(null); const reversalIntent = useRef<{ payload: string; key: string } | null>(null);
  const initializedScope = useRef<string | null>(null);
  const filterKey = JSON.stringify(filter); const scope = idKoperasi === null ? null : `${idKoperasi}:${idUnit}`; const [loadedScope, setLoadedScope] = useState<string | null>(null);
  useEffect(() => { let cancelled = false; if (idKoperasi === null) return; void (async () => { await Promise.resolve(); if (cancelled) return; setLoading(initializedScope.current !== scope); const access = token(); if (!access) { setError("Sesi berakhir."); setLoading(false); setLoadedScope(scope); return; } const result = await fetchPenjualan(access, idKoperasi, idUnit, JSON.parse(filterKey)); if (cancelled) return; if (result.success) { setItems(result.data); setMeta(result.meta ?? null); setError(null); } else { setItems([]); setMeta(null); setError(result.error.message); } setLoading(false); setLoadedScope(scope); initializedScope.current = scope; })(); return () => { cancelled = true; }; }, [filterKey, idKoperasi, idUnit, reloadKey, scope]);
  const reload = useCallback(() => setReloadKey((x) => x + 1), []);
  const create = useCallback(async (payload: BuatPenjualanInput): Promise<Result> => { if (idKoperasi === null) return { ok: false, message: "Belum ada koperasi aktif." }; const access = token(); if (!access) return { ok: false, message: "Sesi berakhir." }; const serialized = JSON.stringify(payload); if (intent.current?.payload !== serialized) intent.current = { payload: serialized, key: buatKunciIdempotensiRetail() }; setActing(true); const result = await createPenjualan(access, idKoperasi, idUnit, payload, intent.current.key); setActing(false); if (!result.success) return { ok: false, code: result.error.code, message: result.error.message, details: result.error.details }; intent.current = null; reload(); return { ok: true, data: result.data }; }, [idKoperasi, idUnit, reload]);
  const detail = useCallback(async (id: number): Promise<Result> => { if (idKoperasi === null) return { ok: false }; const access = token(); if (!access) return { ok: false, message: "Sesi berakhir." }; const result = await fetchPenjualanDetail(access, idKoperasi, idUnit, id); return result.success ? { ok: true, data: result.data } : { ok: false, message: result.error.message }; }, [idKoperasi, idUnit]);
  const reverse = useCallback(async (sale: Penjualan, alasan: string): Promise<Result> => { if (idKoperasi === null) return { ok: false }; const access = token(); if (!access) return { ok: false, message: "Sesi berakhir." }; const serialized = JSON.stringify({ id: sale.id_penjualan, alasan }); if (reversalIntent.current?.payload !== serialized) reversalIntent.current = { payload: serialized, key: buatKunciIdempotensiRetail() }; setActing(true); const result = await reversePenjualan(access, idKoperasi, idUnit, sale.id_penjualan, alasan, reversalIntent.current.key); setActing(false); if (!result.success) return { ok: false, message: result.error.message, details: result.error.details }; reversalIntent.current = null; reload(); return { ok: true, data: result.data }; }, [idKoperasi, idUnit, reload]);
  const ready = scope !== null && loadedScope === scope;
  return { items: ready ? items : [], meta: ready ? meta : null, loading: scope !== null && (!ready || loading), error: ready ? error : null, acting, create, detail, reverse, reload };
}
