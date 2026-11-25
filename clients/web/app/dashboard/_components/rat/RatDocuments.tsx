"use client";

import { useState } from "react";
import type { DokumenRat, JenisDokumenRat, Rat } from "@/types/rat";

const JENIS: JenisDokumenRat[] = ["LPJ", "Rencana Anggaran", "LHP"];

function terbaru(daftar: DokumenRat[], jenis: JenisDokumenRat) {
  return daftar.filter((dokumen) => dokumen.jenis === jenis).sort((a, b) => b.versi - a.versi)[0] ?? null;
}

export default function RatDocuments({ rat }: { rat: Rat }) {
  const [dibaca, setDibaca] = useState<DokumenRat | null>(null);
  return (
    <section aria-labelledby="dokumen-rat" className="space-y-3">
      <div><h2 id="dokumen-rat" className="text-base font-semibold text-slate-950">Dokumen RAT</h2><p className="text-xs text-slate-500">Versi terbaru yang tersedia untuk dibaca anggota.</p></div>
      <div className="grid gap-3 md:grid-cols-3">
        {JENIS.map((jenis) => {
          const dokumen = terbaru(rat.dokumen, jenis);
          return <article key={jenis} className="border border-slate-200 bg-white p-4"><div className="flex items-start justify-between gap-3"><div><h3 className="text-sm font-semibold">{jenis}</h3>{dokumen ? <><p className="mt-2 break-all text-xs text-slate-600">{dokumen.nama_file}</p><p className="mt-1 text-[11px] text-slate-600">Versi {dokumen.versi} · {new Date(dokumen.diunggah_pada).toLocaleDateString("id-ID")}</p></> : <p className="mt-2 text-xs text-slate-600">Belum tersedia</p>}</div><span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dokumen ? "bg-emerald-500" : "bg-slate-300"}`} aria-hidden="true" /></div>{dokumen && <button type="button" onClick={() => setDibaca(dokumen)} className="mt-4 w-full border border-slate-300 px-3 py-2 text-xs font-semibold hover:bg-slate-50">Baca dokumen</button>}</article>;
        })}
      </div>
      {dibaca && <div role="dialog" aria-modal="true" aria-labelledby="pratinjau-dokumen" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"><div className="w-full max-w-lg bg-white p-6"><div className="flex items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Pratinjau mock</p><h2 id="pratinjau-dokumen" className="mt-1 text-lg font-semibold">{dibaca.jenis}</h2></div><button type="button" onClick={() => setDibaca(null)} className="border px-3 py-1.5 text-xs font-semibold">Tutup</button></div><div className="mt-5 border border-dashed border-slate-300 bg-slate-50 p-8 text-center"><p className="break-all text-sm font-medium">{dibaca.nama_file}</p><p className="mt-2 text-xs text-slate-500">Mock hanya menyimpan metadata berkas. Backend nyata akan mengalirkan isi PDF melalui endpoint unduh terotorisasi.</p></div></div></div>}
    </section>
  );
}
