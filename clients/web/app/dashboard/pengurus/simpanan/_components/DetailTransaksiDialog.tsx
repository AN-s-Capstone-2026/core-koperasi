"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";

import type { HasilAksi } from "@/lib/simpanan";
import { formatRupiah } from "@/lib/tagihan-simpanan";
import type { TransaksiSimpanan } from "@/types/simpanan";

import { formatTanggal } from "../../_utils/format";
import { AlertBox } from "../../_components/PengurusStates";

/**
 * Bukti satu transaksi (T15), diambil dari S11 agar memuat **seluruh** alokasi.
 *
 * Baris S10 sengaja boleh datang tanpa `alokasi` (kontrak mengizinkan daftar
 * lebih ringkas), jadi dialog selalu memuat ulang detail saat dibuka. Data
 * baris (`awal`) hanya dipakai untuk menampilkan kerangka selama S11 berjalan.
 */

interface DetailTransaksiDialogProps {
  idTransaksi: number;
  /** Baris dari S10; boleh `null` bila dibuka dari toast setelah submit. */
  awal: TransaksiSimpanan | null;
  ambilDetail: (id: number) => Promise<HasilAksi<TransaksiSimpanan>>;
  onTutup: () => void;
  /** Prefix tautan detail anggota; `null` menyembunyikan tombol "Buka Buku Anggota". */
  anggotaHrefPrefix?: string | null;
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

export default function DetailTransaksiDialog({
  idTransaksi,
  awal,
  ambilDetail,
  onTutup,
  anggotaHrefPrefix = "/dashboard/pengurus/anggota",
}: DetailTransaksiDialogProps) {
  const [data, setData] = useState<TransaksiSimpanan | null>(awal);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState<string | null>(null);

  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let batal = false;

    void (async () => {
      const hasil = await ambilDetail(idTransaksi);
      if (batal) return;

      if (hasil.ok) {
        setData(hasil.data);
        setGalat(null);
      } else {
        setGalat(hasil.message);
      }
      setMemuat(false);
    })();

    return () => {
      batal = true;
    };
  }, [idTransaksi, ambilDetail]);

  useEffect(() => {
    const fokusable = (): HTMLElement[] => {
      const panel = panelRef.current;
      if (!panel) return [];
      return Array.from(
        panel.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((elemen) => elemen.offsetParent !== null);
    };

    const tangani = (event: KeyboardEvent) => {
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

    document.addEventListener("keydown", tangani);
    return () => document.removeEventListener("keydown", tangani);
  }, [onTutup]);

  useEffect(() => {
    const sebelumnya = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = sebelumnya;
    };
  }, []);

  const transaksi = data ?? awal;
  const totalAlokasi = (transaksi?.alokasi ?? []).reduce(
    (jumlah, baris) => jumlah + baris.nominal,
    0,
  );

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
        aria-labelledby="judul-bukti-transaksi"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
          <div className="min-w-0">
            <h2
              id="judul-bukti-transaksi"
              className="text-sm font-semibold text-slate-900"
            >
              Bukti transaksi
            </h2>
            <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500">
              {transaksi?.no_referensi ?? `#${idTransaksi}`}
            </p>
          </div>
          <button
            type="button"
            autoFocus
            onClick={onTutup}
            aria-label="Tutup bukti transaksi"
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-sm leading-none text-slate-500 transition hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-300"
          >
            ×
          </button>
        </div>

        <div className="px-5 py-4">
          {galat && (
            <div className="mb-3">
              <AlertBox tone="error">{galat}</AlertBox>
            </div>
          )}

          {!transaksi ? (
            <div
              role="status"
              aria-busy={memuat}
              className="space-y-2"
            >
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-8 animate-pulse rounded-lg bg-slate-100"
                />
              ))}
              <span className="sr-only">Memuat bukti transaksi…</span>
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {transaksi.nama}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                    {transaksi.no_anggota}
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-700">
                  {transaksi.jenis_simpanan}
                </span>
              </div>

              <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50/60 p-4">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Nominal
                </p>
                <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900">
                  {formatRupiah(transaksi.nominal)}
                </p>
              </div>

              <dl className="mt-3">
                <Baris
                  label="Tanggal bayar"
                  nilai={formatTanggal(transaksi.tanggal_bayar)}
                />
                <Baris label="Metode" nilai={transaksi.metode} />
                <Baris label="Dicatat oleh" nilai={transaksi.dicatat_oleh} />
                <Baris
                  label="Catatan"
                  nilai={transaksi.catatan ?? "—"}
                />
                {transaksi.jenis_simpanan === "Sukarela" && (
                  <>
                    <Baris
                      label="Saldo sebelum"
                      nilai={
                        transaksi.saldo_sebelum === null
                          ? "—"
                          : formatRupiah(transaksi.saldo_sebelum)
                      }
                    />
                    <Baris
                      label="Saldo sesudah"
                      nilai={
                        transaksi.saldo_sesudah === null
                          ? "—"
                          : formatRupiah(transaksi.saldo_sesudah)
                      }
                    />
                  </>
                )}
              </dl>

              <div className="mt-5 border-t border-slate-100 pt-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-xs font-semibold text-slate-900">
                    Alokasi pembayaran
                  </h3>
                  {transaksi.alokasi.length > 0 && (
                    <span className="text-[10px] text-slate-500">
                      Total alokasi{" "}
                      <span className="font-medium tabular-nums text-slate-700">
                        {formatRupiah(totalAlokasi)}
                      </span>
                    </span>
                  )}
                </div>

                {memuat && transaksi.alokasi.length === 0 ? (
                  <div
                    role="status"
                    aria-busy="true"
                    className="mt-3 h-12 animate-pulse rounded-lg bg-slate-100"
                  >
                    <span className="sr-only">Memuat alokasi…</span>
                  </div>
                ) : transaksi.jenis_simpanan === "Sukarela" ? (
                  <p className="mt-3 rounded-lg border border-dashed border-slate-200 px-3 py-3 text-center text-[11px] text-slate-500">
                    Setoran sukarela tidak dialokasikan ke tagihan mana pun.
                  </p>
                ) : transaksi.alokasi.length === 0 ? (
                  <p className="mt-3 rounded-lg border border-dashed border-slate-200 px-3 py-3 text-center text-[11px] text-slate-500">
                    Tidak ada alokasi tercatat pada transaksi ini.
                  </p>
                ) : (
                  <ul className="mt-3 divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200">
                    {transaksi.alokasi.map((baris) => (
                      <li
                        key={`${baris.id_tagihan}-${baris.periode}`}
                        className="flex items-center justify-between gap-3 px-3 py-2.5"
                      >
                        <div>
                          <p className="text-xs font-medium text-slate-900">
                            {baris.periode}
                          </p>
                          <p className="font-mono text-[10px] text-slate-500">
                            Tagihan #{baris.id_tagihan}
                          </p>
                        </div>
                        <span className="text-xs font-medium tabular-nums text-slate-900">
                          {formatRupiah(baris.nominal)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 px-5 py-4">
          {transaksi && anggotaHrefPrefix && (
            <Link
              href={`${anggotaHrefPrefix}/${transaksi.id_anggota}`}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[11px] font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Buka Buku Anggota
            </Link>
          )}
          <button
            type="button"
            onClick={onTutup}
            className="rounded-lg bg-slate-900 px-3 py-2 text-[11px] font-medium text-white transition hover:bg-slate-800"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
