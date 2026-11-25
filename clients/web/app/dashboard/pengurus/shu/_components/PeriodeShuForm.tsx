"use client";

import { FormEvent, useState } from "react";
import { validasiPeriode } from "@/lib/shu-helpers";
import type { PeriodeShu } from "@/types/shu";

export default function PeriodeShuForm({ value, onApply }: { value: PeriodeShu; onApply: (value: PeriodeShu) => void }) {
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState<string | null>(null);
  const submit = (event: FormEvent) => { event.preventDefault(); const nextError = validasiPeriode(draft); setError(nextError); if (!nextError) onApply(draft); };
  return <form onSubmit={submit} className="border border-slate-200 bg-white p-4" aria-label="Pilih periode informasi SHU">
    <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <label className="text-xs font-medium">Tanggal mulai<input type="date" required value={draft.tanggal_mulai} onChange={(e) => setDraft((x) => ({ ...x, tanggal_mulai: e.target.value }))} className="mt-1.5 w-full border border-slate-300 px-3 py-2 text-sm" /></label>
      <label className="text-xs font-medium">Tanggal selesai<input type="date" required value={draft.tanggal_selesai} onChange={(e) => setDraft((x) => ({ ...x, tanggal_selesai: e.target.value }))} className="mt-1.5 w-full border border-slate-300 px-3 py-2 text-sm" /></label>
      <button className="bg-slate-950 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800">Terapkan</button>
    </div>{error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
  </form>;
}
