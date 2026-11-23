"use client";

import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";

import { labelPeriode } from "@/lib/simpanan";
import { formatRupiah } from "@/lib/tagihan-simpanan";
import type { TagihanSimpanan } from "@/types/simpanan";

import { AlertBox } from "../../_components/PengurusStates";
import { formatTanggal } from "../../_utils/format";
import { useSimpananAnggota } from "../_hooks/useSimpananAnggota";
import StatusTagihanBadge from "./StatusTagihanBadge";

/**
 * Dialog detail satu tagihan, lengkap dengan riwayat pembayarannya.
 *
 * Komponen ini **hanya dipasang saat dibuka** (lihat `page.tsx`), sehingga
 * setiap kali dialog dibuka S8 dimuat ulang — tidak ada riwayat basi dari
 * pembukaan sebelumnya. Konsekuensinya komponen tidak perlu menangani
 * `tagihan === null`.
 *
 * Sumber data:
 * - identitas anggota + riwayat transaksi → S8 (`useSimpananAnggota`);
 * - rincian tagihan → versi S8 bila tagihan masih outstanding (lebih baru),
 *   selain itu baris S5 yang dikirim pemanggil (tagihan lunas tidak muncul di
 *   `tagihan_outstanding`).
 *
 * Riwayat S8 hanya 10 transaksi terbaru anggota, bukan seluruh riwayat
 * tagihan. Karena itu total alokasi yang tampil bisa lebih kecil dari
 * `terbayar`; selisihnya dijelaskan secara eksplisit, tidak didiamkan.
 *
 * Perilaku keyboard: `Esc` menutup; fokus dikurung di dalam dialog selama
 * terbuka; fokus awal jatuh ke tombol tutup. Pengembalian fokus ke elemen
 * pemicu dilakukan pemanggil (`page.tsx`), karena hanya pemanggil yang tahu
 * elemen mana yang membuka dialog.
 */
interface DetailTagihanDialogProps {
  tagihan: TagihanSimpanan;
  idKoperasi: number | null;
  onTutup: () => void;
  /** Prefix tautan ke detail anggota; `null` menyembunyikan tombol "Buka Buku Anggota". */
  anggotaHrefPrefix?: string | null;
  /** Prefix tautan ke tab pencatatan transaksi. */
  transaksiBaseHref?: string;
  /** Tampilkan tombol "Catat Bayar" (memerlukan izin `simpanan.record`). */
  canRecord?: boolean;
}

function Baris({ label, nilai }: { label: string; nilai: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-100 py-2.5 last:border-0">
      <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
        {label}
      </dt>
      <dd className="text-right text-xs text-slate-900">{nilai}</dd>
    </div>
  );
}

