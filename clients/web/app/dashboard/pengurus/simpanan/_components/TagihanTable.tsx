"use client";

import Link from "next/link";

import { labelPeriode } from "@/lib/simpanan";
import { formatRupiah } from "@/lib/tagihan-simpanan";
import type { MetaPagination } from "@/types/anggota";
import type {
  JenisTagihan,
  StatusTagihan,
  TagihanSimpanan,
} from "@/types/simpanan";

import { AlertBox } from "../../_components/PengurusStates";
import { formatTanggal } from "../../_utils/format";
import StatusTagihanBadge from "./StatusTagihanBadge";

/**
 * Tabel tagihan lintas anggota (§6.1).
 *
 * Filter dan pencarian dikirim ke server (S5) — bukan disaring di klien — agar
 * `meta.total` dan pagination selalu menggambarkan seluruh data, bukan hanya
 * halaman yang sedang tampil. Komponen ini hanya mengelola tampilan; state
 * filter dimiliki halaman supaya bisa mereset halaman saat filter berubah.
 */

export interface FilterTagihanUI {
  jenis: JenisTagihan | "";
  status: StatusTagihan | "";
  /** `YYYY-MM`; kosong = semua periode. */
  periode: string;
}

export const FILTER_TAGIHAN_KOSONG: FilterTagihanUI = {
  jenis: "",
  status: "",
  periode: "",
};

const OPSI_JENIS: JenisTagihan[] = ["Wajib", "Pokok"];
const OPSI_STATUS: StatusTagihan[] = [
  "Belum Dibayar",
  "Dibayar Sebagian",
  "Jatuh Tempo",
  "Lunas",
];

/** Jumlah kolom; dipakai `colSpan` pada baris skeleton dan empty state. */
const JUMLAH_KOLOM = 11;

interface TagihanTableProps {
  tagihan: TagihanSimpanan[];
  meta: MetaPagination | null;
  loading: boolean;
  error: string | null;
  filter: FilterTagihanUI;
  /** Nilai mentah kotak pencarian; halaman yang melakukan debounce. */
  qInput: string;
  onUbahFilter: (patch: Partial<FilterTagihanUI>) => void;
  onUbahCari: (nilai: string) => void;
  onHapusFilter: () => void;
  halaman: number;
  onPindahHalaman: (halaman: number) => void;
  /**
   * `pemicu` adalah elemen yang membuka dialog, agar fokus bisa dikembalikan
   * ke sana saat dialog ditutup (pengguna keyboard tidak kehilangan posisi).
   */
  onPilih: (tagihan: TagihanSimpanan, pemicu: HTMLElement | null) => void;
  onMuatUlang: () => void;
  /** Kedua nominal masih 0 → tabel memang belum punya isi. */
  nominalBelumDiatur: boolean;
  /** Tautan pengaturan simpanan; `null` menyembunyikan pintasan saat belum diatur. */
  pengaturanHref?: string | null;
  /** Prefix route tab transaksi (mis. `/dashboard/pengurus/simpanan/transaksi`). */
  transaksiBaseHref?: string;
  /** Tampilkan tombol "Catat Bayar" (memerlukan izin `simpanan.record`). */
  canRecord?: boolean;
}

const adaFilter = (filter: FilterTagihanUI, qInput: string): boolean =>
  filter.jenis !== "" ||
  filter.status !== "" ||
  filter.periode !== "" ||
  qInput.trim() !== "";

const kelasInput =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:ring-2 focus:ring-slate-200";

