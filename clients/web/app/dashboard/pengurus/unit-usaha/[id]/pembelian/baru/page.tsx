"use client";

import Link from "next/link";
import { useParams } from "next/navigation";

import PengurusShell from "@/app/dashboard/pengurus/_components/PengurusShell";
import { FullPageSpinner, InlineSpinner } from "@/app/dashboard/pengurus/_components/PengurusStates";
import { usePengurusSession } from "@/app/dashboard/pengurus/_hooks/usePengurusSession";
import PembelianForm from "../../_components/PembelianForm";
import { useBarang } from "../../_hooks/useBarang";
import { usePembelian } from "../../_hooks/usePembelian";

export default function PembelianBaruPage() {
  const params = useParams<{ id: string }>();
  const idUnit = Number(params.id);
  const session = usePengurusSession();
  const idKoperasi = session.koperasiAktif?.id_koperasi ?? null;
  const barang = useBarang(idKoperasi, idUnit, { status: "Aktif", page: 1, limit: 100 });
  const pembelian = usePembelian(idKoperasi, idUnit);

  if (session.loading) return <FullPageSpinner />;
  return (
    <PengurusShell session={session} activeId="unit-usaha" title="Catat Pembelian Stok" subtitle={session.koperasiAktif?.koperasi.nama_koperasi}>
      <div><Link href={`/dashboard/pengurus/unit-usaha/${idUnit}`} className="text-xs font-semibold text-emerald-800 hover:underline">← Kembali ke unit</Link><h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">Pembelian stok swalayan</h2><p className="mt-1 text-sm text-slate-600">Isi pemasok dan rincian barang, lalu periksa total serta saldo sebelum menyimpan.</p></div>
      {barang.loading || pembelian.loading ? <InlineSpinner label="Menyiapkan formulir pembelian..." /> : barang.error || pembelian.error ? <div role="alert" className="border border-red-200 bg-red-50 p-5 text-sm text-red-800">{barang.error ?? pembelian.error}</div> : <PembelianForm idUnit={idUnit} products={barang.items} suppliers={pembelian.suppliers} balance={pembelian.summary?.saldo_sekarang ?? 0} acting={pembelian.acting} onCreate={pembelian.create} />}
    </PengurusShell>
  );
}
