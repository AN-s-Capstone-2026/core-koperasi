"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import PengurusShell from "../_components/PengurusShell";
import {
  AlertBox,
  BukanPengurusCard,
  FullPageSpinner,
  InlineSpinner,
  StatusBadge,
} from "../_components/PengurusStates";
import { usePengurusSession } from "../_hooks/usePengurusSession";
import { fetchDaftarPendaftaranPengurus } from "@/lib/pendaftaran";
import type {
  PendaftaranAnggotaItem,
  StatusPendaftaranAnggota,
} from "@/types/pendaftaran";

type OpsiFilter = "Semua" | "Submitted" | "In_Review" | "Approved" | "Rejected";

const FILTER_LIST: { id: OpsiFilter; label: string }[] = [
  { id: "Semua", label: "Semua" },
  { id: "Submitted", label: "Menunggu Review" },
  { id: "In_Review", label: "Sedang Ditinjau" },
  { id: "Approved", label: "Disetujui" },
  { id: "Rejected", label: "Ditolak" },
];

/** Format tanggal-waktu ISO → "17 Okt 2026, 09:12". */
function formatWaktu(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function DaftarPendaftaranPage() {
  const session = usePengurusSession();
  const idKoperasi = session.koperasiAktif?.id_koperasi ?? null;

  const [filter, setFilter] = useState<OpsiFilter>("Semua");
  const [data, setData] = useState<PendaftaranAnggotaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [galat, setGalat] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (session.loading) return;

    let batal = false;

    void (async () => {
      const token = localStorage.getItem("access_token");
      if (!token) return;

      setLoading(true);
      const result = await fetchDaftarPendaftaranPengurus(token, {
        status: filter === "Semua" ? undefined : filter,
        page: 1,
        limit: 100,
      });

      if (batal) return;
      setGalat(null);

      if (!result.success) {
        setGalat(result.error.message || "Gagal mengambil daftar pendaftaran.");
        setData([]);
      } else {
        setData(result.data ?? []);
      }
      setLoading(false);
    })();

    return () => {
      batal = true;
    };
  }, [session.loading, filter, reloadKey]);

  const muatUlang = () => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  };

  const gantiFilter = (opsi: OpsiFilter) => {
    if (opsi === filter) return;
    setFilter(opsi);
  };

  const jumlahSubmitted = data.filter((d) => d.status === "Submitted").length;
  const jumlahInReview = data.filter((d) => d.status === "In_Review").length;
  const jumlahApproved = data.filter((d) => d.status === "Approved").length;

  if (session.loading) {
    return <FullPageSpinner />;
  }

  if (!session.koperasiAktif) {
    return (
      <PengurusShell
        session={session}
        activeId="verifikasi"
        title="Verifikasi Pendaftaran"
      >
        <BukanPengurusCard
          judul="Akses Khusus Pengurus Koperasi"
          deskripsi="Halaman verifikasi pendaftaran hanya dapat diakses oleh akun pengurus yang memiliki wewenang peninjauan keanggotaan."
          tautanLabel="Kembali ke Ringkasan"
          tautanHref="/dashboard"
        />
      </PengurusShell>
    );
  }

  return (
    <PengurusShell
      session={session}
      activeId="verifikasi"
      title="Verifikasi Pendaftaran Anggota"
      subtitle="Tinjau berkas pendaftaran calon anggota, tentukan peran keanggotaan, serta setujui atau tolak permohonan."
      topbarBadge={`${data.length} permohonan`}
    >
      {/* Kartu Ringkasan Status */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block">
            Total Pendaftar
          </span>
          <p className="text-2xl font-bold text-slate-900 mt-1">
            {data.length}
          </p>
        </div>
        <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 shadow-xs">
          <span className="text-[11px] font-medium text-blue-700 uppercase tracking-wider block">
            Menunggu Review
          </span>
          <p className="text-2xl font-bold text-blue-900 mt-1">
            {jumlahSubmitted}
          </p>
        </div>
        <div className="rounded-xl border border-purple-200 bg-purple-50/50 p-4 shadow-xs">
          <span className="text-[11px] font-medium text-purple-700 uppercase tracking-wider block">
            Sedang Ditinjau
          </span>
          <p className="text-2xl font-bold text-purple-900 mt-1">
            {jumlahInReview}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-xs">
          <span className="text-[11px] font-medium text-emerald-700 uppercase tracking-wider block">
            Disetujui
          </span>
          <p className="text-2xl font-bold text-emerald-900 mt-1">
            {jumlahApproved}
          </p>
        </div>
      </section>

      {/* Filter Status Bar */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Filter Status:
          </span>
          {FILTER_LIST.map((opsi) => {
            const aktif = filter === opsi.id;
            return (
              <button
                key={opsi.id}
                type="button"
                onClick={() => gantiFilter(opsi.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  aktif
                    ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {opsi.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={muatUlang}
            className="ml-auto rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 transition"
          >
            ↻ Muat ulang
          </button>
        </div>
      </section>

      {galat && <AlertBox tone="error">{galat}</AlertBox>}

      {loading ? (
        <InlineSpinner label="Memuat formulir pendaftaran anggota..." />
      ) : data.length === 0 ? (
        <section className="rounded-xl border border-slate-200 bg-white p-12 shadow-xs flex flex-col items-center text-center">
          <div className="h-12 w-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 text-xl font-bold">
            📋
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-900">
            Tidak Ada Permohonan Pendaftaran
          </h2>
          <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-500">
            {filter === "Semua"
              ? "Belum ada calon anggota yang mengajukan formulir pendaftaran ke koperasi ini."
              : `Tidak ditemukan permohonan dengan status "${FILTER_LIST.find((f) => f.id === filter)?.label}".`}
          </p>
        </section>
      ) : (
        <section className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Daftar Permohonan Pendaftaran Masuk
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Klik tombol &quot;Tinjau Berkas&quot; untuk memeriksa detail
                identitas, dokumen KTP/KK, serta menyetujui atau menolak.
              </p>
            </div>
            <span className="text-xs text-slate-400 font-mono">
              Total {data.length} data
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70">
                  <th className="px-6 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    No. Pendaftaran & Pemohon
                  </th>
                  <th className="px-6 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Tanggal Pengajuan
                  </th>
                  <th className="px-6 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Status
                  </th>
                  <th className="px-6 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 text-right">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.map((item) => (
                  <tr
                    key={item.id_pendaftaran}
                    className="hover:bg-slate-50/60 transition"
                  >
                    <td className="px-6 py-4">
                      <div className="space-y-0.5">
                        <span className="font-mono text-[11px] text-slate-400 font-medium">
                          {item.no_pendaftaran}
                        </span>
                        <p className="text-xs font-semibold text-slate-900">
                          {item.nama_pendaftar}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {item.email || "—"}
                        </p>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-xs text-slate-600 whitespace-nowrap">
                      {formatWaktu(item.tanggal_submit)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <StatusBadge status={item.status} />
                    </td>
                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      <Link
                        href={`/dashboard/pengurus/pendaftaran/${item.id_pendaftaran}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-900 hover:text-white hover:border-slate-900 transition shadow-2xs"
                      >
                        <span>Tinjau Berkas</span>
                        <span>→</span>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </PengurusShell>
  );
}
