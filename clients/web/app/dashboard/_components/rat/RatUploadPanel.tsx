"use client";

import { useState } from "react";
import { validasiBerkasRat } from "@/lib/rat-helpers.mjs";
import type { JenisDokumenRat, PeranRat, Rat } from "@/types/rat";

interface Props {
  rat: Rat;
  peran: PeranRat;
  jenis: JenisDokumenRat[];
  disabledReason?: string | null;
  onUpload: (jenis: JenisDokumenRat, file: File) => Promise<void>;
}

export default function RatUploadPanel({ rat, peran, jenis, disabledReason, onUpload }: Props) {
  return <section aria-labelledby={`unggah-${peran.toLowerCase()}`} className="space-y-3">
    <div><h2 id={`unggah-${peran.toLowerCase()}`} className="text-base font-semibold">Unggah dokumen {peran}</h2><p className="text-xs text-slate-500">Hanya PDF, maksimum 10 MB. Versi lama tetap tercatat.</p></div>
    {disabledReason && <p role="status" className="border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{disabledReason}</p>}
    <div className="grid gap-3 md:grid-cols-2">{jenis.map((item) => <UploadItem key={item} rat={rat} jenis={item} disabled={Boolean(disabledReason)} onUpload={onUpload} />)}</div>
  </section>;
}

function UploadItem({ rat, jenis, disabled, onUpload }: { rat: Rat; jenis: JenisDokumenRat; disabled: boolean; onUpload: Props["onUpload"] }) {
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const versi = Math.max(0, ...rat.dokumen.filter((x) => x.jenis === jenis).map((x) => x.versi));
  const submit = async () => {
    const invalid = validasiBerkasRat(file);
    if (invalid) return setError(invalid);
    setError(null); setBusy(true);
    await onUpload(jenis, file as File);
    setFile(null); setBusy(false);
  };
  return <article className="border border-slate-200 bg-white p-4"><div className="flex items-center justify-between gap-3"><h3 className="text-sm font-semibold">{jenis}</h3><span className="text-xs text-slate-500">{versi ? `Versi ${versi}` : "Belum tersedia"}</span></div><input type="file" accept="application/pdf,.pdf" disabled={disabled || busy} onChange={(e) => { setFile(e.target.files?.[0] ?? null); setError(null); }} aria-label={`Pilih ${jenis}`} className="mt-4 block w-full text-xs file:mr-3 file:border file:border-slate-300 file:bg-white file:px-3 file:py-2 file:text-xs file:font-semibold disabled:opacity-50" />{error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}<button type="button" onClick={() => void submit()} disabled={disabled || busy || !file} className="mt-3 w-full bg-slate-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">{busy ? "Mengunggah…" : versi ? "Unggah versi baru" : `Unggah ${jenis}`}</button></article>;
}
