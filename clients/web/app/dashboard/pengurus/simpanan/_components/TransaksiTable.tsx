"use client";

import { formatRupiah } from "@/lib/tagihan-simpanan";
import type { MetaPagination } from "@/types/anggota";
import type {
  JenisSimpanan,
  TransaksiSimpanan,
} from "@/types/simpanan";

import { formatTanggal } from "../../_utils/format";
import { AlertBox } from "../../_components/PengurusStates";
import PemilihAnggota, { type AnggotaPilihan } from "./PemilihAnggota";

/**
 * Riwayat transaksi simpanan (§6.2, T15).
 *
 * Filter dikirim ke server (S10) agar `meta.total` dan pagination mewakili
 * seluruh riwayat, bukan hanya halaman yang tampil. Filter tanggal inklusif di
 * kedua ujung — batas itu diterapkan server, UI hanya meneruskan nilainya.
 */

export interface FilterTransaksiUI {
  jenis: JenisSimpanan | "";
  anggota: AnggotaPilihan | null;
  /** `YYYY-MM-DD`; kosong = tanpa batas. */
  dari: string;
  sampai: string;
}

export const FILTER_TRANSAKSI_KOSONG: FilterTransaksiUI = {
  jenis: "",
  anggota: null,
  dari: "",
  sampai: "",
};

const JUMLAH_KOLOM = 8;

const KELAS_INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-900 outline-none transition focus:ring-2 focus:ring-slate-200";

const KELAS_JENIS: Record<JenisSimpanan, string> = {
  Wajib: "bg-blue-600 text-white font-bold",
  Pokok: "bg-violet-600 text-white font-bold",
  Sukarela: "bg-emerald-500 text-white font-bold",
};

interface TransaksiTableProps {
  idKoperasi: number | null;
  transaksi: TransaksiSimpanan[];
  meta: MetaPagination | null;
  loading: boolean;
  error: string | null;
  filter: FilterTransaksiUI;
  onUbahFilter: (patch: Partial<FilterTransaksiUI>) => void;
  halaman: number;
  onPindahHalaman: (halaman: number) => void;
  onPilih: (transaksi: TransaksiSimpanan, pemicu: HTMLElement | null) => void;
  onMuatUlang: () => void;
}

const adaFilter = (filter: FilterTransaksiUI): boolean =>
  filter.jenis !== "" ||
  filter.anggota !== null ||
  filter.dari !== "" ||
  filter.sampai !== "";

