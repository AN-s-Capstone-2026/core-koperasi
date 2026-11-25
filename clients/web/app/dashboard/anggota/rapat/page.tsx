"use client";

import { DashboardSpinner } from "../../_components/DashboardShell";
import RatDetailCard from "../../_components/rat/RatDetailCard";
import RatDocuments from "../../_components/rat/RatDocuments";
import RatHistory from "../../_components/rat/RatHistory";
import { useDashboardSession } from "../../_hooks/useDashboardSession";
import { useRatData } from "../../_hooks/useRatData";
import AnggotaShell from "../_components/AnggotaShell";

export default function RapatAnggotaPage() {
  const session = useDashboardSession({ area: "anggota" });
  const idKoperasi = session.user?.id_koperasi ?? null;
  const data = useRatData(idKoperasi);
  if (session.loadingUser) return <DashboardSpinner />;

  return <AnggotaShell session={session} activeId="rapat" title="Rapat Anggota Tahunan" subtitle="Jadwal, agenda, dan dokumen RAT koperasi">
    {data.loading ? <RatSkeleton /> : data.error ? <ErrorState message={data.error} retry={data.reload} /> : !data.aktif ? <EmptyState /> : <div className="space-y-6">
      <div role="status" className="border-l-4 border-blue-600 bg-blue-50 p-4"><p className="text-sm font-semibold text-blue-950">Jadwal RAT {data.aktif.tahun_buku} tersedia</p><p className="mt-1 text-xs text-blue-800">Periksa kembali halaman ini untuk perubahan jadwal dan dokumen terbaru.</p></div>
      <RatDetailCard rat={data.aktif} />
      <RatDocuments rat={data.aktif} />
      <RatHistory rows={data.aktif.riwayat} />
    </div>}
  </AnggotaShell>;
}

function RatSkeleton() { return <div aria-busy="true" className="space-y-4"><div className="h-64 animate-pulse bg-slate-200" /><div className="grid gap-3 md:grid-cols-3">{[1,2,3].map((x) => <div key={x} className="h-32 animate-pulse bg-slate-200" />)}</div></div>; }
function ErrorState({ message, retry }: { message: string; retry: () => void }) { return <div role="alert" className="flex items-center justify-between border border-red-200 bg-red-50 p-4 text-sm text-red-800"><span>{message}</span><button type="button" onClick={retry} className="border border-red-300 px-3 py-2 text-xs font-semibold">Coba lagi</button></div>; }
function EmptyState() { return <div className="border border-dashed border-slate-300 bg-white p-10 text-center"><h2 className="font-semibold">Belum ada jadwal RAT</h2><p className="mt-2 text-sm text-slate-500">Pengurus belum menerbitkan jadwal RAT untuk koperasi ini.</p></div>; }