export default function DetailTagihanDialog({
  tagihan,
  idKoperasi,
  onTutup,
  anggotaHrefPrefix = "/dashboard/pengurus/anggota",
  transaksiBaseHref = "/dashboard/pengurus/simpanan/transaksi",
  canRecord = true,
}: DetailTagihanDialogProps) {
  const { data, loading, error, reload } = useSimpananAnggota(
    idKoperasi,
    tagihan.id_anggota,
  );

  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    /** Fokus dikurung di dalam dialog selama terbuka (`aria-modal`). */
    const fokusable = (): HTMLElement[] => {
      const panel = panelRef.current;
      if (!panel) return [];

      return Array.from(
        panel.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((elemen) => elemen.offsetParent !== null);
    };

    const tanganiTombol = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onTutup();
        return;
      }

      if (event.key !== "Tab") return;

      const daftar = fokusable();
      if (daftar.length === 0) return;

      const pertama = daftar[0];
      const terakhir = daftar[daftar.length - 1];
      const aktif = document.activeElement;

      if (!panelRef.current?.contains(aktif)) {
        event.preventDefault();
        pertama.focus();
        return;
      }

      if (event.shiftKey && aktif === pertama) {
        event.preventDefault();
        terakhir.focus();
      } else if (!event.shiftKey && aktif === terakhir) {
        event.preventDefault();
        pertama.focus();
      }
    };

    document.addEventListener("keydown", tanganiTombol);
    return () => document.removeEventListener("keydown", tanganiTombol);
  }, [onTutup]);

  useEffect(() => {
    const sebelumnya = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = sebelumnya;
    };
  }, []);

  /**
   * Rincian terbaru dari S8 bila tagihan masih punya sisa; tagihan lunas tidak
   * ikut di `tagihan_outstanding`, jadi baris S5 yang dipakai.
   */
  const rincianS8 =
    data?.tagihan_outstanding.find(
      (baris) => baris.id_tagihan === tagihan.id_tagihan,
    ) ?? null;
  const rincian = rincianS8 ?? tagihan;
  const anggota = data?.anggota ?? null;

  /** Alokasi milik tagihan ini pada 10 transaksi terbaru anggota. */
  const pembayaran = (data?.riwayat_transaksi ?? [])
    .map((transaksi) => ({
      transaksi,
      nominal: transaksi.alokasi
        .filter((alokasi) => alokasi.id_tagihan === tagihan.id_tagihan)
        .reduce((jumlah, alokasi) => jumlah + alokasi.nominal, 0),
    }))
    .filter((baris) => baris.nominal > 0);

  const tercatat = pembayaran.reduce((jumlah, baris) => jumlah + baris.nominal, 0);
  const selisih = Math.max(0, rincian.terbayar - tercatat);

  const tautanTransaksi = `${transaksiBaseHref}?id_anggota=${tagihan.id_anggota}&periode=${encodeURIComponent(tagihan.periode)}&jenis=${tagihan.jenis_simpanan}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 sm:items-center"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onTutup();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="judul-detail-tagihan"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
          <div className="min-w-0">
            <h2
              id="judul-detail-tagihan"
              className="text-sm font-semibold text-slate-900"
            >
              Detail tagihan
            </h2>
            <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500">
              {tagihan.no_tagihan}
            </p>
          </div>
          <button
            type="button"
            autoFocus
            onClick={onTutup}
            aria-label="Tutup detail tagihan"
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-sm leading-none text-slate-500 transition hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-300"
          >
            ×
          </button>
        </div>

        <div className="px-5 py-4">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">
                {anggota?.nama ?? tagihan.nama}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                {anggota?.no_anggota ?? tagihan.no_anggota}
              </p>
              {anggota && (
                <p className="mt-1 text-[11px] text-slate-500">
                  Anggota {anggota.status_keanggotaan.toLowerCase()} · sejak{" "}
                  {formatTanggal(anggota.tanggal_masuk)}
                </p>
              )}
            </div>
            <StatusTagihanBadge status={rincian.status} />
          </div>

          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50/60 p-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Sisa tagihan
            </p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900">
              {formatRupiah(rincian.sisa)}
            </p>
          </div>

          <dl className="mt-3">
            <Baris label="Jenis" nilai={rincian.jenis_simpanan} />
            <Baris label="Periode" nilai={labelPeriode(rincian.periode)} />
            <Baris label="Nominal" nilai={formatRupiah(rincian.nominal)} />
            <Baris
              label="Terbayar"
              nilai={
                <span
                  className={
                    rincian.terbayar > 0 ? "text-emerald-700" : "text-slate-500"
                  }
                >
                  {formatRupiah(rincian.terbayar)}
                </span>
              }
            />
            <Baris label="Sisa" nilai={formatRupiah(rincian.sisa)} />
            <Baris
              label="Jatuh tempo"
              nilai={formatTanggal(rincian.jatuh_tempo)}
            />
            <Baris
              label="Bayar terakhir"
              nilai={
                rincian.tanggal_bayar_terakhir
                  ? formatTanggal(rincian.tanggal_bayar_terakhir)
                  : "Belum ada pembayaran"
              }
            />
          </dl>

          <div className="mt-5 border-t border-slate-100 pt-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-900">
                Riwayat pembayaran
              </h3>
              {data && (
                <span className="text-[10px] text-slate-500">
                  Dari 10 transaksi terbaru anggota
                </span>
              )}
            </div>

            {loading ? (
              <div
                role="status"
                aria-live="polite"
                aria-busy="true"
                className="mt-3 space-y-2"
              >
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-12 animate-pulse rounded-lg bg-slate-100"
                  />
                ))}
                <span className="sr-only">Memuat riwayat pembayaran…</span>
              </div>
            ) : error ? (
              <div className="mt-3">
                <AlertBox tone="error">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>{error}</span>
                    <button
                      type="button"
                      onClick={reload}
                      className="rounded-md border border-red-300 bg-white px-2.5 py-1 text-[11px] font-medium text-red-800 transition hover:bg-red-100"
                    >
                      Coba lagi
                    </button>
                  </div>
                </AlertBox>
              </div>
            ) : pembayaran.length === 0 ? (
              <p className="mt-3 rounded-lg border border-dashed border-slate-200 px-3 py-4 text-center text-[11px] leading-relaxed text-slate-500">
                {rincian.terbayar > 0
                  ? `Pembayaran sebesar ${formatRupiah(rincian.terbayar)} tercatat lebih awal dan tidak termasuk 10 transaksi terbaru anggota ini.`
                  : "Belum ada pembayaran pada tagihan ini."}
              </p>
            ) : (
              <>
                <ul className="mt-3 divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200">
                  {pembayaran.map(({ transaksi, nominal }) => (
                    <li
                      key={transaksi.id_transaksi}
                      className="flex items-start justify-between gap-3 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-900">
                          {formatTanggal(transaksi.tanggal_bayar)}
                        </p>
                        <p className="mt-0.5 truncate font-mono text-[10px] text-slate-500">
                          {transaksi.no_referensi} · {transaksi.metode}
                        </p>
                        <p className="mt-0.5 truncate text-[10px] text-slate-500">
                          Dicatat oleh {transaksi.dicatat_oleh}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-medium tabular-nums text-emerald-700">
                        {formatRupiah(nominal)}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                  Total alokasi pada daftar ini:{" "}
                  <span className="font-medium tabular-nums text-slate-700">
                    {formatRupiah(tercatat)}
                  </span>
                  {selisih > 0 && (
                    <>
                      {" "}
                      · {formatRupiah(selisih)} dibayar lebih awal dan tidak
                      termasuk 10 transaksi terbaru.
                    </>
                  )}
                </p>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 px-5 py-4">
          {anggotaHrefPrefix && (
            <Link
              href={`${anggotaHrefPrefix}/${tagihan.id_anggota}`}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[11px] font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Buka Buku Anggota
            </Link>
          )}
          {canRecord ? (
            <Link
              href={tautanTransaksi}
              className="rounded-lg bg-slate-900 px-3 py-2 text-[11px] font-medium text-white transition hover:bg-slate-800"
            >
              Catat Bayar
            </Link>
          ) : (
            <button
              type="button"
              onClick={onTutup}
              className="rounded-lg bg-slate-900 px-3 py-2 text-[11px] font-medium text-white transition hover:bg-slate-800"
            >
              Tutup
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
