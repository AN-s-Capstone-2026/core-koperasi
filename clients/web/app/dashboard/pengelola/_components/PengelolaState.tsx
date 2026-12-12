"use client";

import type { usePengelolaSession } from "../_hooks/usePengelolaSession";

export default function PengelolaState({ session }: { session: ReturnType<typeof usePengelolaSession> }) {
  const state = session.state;
  if (state.status === "loading" || session.loadingUser) return <div role="status" className="min-h-screen grid place-items-center bg-slate-50 text-sm text-slate-600">Memuat konteks unit usaha…</div>;
  const message = state.status === "unassigned" ? "Anda belum ditugaskan ke unit usaha." : state.status === "inactive" ? `Status Pengelola Anda: ${state.context.status}.` : state.status === "forbidden" ? state.message : state.status === "error" ? state.message : "Konteks Pengelola tidak tersedia.";
  return <main className="min-h-screen grid place-items-center bg-slate-50 p-6"><div role="alert" className="max-w-md border border-slate-300 bg-white p-6"><p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Area Pengelola</p><h1 className="mt-2 text-xl font-semibold">Akses operasional belum tersedia</h1><p className="mt-2 text-sm text-slate-600">{message}</p><button onClick={session.reload} className="mt-5 border border-slate-300 px-3 py-2 text-xs font-semibold">Coba lagi</button></div></main>;
}