function SelKosong({
  nominalBelumDiatur,
  terfilter,
  onHapusFilter,
  pengaturanHref,
}: {
  nominalBelumDiatur: boolean;
  terfilter: boolean;
  onHapusFilter: () => void;
  pengaturanHref?: string | null;
}) {
  const judul = nominalBelumDiatur
    ? "Belum ada tagihan"
    : terfilter
      ? "Tidak ada tagihan yang cocok"
      : "Belum ada tagihan";

  const keterangan = nominalBelumDiatur
    ? "Nominal simpanan pokok dan wajib masih Rp 0, sehingga belum ada yang ditagihkan. Atur nominal pada keterangan di atas untuk mulai membuat tagihan."
    : terfilter
      ? "Coba ubah jenis, status, periode, atau kata kunci pencarian."
      : "Belum ada tagihan tercatat untuk koperasi ini. Tagihan muncul saat nominal simpanan berlaku untuk periode yang berjalan.";

  return (
    <tr>
      <td colSpan={JUMLAH_KOLOM} className="px-6 py-12">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-lg text-slate-400">
            —
          </div>
          <p className="mt-4 text-sm font-semibold text-slate-900">{judul}</p>
          <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-500">
            {keterangan}
          </p>
          {nominalBelumDiatur ? (
            pengaturanHref ? (
              <Link
                href={pengaturanHref}
                className="mt-4 text-xs font-medium text-slate-900 underline underline-offset-2 transition hover:text-slate-600"
              >
                Atur nominal simpanan
              </Link>
            ) : null
          ) : terfilter ? (
            <button
              type="button"
              onClick={onHapusFilter}
              className="mt-6 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white transition hover:bg-slate-800"
            >
              Hapus filter
            </button>
          ) : null}
        </div>
      </td>
    </tr>
  );
}

