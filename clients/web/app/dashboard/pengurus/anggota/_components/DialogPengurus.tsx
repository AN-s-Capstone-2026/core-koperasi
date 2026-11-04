"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

const SELEKTOR_FOKUS =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Kerangka dialog aksi pengurus (T19).
 *
 * Menangani tiga hal yang wajib sama di semua dialog: fokus dikurung selama
 * terbuka, `Esc`/klik latar menutup (kecuali sedang menyimpan), dan fokus
 * dikembalikan ke pemicu setelah ditutup.
 */
export default function DialogPengurus({
  judul,
  deskripsi,
  onTutup,
  terkunci = false,
  children,
  footer,
  lebar = "max-w-lg",
}: {
  judul: string;
  deskripsi?: string;
  onTutup: () => void;
  /** Saat proses berjalan: `Esc`, klik latar, dan tombol tutup dinonaktifkan. */
  terkunci?: boolean;
  children: ReactNode;
  footer: ReactNode;
  lebar?: string;
}) {
  const idJudul = useId();
  const idDeskripsi = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const tutupRef = useRef(onTutup);
  const terkunciRef = useRef(terkunci);

  useEffect(() => {
    tutupRef.current = onTutup;
    terkunciRef.current = terkunci;
  }, [onTutup, terkunci]);

  useEffect(() => {
    const pemicu =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const fokusable = (): HTMLElement[] => {
      const panel = panelRef.current;
      if (!panel) return [];
      return Array.from(
        panel.querySelectorAll<HTMLElement>(SELEKTOR_FOKUS),
      ).filter((elemen) => elemen.offsetParent !== null);
    };

    const tangani = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (!terkunciRef.current) {
          event.stopPropagation();
          tutupRef.current();
        }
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

    const sebelumnya = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    // Fokus awal: elemen bertanda `data-autofocus`, jika tidak ada yang pertama.
    const panel = panelRef.current;
    const sasaran =
      panel?.querySelector<HTMLElement>("[data-autofocus]") ?? fokusable()[0];
    sasaran?.focus();

    return () => {
      document.removeEventListener("keydown", tangani);
      document.body.style.overflow = sebelumnya;
      if (pemicu?.isConnected) pemicu.focus();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 sm:items-center"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !terkunci) onTutup();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idJudul}
        aria-describedby={deskripsi ? idDeskripsi : undefined}
        className={`max-h-[90vh] w-full overflow-y-auto rounded-xl bg-white shadow-xl ${lebar}`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
          <div className="min-w-0">
            <h2 id={idJudul} className="text-sm font-semibold text-slate-900">
              {judul}
            </h2>
            {deskripsi && (
              <p id={idDeskripsi} className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                {deskripsi}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onTutup}
            disabled={terkunci}
            aria-label="Tutup dialog"
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-sm leading-none text-slate-500 transition hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
          >
            ×
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">{children}</div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3">
          {footer}
        </div>
      </div>
    </div>
  );
}
