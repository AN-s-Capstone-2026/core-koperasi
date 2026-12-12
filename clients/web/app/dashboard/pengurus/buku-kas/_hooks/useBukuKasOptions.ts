"use client";

import { useEffect, useState } from "react";
import { fetchPelakuBukuKas } from "@/lib/retail";
import { fetchKategoriTransaksi, fetchUnitUsaha } from "@/lib/unit-usaha";
import type { AktorRetail } from "@/types/retail";
import type { KategoriTransaksiUnit, UnitUsaha } from "@/types/unit-usaha";

export function useBukuKasOptions(idKoperasi: number | null, idUnit?: number) {
  const [units, setUnits] = useState<UnitUsaha[]>([]);
  const [actors, setActors] = useState<AktorRetail[]>([]);
  const [categories, setCategories] = useState<KategoriTransaksiUnit[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (idKoperasi === null) return;
    void (async () => {
      setLoading(true);
      const token = localStorage.getItem("access_token");
      if (!token) { setError("Sesi berakhir."); setLoading(false); return; }
      const [unitResult, categoryResult] = await Promise.all([
        fetchUnitUsaha(token, idKoperasi, { status: "Aktif", page: 1, limit: 100 }),
        fetchKategoriTransaksi(token, idKoperasi),
      ]);
      if (cancelled) return;
      const availableUnits = unitResult.success ? unitResult.data : [];
      const actorResult = await fetchPelakuBukuKas(token, idKoperasi, idUnit ?? availableUnits[0]?.id_unit_usaha);
      if (cancelled) return;
      setUnits(availableUnits);
      setActors(actorResult.success ? actorResult.data : []);
      setCategories(categoryResult.success ? categoryResult.data.filter((item) => !/simpanan/i.test(item.nama)) : []);
      const failure = !unitResult.success ? unitResult.error : !categoryResult.success ? categoryResult.error : !actorResult.success ? actorResult.error : null;
      setError(failure?.message ?? null);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [idKoperasi, idUnit]);

  return { units, actors, categories, loading, error };
}