export default function TransaksiTable({
  idKoperasi,
  transaksi,
  meta,
  loading,
  error,
  filter,
  onUbahFilter,
  halaman,
  onPindahHalaman,
  onPilih,
  onMuatUlang,
}: TransaksiTableProps) {
  const totalHalaman = meta ? Math.max(1, Math.ceil(meta.total / meta.limit)) : 1;

  return (
    <>
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-100 px-6 py-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Riwayat transaksi
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Setoran yang sudah tercatat, termasuk alokasi per bulan.
              </p>
            </div>
            {adaFilter(filter) && (
              <button
                type="button"
                onClick={() => onUbahFilter(FILTER_TRANSAKSI_KOSONG)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50"
              >
                Hapus filter
              </button>
            )}
          </div>

          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="filter-jenis-transaksi"
                className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-slate-400"
              >
                Jenis
              </label>
              <select
                id="filter-jenis-transaksi"
                value={filter.jenis}
                onChange={(event) =>
                  onUbahFilter({
                    jenis: event.target.value as JenisSimpanan | "",
                  })
                }
                className={KELAS_INPUT}
              >
                <option value="">Semua jenis</option>
                <option value="Wajib">Wajib</option>
                <option value="Pokok">Pokok</option>
                <option value="Sukarela">Sukarela</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="filter-anggota-transaksi"
                className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-slate-400"
              >
                Anggota
              </label>
              <PemilihAnggota
                idLabel="filter-anggota-transaksi"
                idKoperasi={idKoperasi}
                nilai={filter.anggota}
                onPilih={(anggota) => onUbahFilter({ anggota })}
              />
            </div>

            <div>
              <label
                htmlFor="filter-dari"
                className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-slate-400"
              >
                Dari tanggal
              </label>
              <input
                id="filter-dari"
                type="date"
                value={filter.dari}
                onChange={(event) => onUbahFilter({ dari: event.target.value })}
                className={KELAS_INPUT}
              />
            </div>

            <div>
              <label
                htmlFor="filter-sampai"
                className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-slate-400"
              >
                Sampai tanggal
              </label>
              <input
                id="filter-sampai"
                type="date"
                value={filter.sampai}
                onChange={(event) => onUbahFilter({ sampai: event.target.value })}
                className={KELAS_INPUT}
              />
            </div>
          </div>
        </div>

        {error && (
          <div className="border-b border-slate-100 px-6 py-4">
            <AlertBox tone="error">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>{error}</span>
                <button
                  type="button"
                  onClick={onMuatUlang}
                  className="rounded-md border border-red-700 bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-red-700"
                >
                  Coba lagi
                </button>
              </div>
            </AlertBox>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70">
                {[
                  "Tanggal",
                  "Anggota",
                  "Jenis",
                  "Nominal",
                  "Metode",
                  "Dicatat oleh",
                  "Referensi",
                  "",
                ].map((judul, indeks) => (
                  <th
                    key={judul || "aksi"}
                    scope="col"
                    className={`px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 ${
                      indeks === 3 ? "text-right" : ""
                    }`}
                  >
                    {judul || <span className="sr-only">Aksi</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading && transaksi.length === 0 ? (
                Array.from({ length: 5 }, (_, i) => (
                  <tr key={i} className="border-b border-slate-50">
                    <td colSpan={JUMLAH_KOLOM} className="px-4 py-3">
                      <div className="h-3 w-full animate-pulse rounded bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : transaksi.length === 0 ? (
                <tr>
                  <td colSpan={JUMLAH_KOLOM} className="px-6 py-12 text-center">
                    <p className="text-sm font-semibold text-slate-900">
                      {adaFilter(filter)
                        ? "Tidak ada transaksi yang cocok"
                        : "Belum ada transaksi"}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {adaFilter(filter)
                        ? "Coba ubah jenis, anggota, atau rentang tanggal."
                        : "Transaksi muncul di sini setelah setoran pertama dicatat."}
                    </p>
                  </td>
                </tr>
              ) : (
                transaksi.map((item) => (
                  <tr
                    key={item.id_transaksi}
                    className="cursor-pointer border-b border-slate-50 transition hover:bg-slate-50/70"
                    onClick={(event) => {
                      if ((event.target as HTMLElement).closest("a,button")) return;
                      onPilih(
                        item,
                        event.currentTarget.querySelector("button"),
                      );
                    }}
                  >
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs text-slate-700">
                      {formatTanggal(item.tanggal_bayar)}
                    </td>
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={(event) => onPilih(item, event.currentTarget)}
                        className="block max-w-44 truncate text-left text-xs font-medium text-slate-900 underline-offset-2 hover:underline"
                        aria-label={`Lihat detail transaksi ${item.nama} tanggal ${formatTanggal(
                          item.tanggal_bayar,
                        )}`}
                      >
                        {item.nama}
                      </button>
                      <span className="block font-mono text-[10px] text-slate-500">
                        {item.no_anggota}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          KELAS_JENIS[item.jenis_simpanan]
                        }`}
                      >
                        {item.jenis_simpanan}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right text-xs font-medium tabular-nums text-slate-900">
                      {formatRupiah(item.nominal)}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">
                      {item.metode}
                    </td>
                    <td className="max-w-32 truncate px-4 py-2.5 text-xs text-slate-600">
                      {item.dicatat_oleh}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[10px] text-slate-500">
                      {item.no_referensi}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={(event) => onPilih(item, event.currentTarget)}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-50"
                      >
                        Detail
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[11px] text-slate-500">
          {meta && meta.total > 0
            ? `Menampilkan ${(meta.page - 1) * meta.limit + 1}–${Math.min(
                meta.page * meta.limit,
                meta.total,
              )} dari ${meta.total} transaksi`
            : "0 transaksi"}
        </p>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onPindahHalaman(halaman - 1)}
            disabled={!meta || halaman <= 1}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Sebelumnya
          </button>
          <span className="font-mono text-[11px] text-slate-500">
            {meta ? `${meta.page} / ${totalHalaman}` : "—"}
          </span>
          <button
            type="button"
            onClick={() => onPindahHalaman(halaman + 1)}
            disabled={!meta || halaman >= totalHalaman}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Berikutnya
          </button>
        </div>
      </div>
    </>
  );
}
