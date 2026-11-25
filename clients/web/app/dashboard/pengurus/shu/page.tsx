"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { periodeTahun } from "@/lib/shu-helpers";
import { buatCsvShu } from "@/lib/shu-csv";
import { fetchKontribusiAnggotaShu } from "@/lib/shu";
import type { FilterKontribusiShu, KontribusiAnggotaShu, PeriodeShu, UrutanKontribusiShu } from "@/types/shu";
import PengurusShell from "../_components/PengurusShell";
import { BukanPengurusCard, FullPageSpinner } from "../_components/PengurusStates";
import { usePengurusSession } from "../_hooks/usePengurusSession";
import DetailKontribusiAnggotaDialog from "./_components/DetailKontribusiAnggotaDialog";
import KontribusiAnggotaTable from "./_components/KontribusiAnggotaTable";
import PenghasilanUnitTable from "./_components/PenghasilanUnitTable";
import PeriodeShuForm from "./_components/PeriodeShuForm";
import RingkasanShu from "./_components/RingkasanShu";
import { useShuData } from "./_hooks/useShuData";

function ShuContent() {
  const session = usePengurusSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  const current = periodeTahun(new Date().getFullYear());
  const [periode, setPeriode] = useState<PeriodeShu>({ tanggal_mulai: searchParams.get("mulai") ?? current.tanggal_mulai, tanggal_selesai: searchParams.get("selesai") ?? current.tanggal_selesai });
  const [searchInput, setSearchInput] = useState("");
  const [filter, setFilter] = useState<FilterKontribusiShu>({ page: 1, limit: 20, urut: "nama", arah: "asc" });
  const [selected, setSelected] = useState<KontribusiAnggotaShu | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [trigger, setTrigger] = useState<HTMLElement | null>(null);
  const idKoperasi = session.koperasiAktif?.id_koperasi ?? null;
  const data = useShuData(idKoperasi, periode, filter);
  useEffect(() => { const timer = setTimeout(() => setFilter((x) => ({ ...x, q: searchInput.trim(), page: 1 })), 300); return () => clearTimeout(timer); }, [searchInput]);
  const applyPeriod = (next: PeriodeShu) => { setPeriode(next); setFilter((x) => ({ ...x, page: 1 })); router.replace(`/dashboard/pengurus/shu?mulai=${next.tanggal_mulai}&selesai=${next.tanggal_selesai}`); };
  const exportCsv = async () => {
    if (!data.ringkasan) return;
    const token = localStorage.getItem("access_token");
    if (!token) return setExportError("Sesi berakhir. Silakan login ulang.");
    setExporting(true); setExportError(null);
    const all: KontribusiAnggotaShu[] = [];
    let page = 1;
    while (true) {
      const result = await fetchKontribusiAnggotaShu(token, idKoperasi!, periode, { page, limit: 100, urut: "nama", arah: "asc" });
      if (!result.success) { setExportError(result.error.message); setExporting(false); return; }
      all.push(...result.data);
      if (page * result.meta.limit >= result.meta.total) break;
      page += 1;
    }
    const csv = buatCsvShu({ ringkasan: data.ringkasan, unit: data.unit, anggota: all });
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = `informasi-shu-${periode.tanggal_mulai}-${periode.tanggal_selesai}.csv`; link.click(); URL.revokeObjectURL(url);
    setExporting(false);
  };
  if (session.loading) return <FullPageSpinner />;
  return <PengurusShell session={session} activeId="shu" title="Informasi Dasar SHU" subtitle={session.koperasiAktif?.koperasi.nama_koperasi}>
    {idKoperasi === null ? <BukanPengurusCard judul="Koperasi aktif tidak tersedia" deskripsi="Pilih koperasi dengan jabatan Pengurus aktif untuk membuka informasi SHU." tautanLabel="Kembali ke dashboard" tautanHref="/dashboard" /> : <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-4 border-l-4 border-amber-500 bg-amber-50 p-4 text-sm text-amber-950"><div><strong>Informasi dasar, bukan hasil pembagian SHU.</strong><p className="mt-1 text-xs">Angka ini membantu rekonsiliasi. Rumus dan nominal hak anggota tidak dihitung di halaman ini.</p></div><button type="button" onClick={() => void exportCsv()} disabled={exporting || !data.ringkasan} className="border border-amber-800 bg-white px-4 py-2 text-xs font-semibold hover:bg-amber-100 disabled:opacity-40">{exporting ? "Menyiapkan CSV…" : "Unduh semua data CSV"}</button></div>
      {exportError && <p role="alert" className="border border-red-200 bg-red-50 p-3 text-sm text-red-800">{exportError}</p>}
      <PeriodeShuForm value={periode} onApply={applyPeriod} />
      {data.loading && !data.ringkasan ? <div aria-busy="true" className="grid gap-3 sm:grid-cols-4">{[1,2,3,4].map((x) => <div key={x} className="h-24 animate-pulse bg-slate-200" />)}</div> : data.errors.ringkasan ? <ErrorState message={data.errors.ringkasan} retry={data.reload} /> : data.ringkasan && <RingkasanShu data={data.ringkasan} />}
      {data.errors.unit ? <ErrorState message={data.errors.unit} retry={data.reload} /> : <PenghasilanUnitTable rows={data.unit} />}
      <div className="flex justify-end">
        <label className="text-xs font-medium text-slate-700">Arah urutan
          <select aria-label="Arah urutan kontribusi" value={filter.arah} onChange={(event) => setFilter((value) => ({ ...value, arah: event.target.value as "asc" | "desc", page: 1 }))} className="ml-2 border border-slate-300 bg-white px-3 py-2">
            <option value="asc">Naik ↑</option>
            <option value="desc">Turun ↓</option>
          </select>
        </label>
      </div>
      <section aria-labelledby="kontribusi-anggota" className="space-y-3"><div className="flex flex-wrap items-end justify-between gap-3"><div><h2 id="kontribusi-anggota" className="font-semibold">Kontribusi anggota</h2><p className="text-xs text-slate-500">Transaksi Toko dan simpanan sukarela ditampilkan terpisah.</p></div><div className="flex flex-wrap gap-2"><label className="text-xs">Cari anggota<input type="search" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} className="ml-2 border px-3 py-2" /></label><label className="text-xs">Urutkan<select value={filter.urut} onChange={(e) => setFilter((x) => ({ ...x, urut: e.target.value as UrutanKontribusiShu, page: 1 }))} className="ml-2 border bg-white px-3 py-2"><option value="nama">Nama</option><option value="jumlah_transaksi">Jumlah transaksi</option><option value="total_transaksi">Nominal transaksi</option><option value="total_simpanan">Simpanan sukarela</option><option value="transaksi_terakhir">Transaksi terakhir</option></select></label></div></div>
        {data.errors.anggota ? <ErrorState message={data.errors.anggota} retry={data.reload} /> : data.anggota.length === 0 ? <p className="border border-dashed p-8 text-center text-sm text-slate-500">Tidak ada anggota yang cocok pada periode ini.</p> : <KontribusiAnggotaTable rows={data.anggota} onSelect={(row, element) => { setTrigger(element); setSelected(row); }} />}
        {data.meta && data.meta.total > data.meta.limit && <div className="flex items-center justify-between text-xs"><span>{data.meta.total} anggota</span><div className="flex gap-2"><button disabled={data.meta.page <= 1} onClick={() => setFilter((x) => ({ ...x, page: Math.max(1, (x.page ?? 1) - 1) }))} className="border px-3 py-2 disabled:opacity-40">Sebelumnya</button><span className="px-2 py-2">Halaman {data.meta.page}</span><button disabled={data.meta.page * data.meta.limit >= data.meta.total} onClick={() => setFilter((x) => ({ ...x, page: (x.page ?? 1) + 1 }))} className="border px-3 py-2 disabled:opacity-40">Berikutnya</button></div></div>}
      </section>{selected && <DetailKontribusiAnggotaDialog selected={selected} idKoperasi={idKoperasi} periode={periode} trigger={trigger} onClose={() => setSelected(null)} />}
    </div>}
  </PengurusShell>;
}

function ErrorState({ message, retry }: { message: string; retry: () => void }) { return <div role="alert" className="flex items-center justify-between gap-3 border border-red-200 bg-red-50 p-4 text-sm text-red-800"><span>{message}</span><button onClick={retry} className="border border-red-300 px-3 py-2 text-xs font-semibold">Coba lagi</button></div>; }
export default function ShuPage() { return <Suspense fallback={<FullPageSpinner label="Memuat informasi SHU..." />}><ShuContent /></Suspense>; }
