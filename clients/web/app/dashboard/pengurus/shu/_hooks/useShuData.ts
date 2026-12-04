"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchKontribusiAnggotaShu, fetchPenghasilanUnitShu, fetchRingkasanShu } from "@/lib/shu";
import type { FilterKontribusiShu, KontribusiAnggotaShu, PenghasilanUnitShu, PeriodeShu, RingkasanShu } from "@/types/shu";
import type { MetaPagination } from "@/types/anggota";

export function useShuData(idKoperasi: number | null, periode: PeriodeShu, filter: FilterKontribusiShu) {
  const [ringkasan, setRingkasan] = useState<RingkasanShu | null>(null);
  const [unit, setUnit] = useState<PenghasilanUnitShu[]>([]);
  const [anggota, setAnggota] = useState<KontribusiAnggotaShu[]>([]);
  const [meta, setMeta] = useState<MetaPagination | null>(null);
  const [errors, setErrors] = useState<{ ringkasan?: string; unit?: string; anggota?: string }>({});
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const key = JSON.stringify({ periode, filter });

  useEffect(() => {
    if (idKoperasi === null) return;
    let cancelled = false;
    const snapshot = JSON.parse(key) as { periode: PeriodeShu; filter: FilterKontribusiShu };
    const token = localStorage.getItem("access_token");
    if (!token) return;
    void Promise.all([
      fetchRingkasanShu(token, idKoperasi, snapshot.periode),
      fetchPenghasilanUnitShu(token, idKoperasi, snapshot.periode),
      fetchKontribusiAnggotaShu(token, idKoperasi, snapshot.periode, snapshot.filter),
    ]).then(([summary, units, members]) => {
      if (cancelled) return;
      setRingkasan(summary.success ? summary.data : null);
      setUnit(units.success ? units.data : []);
      setAnggota(members.success ? members.data : []);
      setMeta(members.success ? members.meta : null);
      setErrors({
        ringkasan: summary.success ? undefined : summary.error.message,
        unit: units.success ? undefined : units.error.message,
        anggota: members.success ? undefined : members.error.message,
      });
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [idKoperasi, key, reloadKey]);

  const reload = useCallback(() => { setLoading(true); setReloadKey((value) => value + 1); }, []);
  return { ringkasan, unit, anggota, meta, errors, loading, reload };
}
