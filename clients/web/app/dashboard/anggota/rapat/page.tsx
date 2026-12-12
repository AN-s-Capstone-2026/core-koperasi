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

  return (
    <AnggotaShell
      session={session}
      activeId="rapat"
      title="Rapat Anggota Tahunan"
      subtitle="Jadwal, agenda, dan dokumen RAT koperasi"
    >
      {data.loading ? (
        <RatSkeleton />
      ) : data.error ? (
        <ErrorState message={data.error} retry={data.reload} />
      ) : idKoperasi === null ? (
        <EmptyState
          judul="Keanggotaan koperasi tidak ditemukan"
          pesan="Akun Anda belum terhubung ke koperasi mana pun, sehingga jadwal RAT belum dapat ditampilkan."
        />
      ) : !data.aktif ? (
        <EmptyState />
      ) : (
        <div className="space-y-6">
          <div
            role="status"
            className="rounded-[16px] border border-blue-300 bg-blue-50 px-5 py-4"
          >
            <p className="text-sm font-bold text-blue-950">
              Jadwal RAT {data.aktif.tahun_buku} tersedia
            </p>
            <p className="mt-1 text-xs text-blue-800">
              Periksa kembali halaman ini untuk perubahan jadwal dan dokumen
              terbaru.
            </p>
          </div>
          <RatDetailCard rat={data.aktif} />
          <RatDocuments rat={data.aktif} idKoperasi={idKoperasi} />
          <RatHistory rows={data.aktif.riwayat} />
        </div>
      )}
    </AnggotaShell>
  );
}

function RatSkeleton() {
  return (
    <div aria-busy="true" className="space-y-4">
      <div className="h-64 animate-pulse rounded-[20px] bg-slate-200/70" />
      <div className="grid gap-3 md:grid-cols-3">
        {[1, 2, 3].map((x) => (
          <div
            key={x}
            className="h-32 animate-pulse rounded-[18px] bg-slate-200/70"
          />
        ))}
      </div>
    </div>
  );
}

function ErrorState({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div
      role="alert"
      className="flex items-center justify-between gap-3 rounded-[16px] border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
    >
      <span>{message}</span>
      <button
        type="button"
        onClick={retry}
        className="rounded-[10px] border border-red-700 bg-red-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-700 transition cursor-pointer"
      >
        Coba lagi
      </button>
    </div>
  );
}

function EmptyState({
  judul = "Belum ada jadwal RAT",
  pesan = "Pengurus belum menerbitkan jadwal RAT untuk koperasi ini.",
}: {
  judul?: string;
  pesan?: string;
}) {
  return (
    <div className="rounded-[20px] border border-dashed border-slate-300 bg-white p-10 text-center">
      <h2 className="font-bold text-slate-900">{judul}</h2>
      <p className="mt-2 text-sm text-slate-500">{pesan}</p>
    </div>
  );
}
