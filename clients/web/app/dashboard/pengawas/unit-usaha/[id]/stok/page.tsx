"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

import { DashboardSpinner } from "../../../../_components/DashboardShell";
import { useDashboardSession } from "../../../../_hooks/useDashboardSession";
import PengawasShell from "../../../_components/PengawasShell";
import PengawasUnitTabs from "../../_components/PengawasUnitTabs";
import { useStokPengawas } from "../../_hooks/useDataUnitPengawas";
import MutasiStokTable from "@/app/dashboard/pengurus/unit-usaha/[id]/_components/MutasiStokTable";
import StokTable from "@/app/dashboard/pengurus/unit-usaha/[id]/_components/StokTable";
import { fetchMutasiStok } from "@/lib/retail";
import type { MutasiStok } from "@/types/retail";

export default function PengawasUnitStokPage() {
  const params = useParams<{ id: string }>();
  const idUnit = Number(params.id);
  const session = useDashboardSession({ requiredRole: "Pengawas" });
  const idKoperasi = session.user?.id_koperasi ?? null;
  const unit = Number.isInteger(idUnit) ? idUnit : null;
  const stok = useStokPengawas(idKoperasi, unit, { page: 1, limit: 50 });
  const [movements, setMovements] = useState<MutasiStok[]>([]);
  const [movementError, setMovementError] = useState<string | null>(null);
  const [loadingMovements, setLoadingMovements] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (idKoperasi === null || unit === null) return;
    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setLoadingMovements(true);
      const accessToken = localStorage.getItem("access_token");
      if (!accessToken) {
        setMovementError("Sesi berakhir. Silakan login ulang.");
        setLoadingMovements(false);
        return;
      }
      const result = await fetchMutasiStok(accessToken, idKoperasi, unit, { page: 1, limit: 50 });
      if (cancelled) return;
      if (result.success) {
        setMovements(result.data);
        setMovementError(null);
      } else {
        setMovements([]);
        setMovementError(result.error.message);
      }
      setLoadingMovements(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [idKoperasi, unit]);

  if (session.loadingUser) return <DashboardSpinner />;

  return (
    <PengawasShell
      session={session}
      activeId="unit-usaha"
      title="Saldo & Mutasi Stok"
      subtitle="Pengawasan unit usaha · baca saja"
    >
      <PengawasUnitTabs idUnit={idUnit} />
      <Link href={`/dashboard/pengawas/unit-usaha/${idUnit}`} className="text-xs font-semibold text-emerald-800 hover:underline">
        ← Kembali ke unit
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-950">Persediaan unit</h2>
          <p className="mt-1 text-sm text-slate-600">Saldo terkini dan mutasi historis dibaca dari ledger server.</p>
        </div>
        <span className="border border-amber-300 bg-amber-50 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-900">Baca saja</span>
      </div>

      <section>
        <h3 className="mb-2 text-sm font-semibold text-slate-900">Saldo stok</h3>
        {stok.loading ? (
          <div aria-busy="true" className="border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">Memuat stok...</div>
        ) : stok.error ? (
          <div role="alert" className="border border-red-200 bg-red-50 p-5 text-sm text-red-800">
            <p className="font-semibold">Stok tidak dapat dimuat.</p>
            <p className="mt-1">{stok.error}</p>
            <button onClick={stok.reload} className="mt-3 underline">Coba lagi</button>
          </div>
        ) : stok.items.length === 0 ? (
          <div className="border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">Belum ada data stok.</div>
        ) : (
          <StokTable items={stok.items} />
        )}
      </section>

      <section>
        <h3 className="mb-2 text-sm font-semibold text-slate-900">Mutasi stok</h3>
        {loadingMovements ? (
          <div aria-busy="true" className="border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">Memuat mutasi...</div>
        ) : movementError ? (
          <p role="alert" className="border border-red-200 bg-red-50 p-4 text-sm text-red-800">{movementError}</p>
        ) : movements.length === 0 ? (
          <div className="border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">Belum ada mutasi stok.</div>
        ) : (
          <MutasiStokTable items={movements} />
        )}
      </section>
    </PengawasShell>
  );
}
