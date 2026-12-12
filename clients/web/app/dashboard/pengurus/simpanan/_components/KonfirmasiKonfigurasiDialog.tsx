"use client";

import { useEffect, useRef } from "react";

import { formatRupiah } from "@/lib/tagihan-simpanan";
import type {
  DampakKonfigurasi,
  UbahKonfigurasiPayload,
} from "@/types/simpanan";

import { formatPeriodePanjang } from "../../_utils/format";
import DampakKonfigurasiRingkas from "./DampakKonfigurasiRingkas";

/**
 * Konfirmasi sebelum nominal disimpan (T16).
 *
 * Dampak yang ditampilkan berasal dari pratinjau S13 yang baru saja diambil
 * ulang saat tombol simpan ditekan, bukan dari pratinjau lama: angka yang
 * dikonfirmasi harus sama dengan yang akan ditulis S2.
 */
export default function KonfirmasiKonfigurasiDialog({
  payload,
  dampak,
  menyimpan,
  onBatal,
  onSimpan,
}: {
  payload: UbahKonfigurasiPayload;
  dampak: DampakKonfigurasi;
  menyimpan: boolean;
  onBatal: () => void;
  onSimpan: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);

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
        if (!menyimpan) onBatal();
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
  }, [menyimpan, onBatal]);

  useEffect(() => {
    const sebelumnya = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = sebelumnya;
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 sm:items-center"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !menyimpan) onBatal();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="judul-konfirmasi-konfigurasi"
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
          <div>
            <h2
              id="judul-konfirmasi-konfigurasi"
              className="text-sm font-semibold text-slate-900"
            >
              Simpan perubahan nominal?
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Tagihan yang sudah lunas tidak akan disentuh.
            </p>
          </div>
          <button
            type="button"
            onClick={onBatal}
            disabled={menyimpan}
            aria-label="Tutup konfirmasi"
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-sm leading-none text-slate-500 transition hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
          >
            ×
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          <dl className="grid gap-2 text-[11px] sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2">
              <dt className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                Pokok
              </dt>
              <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">
                {formatRupiah(payload.nominal_pokok)}
              </dd>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2">
              <dt className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                Wajib
              </dt>
              <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">
                {formatRupiah(payload.nominal_wajib)}
              </dd>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2">
              <dt className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                Jatuh tempo
              </dt>
              <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">
                Tanggal {payload.jatuh_tempo_hari}
              </dd>
            </div>
          </dl>

          <p className="text-[11px] text-slate-600">
            Berlaku mulai{" "}
            <span className="font-medium text-slate-900">
              {formatPeriodePanjang(payload.berlaku_mulai)}
            </span>
            .
          </p>

          <DampakKonfigurasiRingkas dampak={dampak} />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 px-5 py-4">
          <button
            type="button"
            onClick={onBatal}
            disabled={menyimpan}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[11px] font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onSimpan}
            disabled={menyimpan || !dampak.dapat_disimpan}
            className="rounded-lg bg-slate-900 px-3 py-2 text-[11px] font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {menyimpan ? "Menyimpan…" : "Simpan sekarang"}
          </button>
        </div>
      </div>
    </div>
  );
}
