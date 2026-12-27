"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { periodeTahun } from "@/lib/shu-helpers";
import { buatCsvShu } from "@/lib/shu-csv";
import { bangunPerbandinganUnit } from "@/lib/shu-perbandingan";
import {
  fetchDetailKontribusiAnggotaShu,
  fetchKontribusiAnggotaShu,
} from "@/lib/shu";
import type {
  DetailKontribusiAnggotaShu,
  FilterKontribusiShu,
  KontribusiAnggotaShu,
  PeriodeShu,
  UrutanKontribusiShu,
} from "@/types/shu";
import DetailKontribusiAnggotaDialog from "../../pengurus/shu/_components/DetailKontribusiAnggotaDialog";
import KontribusiAnggotaTable from "../../pengurus/shu/_components/KontribusiAnggotaTable";
import PenghasilanUnitTable from "../../pengurus/shu/_components/PenghasilanUnitTable";
import PeriodeShuForm from "../../pengurus/shu/_components/PeriodeShuForm";
import RingkasanShu from "../../pengurus/shu/_components/RingkasanShu";
import { useShuData } from "../../pengurus/shu/_hooks/useShuData";

interface ShuInformasiWorkspaceProps {
  idKoperasi: number;
  basePath: string;
}

function ErrorState({
  message,
  retry,
}: {
  message: string;
  retry: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex items-center justify-between gap-3 rounded-[16px] border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
    >
      <span>{message}</span>
      <button
        onClick={retry}
        className="rounded-[9px] border border-red-700 bg-red-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-red-700 transition cursor-pointer"
      >
        Coba lagi
      </button>
    </div>
  );
}

