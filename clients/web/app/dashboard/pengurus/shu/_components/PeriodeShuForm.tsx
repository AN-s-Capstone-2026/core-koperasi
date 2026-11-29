"use client";

import { FormEvent, useState } from "react";
import { validasiPeriode } from "@/lib/shu-helpers";
import type { PeriodeShu } from "@/types/shu";

export default function PeriodeShuForm({
  value,
  onApply,
}: {
  value: PeriodeShu;
  onApply: (value: PeriodeShu) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState<string | null>(null);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const nextError = validasiPeriode(draft);
    setError(nextError);
    if (!nextError) onApply(draft);
  };

  return (
    <form
      onSubmit={submit}
      aria-label="Pilih periode informasi SHU"
      className="rounded-[18px] border border-slate-200/70 bg-white p-5 shadow-[0_10px_28px_-16px_rgba(15,23,42,0.08)]"
    >
      <div className="grid gap-3.5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className="text-xs font-semibold text-[#0B1120]">
          Tanggal mulai
          <input
            type="date"
            required
            value={draft.tanggal_mulai}
            onChange={(e) =>
              setDraft((x) => ({ ...x, tanggal_mulai: e.target.value }))
            }
            className="mt-1.5 h-10 w-full rounded-[10px] border border-slate-200 bg-white px-3.5 text-sm font-normal outline-none transition focus:border-[#0B1120] focus:ring-2 focus:ring-blue-500/15"
          />
        </label>
        <label className="text-xs font-semibold text-[#0B1120]">
          Tanggal selesai
          <input
            type="date"
            required
            value={draft.tanggal_selesai}
            onChange={(e) =>
              setDraft((x) => ({ ...x, tanggal_selesai: e.target.value }))
            }
            className="mt-1.5 h-10 w-full rounded-[10px] border border-slate-200 bg-white px-3.5 text-sm font-normal outline-none transition focus:border-[#0B1120] focus:ring-2 focus:ring-blue-500/15"
          />
        </label>
        <button className="h-10 rounded-[10px] bg-[#0B1120] px-5 text-xs font-semibold text-white shadow-[0_8px_20px_-8px_rgba(11,17,32,0.45)] hover:bg-[#172038] transition cursor-pointer">
          Terapkan
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2.5 text-xs font-medium text-rose-600">
          {error}
        </p>
      )}
    </form>
  );
}
