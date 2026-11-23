"use client";

import Link from "next/link";

import {
  formatNominalRingkas,
  labelPeriode,
  labelPeriodeSingkat,
} from "@/lib/simpanan";
import { formatRupiah } from "@/lib/tagihan-simpanan";
import type { MetaPagination } from "@/types/anggota";
import type {
  JenisTagihan,
  MatriksTagihan,
  StatusTagihan,
} from "@/types/simpanan";

import { AlertBox } from "../../_components/PengurusStates";

/**
 * Matriks "buku arisan": baris anggota × 12 bulan (§6.1).
 *
 * Sel kosong (`status === null`) berarti **belum ada tagihan** untuk periode
 * itu — berbeda dari "belum dibayar" yang berarti tagihan ada tetapi belum
 * disetor. Sel kosong sengaja tidak bisa diklik: tidak ada tagihan yang bisa
 * dibayar pada periode tersebut.
 *
 * Sel yang ada tagihannya adalah `Link` ke form transaksi dengan anggota dan
 * periode sudah terpilih, sehingga pertanyaan "siapa yang belum setor bulan X"
 * bisa dijawab lewat navigasi biasa (dan bisa dibuka di tab baru).
 */

const GAYA_SEL: Record<
  StatusTagihan,
  { sel: string; titik: string; label: string }
> = {
  Lunas: {
    sel: "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100",
    titik: "bg-emerald-500",
    label: "Lunas",
  },
  "Dibayar Sebagian": {
    sel: "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100",
    titik: "bg-blue-500",
    label: "Dibayar sebagian",
  },
  "Jatuh Tempo": {
    sel: "border-red-200 bg-red-50 text-red-700 hover:bg-red-100",
    titik: "bg-red-500",
    label: "Jatuh tempo",
  },
  "Belum Dibayar": {
    sel: "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100",
    titik: "bg-amber-500",
    label: "Belum dibayar",
  },
};

interface BukuArisanMatrixProps {
  matriks: MatriksTagihan | null;
  meta: MetaPagination | null;
  loading: boolean;
  error: string | null;
  jenis: JenisTagihan;
  /**
   * `null` = belum dipilih pengguna; tahun mengikuti respons server (tahun
   * berjalan menurut `Asia/Jakarta`). Setelah respons tiba, `matriks.tahun`
   * dipakai sebagai acuan tombol ‹ › dan chip tahun.
   */
  tahun: number | null;
  halaman: number;
  nominalBelumDiatur: boolean;
  onUbahJenis: (jenis: JenisTagihan) => void;
  onUbahTahun: (tahun: number) => void;
  onPindahHalaman: (halaman: number) => void;
  onMuatUlang: () => void;
  /** Tautan ke halaman pengaturan; `null` menyembunyikan pintasan. */
  pengaturanHref?: string | null;
  /** Prefix tautan detail anggota; `null` menonaktifkan tautan ke Buku Anggota. */
  anggotaHrefPrefix?: string | null;
  /** Prefix tautan pencatatan transaksi. */
  transaksiBaseHref?: string;
  /** Tampilkan tautan catat bayar pada setiap sel (izin `simpanan.record`). */
  canRecord?: boolean;
}