export default function TagihanTable({
  tagihan,
  meta,
  loading,
  error,
  filter,
  qInput,
  onUbahFilter,
  onUbahCari,
  onHapusFilter,
  halaman,
  onPindahHalaman,
  onPilih,
  onMuatUlang,
  nominalBelumDiatur,
  pengaturanHref = "/dashboard/pengurus/simpanan/pengaturan",
  transaksiBaseHref = "/dashboard/pengurus/simpanan/transaksi",
  canRecord = true,
}: TagihanTableProps) {
  const total = meta?.total ?? tagihan.length;
  const totalHalaman = meta ? Math.max(1, Math.ceil(meta.total / meta.limit)) : 1;
  const terfilter = adaFilter(filter, qInput);

  /** Baris skeleton hanya saat belum ada data; saat menyegarkan, baris lama dipertahankan. */
  const tampilkanSkeleton = loading && tagihan.length === 0;

  return (
    <>
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-100 px-6 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Daftar tagihan
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Klik baris atau nama anggota untuk melihat rincian tagihan.
              </p>
            </div>
            <span className="hidden rounded-md bg-slate-100 px-2.5 py-1 font-mono text-[11px] text-slate-600 sm:inline">
              {loading && tagihan.length > 0 ? "Memperbarui…" : `${total} entri`}
            </span>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="filter-jenis-tagihan"
                className="mb-1 block text-[11px] font-medium text-slate-600"
              >
                Jenis simpanan
              </label>
              <select
                id="filter-jenis-tagihan"
                value={filter.jenis}
                onChange={(e) =>
                  onUbahFilter({
                    jenis: e.target.value as JenisTagihan | "",
                  })
                }
                className={kelasInput}
              >
                <option value="">Semua jenis</option>
                {OPSI_JENIS.map((jenis) => (
                  <option key={jenis} value={jenis}>
                    {jenis}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="filter-status-tagihan"
                className="mb-1 block text-[11px] font-medium text-slate-600"
              >
                Status
              </label>
              <select
                id="filter-status-tagihan"
                value={filter.status}
                onChange={(e) =>
                  onUbahFilter({
                    status: e.target.value as StatusTagihan | "",
                  })
                }
                className={kelasInput}
              >
                <option value="">Semua status</option>
                {OPSI_STATUS.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="filter-periode-tagihan"
                className="mb-1 block text-[11px] font-medium text-slate-600"
              >
                Periode
              </label>
              <input
                id="filter-periode-tagihan"
                type="month"
                value={filter.periode}
                onChange={(e) => onUbahFilter({ periode: e.target.value })}
                className={kelasInput}
              />
            </div>

            <div>
              <label
                htmlFor="cari-tagihan"
                className="mb-1 block text-[11px] font-medium text-slate-600"
              >
                Cari anggota
              </label>
              <input
                id="cari-tagihan"
                type="search"
                value={qInput}
                onChange={(e) => onUbahCari(e.target.value)}
                placeholder="Nama, no. anggota, atau no. tagihan"
                className={kelasInput}
              />
            </div>
          </div>

          {terfilter && (
            <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
              <p className="text-[11px] text-slate-500">
                Filter aktif — hasil dan jumlah entri mengikuti filter.
              </p>
              <button
                type="button"
                onClick={onHapusFilter}
                className="rounded-lg px-2 py-1.5 text-[11px] font-medium text-slate-500 transition hover:text-slate-900"
              >
                Reset filter
              </button>
            </div>
          )}
        </div>

        {error && (
          <div className="border-b border-slate-100 px-6 py-4">
            <AlertBox tone="error">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>{error}</span>
                <button
                  type="button"
                  onClick={onMuatUlang}
                  className="rounded-md border border-red-300 bg-white px-2.5 py-1 text-[11px] font-medium text-red-800 transition hover:bg-red-100"
                >
                  Coba lagi
                </button>
              </div>
            </AlertBox>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left" aria-busy={loading}>
            <caption className="sr-only">
              Daftar tagihan simpanan seluruh anggota koperasi aktif
            </caption>
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                {[
                  "Nama",
                  "No. Anggota",
                  "Jenis",
                  "Periode",
                  "Nominal",
                  "Terbayar",
                  "Sisa",
                  "Jatuh Tempo",
                  "Status",
                  "Bayar Terakhir",
                  "",
                ].map((judul, i) => (
                  <th
                    key={`${judul}-${i}`}
                    scope="col"
                    className={`whitespace-nowrap px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 ${
                      i >= 4 && i <= 6 ? "text-right" : ""
                    }`}
                  >
                    {judul || <span className="sr-only">Aksi</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tampilkanSkeleton ? (
                Array.from({ length: 6 }, (_, i) => (
                  <tr
                    key={i}
                    className="border-b border-slate-50 last:border-0"
                  >
                    <td colSpan={JUMLAH_KOLOM} className="px-6 py-3">
                      <div className="h-3 w-full animate-pulse rounded bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : tagihan.length === 0 ? (
                <SelKosong
                  nominalBelumDiatur={nominalBelumDiatur}
                  terfilter={terfilter}
                  onHapusFilter={onHapusFilter}
                  pengaturanHref={pengaturanHref}
                />
              ) : (
                tagihan.map((item) => (
                  <tr
                    key={item.id_tagihan}
                    className="cursor-pointer border-b border-slate-50 transition last:border-0 hover:bg-slate-50/60"
                    onClick={(event) => {
                      // Tautan/tombol di dalam baris punya aksi sendiri.
                      if (
                        (event.target as HTMLElement).closest("a,button")
                      ) {
                        return;
                      }
                      // Fokus dikembalikan ke tombol nama pada baris ini,
                      // karena baris tabel sendiri tidak dapat menerima fokus.
                      onPilih(
                        item,
                        event.currentTarget.querySelector("button"),
                      );
                    }}
                  >
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={(event) =>
                          onPilih(item, event.currentTarget)
                        }
                        aria-label={`Lihat detail tagihan ${item.nama} periode ${labelPeriode(item.periode)}`}
                        className="rounded text-left text-xs font-medium text-slate-900 underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-300"
                      >
                        {item.nama}
                      </button>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-slate-500">
                      {item.no_anggota}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                      {item.jenis_simpanan}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                      {labelPeriode(item.periode)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-xs tabular-nums text-slate-700">
                      {formatRupiah(item.nominal)}
                    </td>
                    <td
                      className={`whitespace-nowrap px-4 py-3 text-right text-xs tabular-nums ${
                        item.terbayar > 0
                          ? "text-emerald-700"
                          : "text-slate-500"
                      }`}
                    >
                      {formatRupiah(item.terbayar)}
                    </td>
                    <td
                      className={`whitespace-nowrap px-4 py-3 text-right text-xs tabular-nums ${
                        item.sisa > 0
                          ? "font-semibold text-slate-900"
                          : "text-slate-400"
                      }`}
                    >
                      {formatRupiah(item.sisa)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                      {formatTanggal(item.jatuh_tempo)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <StatusTagihanBadge status={item.status} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                      {item.tanggal_bayar_terakhir
                        ? formatTanggal(item.tanggal_bayar_terakhir)
                        : "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={(event) =>
                            onPilih(item, event.currentTarget)
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-50"
                        >
                          Detail
                        </button>
                        {canRecord && (
                          <Link
                            href={`${transaksiBaseHref}?id_anggota=${item.id_anggota}&periode=${encodeURIComponent(item.periode)}&jenis=${item.jenis_simpanan}`}
                            className="rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-white transition hover:bg-slate-800"
                          >
                            Catat Bayar
                          </Link>
                        )}
                      </div>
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
              )} dari ${meta.total} tagihan`
            : `${tagihan.length} tagihan ditampilkan`}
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
