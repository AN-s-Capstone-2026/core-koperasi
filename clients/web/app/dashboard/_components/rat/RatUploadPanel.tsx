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

export default function RatUploadPanel({
  rat,
  peran,
  jenis,
  disabledReason,
  onUpload,
}: Props) {
  return (
    <section
      aria-labelledby={`unggah-${peran.toLowerCase()}`}
      className="space-y-3"
    >
      <div>
        <h2
          id={`unggah-${peran.toLowerCase()}`}
          className="text-base font-bold text-slate-900"
        >
          Unggah dokumen {peran}
        </h2>
        <p className="text-xs text-slate-500">
          Hanya PDF, maksimum 10 MB. Versi lama tetap tercatat.
        </p>
      </div>
      {disabledReason && (
        <p
          role="status"
          className="rounded-[14px] border border-amber-200/80 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900"
        >
          {disabledReason}
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {jenis.map((item) => (
          <UploadItem
            key={item}
            rat={rat}
            jenis={item}
            disabled={Boolean(disabledReason)}
            onUpload={onUpload}
          />
        ))}
      </div>
    </section>
  );
}

function UploadItem({
  rat,
  jenis,
  disabled,
  onUpload,
}: {
  rat: Rat;
  jenis: JenisDokumenRat;
  disabled: boolean;
  onUpload: Props["onUpload"];
}) {
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const versi = Math.max(
    0,
    ...rat.dokumen.filter((x) => x.jenis === jenis).map((x) => x.versi),
  );
  const submit = async () => {
    const invalid = validasiBerkasRat(file);
    if (invalid) return setError(invalid);
    setError(null);
    setBusy(true);
    await onUpload(jenis, file as File);
    setFile(null);
    setBusy(false);
  };
  return (
    <article className="rounded-[18px] border border-slate-200/80 bg-white p-5 shadow-[0_12px_28px_-22px_rgba(15,23,42,0.16)]">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-bold text-slate-900">{jenis}</h3>
        <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
          {versi ? `Versi ${versi}` : "Belum tersedia"}
        </span>
      </div>
      <input
        type="file"
        accept="application/pdf,.pdf"
        disabled={disabled || busy}
        onChange={(e) => {
          setFile(e.target.files?.[0] ?? null);
          setError(null);
        }}
        aria-label={`Pilih ${jenis}`}
        className="mt-4 block w-full text-xs text-slate-600 file:mr-3 file:rounded-[10px] file:border file:border-slate-200 file:bg-[#F4F7FF] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-slate-700 hover:file:bg-slate-100 disabled:opacity-50"
      />
      {error && (
        <p
          role="alert"
          className="mt-2 rounded-[10px] border border-rose-200/80 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
        >
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={() => void submit()}
        disabled={disabled || busy || !file}
        className="mt-4 w-full rounded-[10px] bg-[#0B1120] px-3.5 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-slate-800 disabled:opacity-40"
      >
        {busy ? "Mengunggah…" : versi ? "Unggah versi baru" : `Unggah ${jenis}`}
      </button>
    </article>
  );
}