export default function BukuArisanMatrix({
  matriks,
  meta,
  loading,
  error,
  jenis,
  tahun,
  halaman,
  nominalBelumDiatur,
  onUbahJenis,
  onUbahTahun,
  onPindahHalaman,
  onMuatUlang,
  pengaturanHref = "/dashboard/pengurus/simpanan/pengaturan",
  anggotaHrefPrefix = "/dashboard/pengurus/anggota",
  transaksiBaseHref = "/dashboard/pengurus/simpanan/transaksi",
  canRecord = true,
}: BukuArisanMatrixProps) {
  const totalHalaman = meta ? Math.max(1, Math.ceil(meta.total / meta.limit)) : 1;
  const totalAnggota = meta?.total ?? matriks?.baris.length ?? 0;
  /** Tahun yang sedang tampil: pilihan pengguna, atau tahun dari server. */
  const tahunAktif = tahun ?? matriks?.tahun ?? null;
  const daftarTahun =
    tahunAktif === null
      ? []
      : [tahunAktif - 1, tahunAktif, tahunAktif + 1];

  return (
    <>
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-100 px-6 py-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Matriks buku arisan
              </h2>
              <p className="mt-0.5 max-w-xl text-xs text-slate-500">
                Satu sel = satu anggota pada satu bulan. Sel kosong berarti
                belum ada tagihan untuk periode itu, bukan berarti lunas.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="Jenis simpanan"
                className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5"
              >
                {(["Wajib", "Pokok"] as JenisTagihan[]).map((nilai) => (
                  <button
                    key={nilai}
                    type="button"
                    aria-pressed={jenis === nilai}
                    onClick={() => onUbahJenis(nilai)}
                    className={`rounded-md px-3 py-1 text-[11px] font-medium transition ${
                      jenis === nilai
                        ? "bg-slate-900 text-white"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {nilai}
                  </button>
                ))}
              </div>

              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white">
                <button
                  type="button"
                  aria-label="Tahun sebelumnya"
                  disabled={tahunAktif === null || loading}
                  onClick={() => tahunAktif !== null && onUbahTahun(tahunAktif - 1)}
                  className="px-2.5 py-1 text-slate-500 transition hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  ‹
                </button>
                <span className="min-w-14 text-center font-mono text-[11px] font-medium text-slate-700">
                  {tahunAktif ?? "—"}
                </span>
                <button
                  type="button"
                  aria-label="Tahun berikutnya"
                  disabled={tahunAktif === null || loading}
                  onClick={() => tahunAktif !== null && onUbahTahun(tahunAktif + 1)}
                  className="px-2.5 py-1 text-slate-500 transition hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  ›
                </button>
              </div>

              <button
                type="button"
                onClick={onMuatUlang}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50"
              >
                Muat ulang
              </button>
            </div>
          </div>

          <ul className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-slate-600">
            {(Object.keys(GAYA_SEL) as StatusTagihan[]).map((status) => (
              <li key={status} className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 rounded-full ${GAYA_SEL[status].titik}`}
                />
                {GAYA_SEL[status].label}
              </li>
            ))}
            <li className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full border border-slate-300 bg-slate-100"
              />
              Belum ada tagihan
            </li>
          </ul>

          {daftarTahun.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1">
              <span className="mr-1 text-[10px] uppercase tracking-wider text-slate-400">
                Tahun
              </span>
              {daftarTahun.map((nilai) => (
                <button
                  key={nilai}
                  type="button"
                  aria-pressed={nilai === tahunAktif}
                  onClick={() => onUbahTahun(nilai)}
                  className={`rounded-md border px-2.5 py-1 font-mono text-[11px] transition ${
                    nilai === tahunAktif
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {nilai}
                </button>
              ))}
            </div>
          )}

          {nominalBelumDiatur && (
            <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
              Nominal simpanan belum diatur, jadi belum ada tagihan yang
              dibuat. Semua sel akan tetap kosong sampai nominal pokok atau
              wajib disimpan{pengaturanHref ? (
                <>
                  {" "}di{" "}
                  <Link
                    href={pengaturanHref}
                    className="font-medium underline underline-offset-2"
                  >
                    Pengaturan
                  </Link>
                </>
              ) : null}
              .
            </p>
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
          <table className="w-full min-w-[860px] border-separate border-spacing-0 text-left">
            <caption className="sr-only">
              Matriks tagihan {jenis.toLowerCase()} per anggota dan bulan tahun{" "}
              {tahunAktif ?? "berjalan"}
            </caption>
            <thead>
              <tr>
                <th
                  scope="col"
                  className="sticky left-0 z-10 border-b border-slate-100 bg-slate-50/95 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 backdrop-blur"
                >
                  Anggota
                </th>
                {matriks?.kolom.map((periode) => (
                  <th
                    key={periode}
                    scope="col"
                    className="border-b border-slate-100 bg-slate-50/80 px-1.5 py-2.5 text-center text-[10px] font-semibold uppercase tracking-wide text-slate-500"
                  >
                    {labelPeriodeSingkat(periode).split(" ")[0]}
                  </th>
                ))}
                {!matriks && (
                  <th className="border-b border-slate-100 bg-slate-50/80 px-1.5 py-2.5 text-center text-[10px] font-semibold text-slate-300">
                    …
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {loading && !matriks ? (
                Array.from({ length: 6 }, (_, i) => (
                  <tr key={i}>
                    <td
                      colSpan={13}
                      className="sticky left-0 border-b border-slate-50 px-6 py-3"
                    >
                      <div className="h-3 w-full animate-pulse rounded bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : !matriks || matriks.baris.length === 0 ? (
                <tr>
                  <td colSpan={13} className="px-6 py-12 text-center">
                    <p className="text-sm font-semibold text-slate-900">
                      Belum ada anggota untuk ditampilkan
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Matriks terisi setelah anggota terdaftar di koperasi ini.
                    </p>
                  </td>
                </tr>
              ) : (
                matriks.baris.map((baris) => (
                  <tr key={baris.id_anggota} className="group">
                    <th
                      scope="row"
                      className="sticky left-0 z-10 border-b border-slate-50 bg-white px-4 py-2 text-left group-hover:bg-slate-50"
                    >
                      {anggotaHrefPrefix ? (
                        <Link
                          href={`${anggotaHrefPrefix}/${baris.id_anggota}`}
                          className="block max-w-40 truncate text-xs font-medium text-slate-900 underline-offset-2 hover:underline"
                          title={baris.nama}
                        >
                          {baris.nama}
                        </Link>
                      ) : (
                        <span
                          className="block max-w-40 truncate text-xs font-medium text-slate-900"
                          title={baris.nama}
                        >
                          {baris.nama}
                        </span>
                      )}
                      <span className="block font-mono text-[10px] text-slate-500">
                        {baris.no_anggota}
                      </span>
                      <span className="mt-0.5 block text-[10px] text-slate-500">
                        Sisa{" "}
                        <span className="font-medium tabular-nums text-slate-700">
                          {formatRupiah(baris.total_sisa)}
                        </span>
                      </span>
                    </th>

                    {baris.sel.map((sel) => {
                      if (sel.status === null || sel.id_tagihan === null) {
                        return (
                          <td
                            key={sel.periode}
                            className="border-b border-slate-50 px-1.5 py-2 text-center"
                          >
                            <span className="inline-flex h-8 w-full min-w-14 items-center justify-center rounded-md border border-dashed border-slate-200 bg-slate-50/60 text-[10px] text-slate-300">
                              —
                              <span className="sr-only">
                                {labelPeriode(sel.periode)}: belum ada tagihan
                              </span>
                            </span>
                          </td>
                        );
                      }

                      const gaya = GAYA_SEL[sel.status];
                      const sisa = sel.sisa ?? 0;
                      const keterangan = `${labelPeriode(sel.periode)} · ${gaya.label} · Nominal ${formatRupiah(sel.nominal ?? 0)} · Sisa ${formatRupiah(sisa)}`;

                      return (
                        <td
                          key={sel.periode}
                          className="border-b border-slate-50 px-1.5 py-2 text-center"
                        >
                          {canRecord ? (
                            <Link
                              href={`${transaksiBaseHref}?id_anggota=${baris.id_anggota}&periode=${encodeURIComponent(sel.periode)}&jenis=${jenis}`}
                              aria-label={`Catat bayar ${baris.nama}, ${keterangan}`}
                              title={keterangan}
                              className={`inline-flex h-8 w-full min-w-14 items-center justify-center rounded-md border px-1 text-[10px] font-medium tabular-nums transition focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 ${gaya.sel}`}
                            >
                              {sisa === 0 ? "Lunas" : formatNominalRingkas(sisa)}
                            </Link>
                          ) : (
                            <span
                              title={keterangan}
                              aria-label={`${baris.nama}, ${keterangan}`}
                              className={`inline-flex h-8 w-full min-w-14 items-center justify-center rounded-md border px-1 text-[10px] font-medium tabular-nums ${gaya.sel}`}
                            >
                              {sisa === 0 ? "Lunas" : formatNominalRingkas(sisa)}
                            </span>
                          )}
                        </td>
                      );
                    })}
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
              )} dari ${meta.total} anggota`
            : `${totalAnggota} anggota`}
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
