"use client";

import { useState } from "react";
import type { DokumenRat, JenisDokumenRat, Rat } from "@/types/rat";

const JENIS: JenisDokumenRat[] = ["LPJ", "Rencana Anggaran", "LHP"];

function terbaru(daftar: DokumenRat[], jenis: JenisDokumenRat) {
  return (
    daftar
      .filter((dokumen) => dokumen.jenis === jenis)
      .sort((a, b) => b.versi - a.versi)[0] ?? null
  );
}

export default function RatDocuments({ rat }: { rat: Rat }) {
  const [dibaca, setDibaca] = useState<DokumenRat | null>(null);
  return (
    <section aria-labelledby="dokumen-rat" className="space-y-3">
      <div>
        <h2 id="dokumen-rat" className="text-base font-bold text-slate-900">
          Dokumen RAT
        </h2>
        <p className="text-xs text-slate-500">
          Versi terbaru yang tersedia untuk dibaca anggota.
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {JENIS.map((jenis) => {
          const dokumen = terbaru(rat.dokumen, jenis);
          return (
            <article
              key={jenis}
              className="flex flex-col justify-between rounded-[18px] border border-slate-200/80 bg-white p-5 shadow-[0_12px_28px_-22px_rgba(15,23,42,0.16)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{jenis}</h3>
                  {dokumen ? (
                    <>
                      <p className="mt-2 break-all text-xs font-medium text-slate-600">
                        {dokumen.nama_file}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Versi {dokumen.versi} ·{" "}
                        {new Date(dokumen.diunggah_pada).toLocaleDateString(
                          "id-ID",
                        )}
                      </p>
                    </>
                  ) : (
                    <p className="mt-2 text-xs text-slate-500">
                      Belum tersedia
                    </p>
                  )}
                </div>
                <span
                  className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${
                    dokumen ? "bg-emerald-500" : "bg-slate-300"
                  }`}
                  aria-hidden="true"
                />
              </div>
              {dokumen && (
                <button
                  type="button"
                  onClick={() => setDibaca(dokumen)}
                  className="mt-4 w-full rounded-[10px] border border-slate-200 bg-[#F4F7FF]/70 px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100"
                >
                  Baca dokumen
                </button>
              )}
            </article>
          );
        })}
      </div>

      {dibaca && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pratinjau-dokumen"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-lg rounded-[22px] border border-slate-200/80 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Pratinjau mock
                </p>
                <h2
                  id="pratinjau-dokumen"
                  className="mt-1 text-lg font-bold text-slate-900"
                >
                  {dibaca.jenis}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDibaca(null)}
                className="rounded-[10px] border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                Tutup
              </button>
            </div>
            <div className="mt-5 rounded-[16px] border border-dashed border-slate-300 bg-[#F4F7FF]/60 p-8 text-center">
              <p className="break-all text-sm font-semibold text-slate-900">
                {dibaca.nama_file}
              </p>
              <p className="mt-2 text-xs text-slate-500">
                Mock hanya menyimpan metadata berkas. Backend nyata akan
                mengalirkan isi PDF melalui endpoint unduh terotorisasi.
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
