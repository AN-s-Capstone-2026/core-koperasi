"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPemasok, fetchPemasok, updatePemasok } from "@/lib/retail";
import type { MetaPagination } from "@/types/anggota";
import type { BuatPemasokInput, FilterPemasok, Pemasok, UbahPemasokInput } from "@/types/retail";
type Result = { ok: boolean; data?: Pemasok; message?: string; code?: string };
export function usePemasok(idKoperasi: number | null, filter: FilterPemasok) {
  const [items, setItems] = useState<Pemasok[]>([]); const [meta, setMeta] = useState<MetaPagination | null>(null); const [loading, setLoading] = useState(false); const [acting, setActing] = useState(false); const [error, setError] = useState<string | null>(null); const [reloadKey, setReloadKey] = useState(0); const initialized = useRef<number | null>(null); const filterKey = JSON.stringify(filter);
  useEffect(() => { let cancelled = false; if (idKoperasi === null) return; void (async () => { await Promise.resolve(); if (cancelled) return; setLoading(initialized.current !== idKoperasi); const token = localStorage.getItem("access_token"); if (!token) { setError("Sesi berakhir."); setLoading(false); return; } const result = await fetchPemasok(token, idKoperasi, JSON.parse(filterKey)); if (cancelled) return; if (result.success) { setItems(result.data); setMeta(result.meta ?? null); setError(null); } else { setItems([]); setMeta(null); setError(result.error.message); } initialized.current = idKoperasi; setLoading(false); })(); return () => { cancelled = true; }; }, [filterKey, idKoperasi, reloadKey]);
  const reload = useCallback(() => setReloadKey((x) => x + 1), []);
  const run = useCallback(async (action: (token: string, tenant: number) => Promise<Awaited<ReturnType<typeof createPemasok>>>): Promise<Result> => { if (idKoperasi === null) return { ok: false, message: "Belum ada koperasi aktif." }; const token = localStorage.getItem("access_token"); if (!token) return { ok: false, message: "Sesi berakhir." }; setActing(true); const result = await action(token, idKoperasi); setActing(false); if (!result.success) return { ok: false, message: result.error.message, code: result.error.code }; reload(); return { ok: true, data: result.data }; }, [idKoperasi, reload]);
  return { items, meta, loading, acting, error, reload, create: (payload: BuatPemasokInput) => run((token, tenant) => createPemasok(token, tenant, payload)), update: (id: number, payload: UbahPemasokInput) => run((token, tenant) => updatePemasok(token, tenant, id, payload)) };
}