export default function ShuInformasiWorkspace({
  idKoperasi,
  basePath,
}: ShuInformasiWorkspaceProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const current = periodeTahun(new Date().getFullYear());
  const [periode, setPeriode] = useState<PeriodeShu>({
    tanggal_mulai: searchParams.get("mulai") ?? current.tanggal_mulai,
    tanggal_selesai: searchParams.get("selesai") ?? current.tanggal_selesai,
  });
  const [searchInput, setSearchInput] = useState("");
  const [filter, setFilter] = useState<FilterKontribusiShu>({
    page: 1,
    limit: 20,
    urut: "nama",
    arah: "asc",
  });
  const [selected, setSelected] = useState<KontribusiAnggotaShu | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [trigger, setTrigger] = useState<HTMLElement | null>(null);
  const data = useShuData(idKoperasi, periode, filter);

  useEffect(() => {
    const timer = setTimeout(
      () => setFilter((x) => ({ ...x, q: searchInput.trim(), page: 1 })),
      300,
    );
    return () => clearTimeout(timer);
  }, [searchInput]);

  const applyPeriod = (next: PeriodeShu) => {
    setPeriode(next);
    setFilter((x) => ({ ...x, page: 1 }));
    router.replace(
      `${basePath}?mulai=${next.tanggal_mulai}&selesai=${next.tanggal_selesai}`,
    );
  };

  const exportCsv = async () => {
    if (!data.ringkasan) return;
    const token = localStorage.getItem("access_token");
    if (!token) return setExportError("Sesi berakhir. Silakan login ulang.");
    setExporting(true);
    setExportError(null);
    const all: KontribusiAnggotaShu[] = [];
    let page = 1;
    while (true) {
      const result = await fetchKontribusiAnggotaShu(
        token,
        idKoperasi,
        periode,
        { page, limit: 100, urut: "nama", arah: "asc" },
      );
      if (!result.success) {
        setExportError(result.error.message);
        setExporting(false);
        return;
      }
      all.push(...result.data);
      if (page * result.meta.limit >= result.meta.total) break;
      page += 1;
    }

    const detail: DetailKontribusiAnggotaShu[] = [];
    for (const anggota of all) {
      if (anggota.transaksi_toko.jumlah_transaksi === 0) continue;
      const result = await fetchDetailKontribusiAnggotaShu(
        token,
        idKoperasi,
        anggota.id_anggota,
        periode,
      );
      if (!result.success) {
        setExportError(result.error.message);
        setExporting(false);
        return;
      }
      detail.push(result.data);
    }

    const csv = buatCsvShu({
      ringkasan: data.ringkasan,
      periode,
      unit: data.unit,
      anggota: all,
      perbandingan: bangunPerbandinganUnit(data.unit, detail),
    });
    const url = URL.createObjectURL(
      new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `informasi-shu-${periode.tanggal_mulai}-${periode.tanggal_selesai}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    setExporting(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-[18px] border border-amber-200/80 bg-amber-50/90 p-5 text-sm text-amber-950 shadow-xs">
        <div>
          <strong className="font-bold">
            Informasi dasar, bukan hasil pembagian SHU.
          </strong>
          <p className="mt-1 text-xs text-amber-900">
            Angka ini membantu rekonsiliasi. Rumus dan nominal hak anggota tidak
            dihitung di halaman ini.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void exportCsv()}
          disabled={exporting || !data.ringkasan}
          className="rounded-[10px] border border-amber-300 bg-white px-4 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-40 transition cursor-pointer"
        >
          {exporting ? "Menyiapkan CSV…" : "Unduh semua data CSV"}
        </button>
      </div>

      {exportError && (
        <p
          role="alert"
          className="rounded-[14px] border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800"
        >
          {exportError}
        </p>
      )}

      <PeriodeShuForm value={periode} onApply={applyPeriod} />

      {data.loading && !data.ringkasan ? (
        <div aria-busy="true" className="grid gap-4 sm:grid-cols-4">
          {[1, 2, 3, 4].map((x) => (
            <div
              key={x}
              className="h-24 animate-pulse rounded-[18px] bg-slate-200/70"
            />
          ))}
        </div>
      ) : data.errors.ringkasan ? (
        <ErrorState message={data.errors.ringkasan} retry={data.reload} />
      ) : (
        data.ringkasan && <RingkasanShu data={data.ringkasan} />
      )}

      {data.errors.unit ? (
        <ErrorState message={data.errors.unit} retry={data.reload} />
      ) : (
        <PenghasilanUnitTable rows={data.unit} />
      )}

      <div className="flex justify-end">
        <label className="text-xs font-semibold text-slate-600">
          Arah urutan
          <select
            aria-label="Arah urutan kontribusi"
            value={filter.arah}
            onChange={(event) =>
              setFilter((value) => ({
                ...value,
                arah: event.target.value as "asc" | "desc",
                page: 1,
              }))
            }
            className="ml-2 h-9 rounded-[10px] border border-slate-200 bg-white px-3 text-xs font-medium text-[#0B1120] outline-none focus:border-[#0B1120]"
          >
            <option value="asc">Naik ↑</option>
            <option value="desc">Turun ↓</option>
          </select>
        </label>
      </div>

      <section aria-labelledby="kontribusi-anggota" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3 rounded-[18px] border border-slate-200/70 bg-white p-5 shadow-[0_10px_28px_-16px_rgba(15,23,42,0.08)]">
          <div>
            <h2
              id="kontribusi-anggota"
              className="text-[15px] font-bold text-[#0B1120]"
            >
              Kontribusi anggota
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Transaksi Toko dan simpanan sukarela ditampilkan terpisah.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <label className="text-xs font-semibold text-slate-600">
              Cari anggota
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="ml-2 h-9 rounded-[10px] border border-slate-200 bg-white px-3 text-xs font-normal outline-none focus:border-[#0B1120]"
              />
            </label>
            <label className="text-xs font-semibold text-slate-600">
              Urutkan
              <select
                value={filter.urut}
                onChange={(e) =>
                  setFilter((x) => ({
                    ...x,
                    urut: e.target.value as UrutanKontribusiShu,
                    page: 1,
                  }))
                }
                className="ml-2 h-9 rounded-[10px] border border-slate-200 bg-white px-3 text-xs font-normal outline-none focus:border-[#0B1120]"
              >
                <option value="nama">Nama</option>
                <option value="jumlah_transaksi">Jumlah transaksi</option>
                <option value="total_transaksi">Nominal transaksi</option>
                <option value="total_simpanan">Simpanan sukarela</option>
                <option value="transaksi_terakhir">Transaksi terakhir</option>
              </select>
            </label>
          </div>
        </div>

        {data.errors.anggota ? (
          <ErrorState message={data.errors.anggota} retry={data.reload} />
        ) : data.anggota.length === 0 ? (
          <p className="rounded-[20px] border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            Tidak ada anggota yang cocok pada periode ini.
          </p>
        ) : (
          <KontribusiAnggotaTable
            rows={data.anggota}
            onSelect={(row, element) => {
              setTrigger(element);
              setSelected(row);
            }}
          />
        )}

        {data.meta && data.meta.total > data.meta.limit && (
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>{data.meta.total} anggota</span>
            <div className="flex gap-2">
              <button
                disabled={data.meta.page <= 1}
                onClick={() =>
                  setFilter((x) => ({
                    ...x,
                    page: Math.max(1, (x.page ?? 1) - 1),
                  }))
                }
                className="rounded-[9px] border border-slate-200 bg-white px-3.5 py-2 font-semibold hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                Sebelumnya
              </button>
              <span className="px-2 py-2">Halaman {data.meta.page}</span>
              <button
                disabled={data.meta.page * data.meta.limit >= data.meta.total}
                onClick={() =>
                  setFilter((x) => ({ ...x, page: (x.page ?? 1) + 1 }))
                }
                className="rounded-[9px] border border-slate-200 bg-white px-3.5 py-2 font-semibold hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}
      </section>

      {selected && (
        <DetailKontribusiAnggotaDialog
          selected={selected}
          idKoperasi={idKoperasi}
          periode={periode}
          trigger={trigger}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
