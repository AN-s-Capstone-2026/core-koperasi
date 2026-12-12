"use client";

import PengelolaShell from "./_components/PengelolaShell";
import PengelolaState from "./_components/PengelolaState";
import { usePengelolaSession } from "./_hooks/usePengelolaSession";

export default function DashboardPengelolaPage() {
  const session = usePengelolaSession();
  if (session.state.status !== "ready") return <PengelolaState session={session} />;
  const { context } = session.state;
  const unit = context.unit_usaha!;
  return <PengelolaShell session={session} activeId="dashboard" title="Unit Saya">
    <section className="border-b border-slate-300 pb-5"><p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">Identitas penugasan</p><h2 className="mt-2 text-2xl font-semibold tracking-tight">{unit.nama_unit}</h2><p className="mt-2 text-sm text-slate-600">Menu operasional ditampilkan sesuai template hak akses Anda.</p></section>
    <dl className="grid border border-slate-200 bg-white sm:grid-cols-2">
      {[['Koperasi', context.nama_koperasi ?? `Koperasi #${context.id_koperasi}`], ['Jenis unit', unit.jenis_label], ['Alamat', unit.alamat ?? 'Belum dicatat'], ['Status unit', unit.status], ['Template akses', context.access_template?.name ?? 'Belum ditetapkan'], ['Status Pengelola', context.status]].map(([label, value]) => <div key={label} className="border-b border-slate-200 p-5 odd:sm:border-r"><dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{label}</dt><dd className="mt-1 text-sm font-semibold text-slate-900">{value}</dd></div>)}
    </dl>
  </PengelolaShell>;
}
