"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import PengurusShell from "../_components/PengurusShell";
import {
  AlertBox,
  BukanPengurusCard,
  FullPageSpinner,
  InlineSpinner,
  StatusBadge,
} from "../_components/PengurusStates";
import { usePengurusSession } from "../_hooks/usePengurusSession";
import { fetchDaftarPendaftaran } from "@/lib/pendaftaran";
import type { PendaftaranRingkas, PendaftaranStatus } from "@/types/pendaftaran";

const FILTER: (PendaftaranStatus | "Semua")[] = [
  "Semua",
  "Diajukan",
  "Ditinjau",
  "Disetujui",
  "Ditolak",
];

/** Format tanggal-waktu ISO → "17 Okt 2026, 09:12". */
function formatWaktu(iso: string): string {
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

  const [filter, setFilter] = useState<PendaftaranStatus | "Semua">("Semua");
  const [data, setData] = useState<PendaftaranRingkas[]>([]);
  const [loading, setLoading] = useState(true);
  const [galat, setGalat] = useState<string | null>(null);
  /** Naikkan nilainya untuk memicu muat ulang dari tombol. */
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (session.loading || idKoperasi === null) return;

    let batal = false;

    void (async () => {
      const token = localStorage.getItem("access_token");
      if (!token) return;

      const result = await fetchDaftarPendaftaran(token, idKoperasi, filter);
      if (batal) return;

      setGalat(null);

      if (!result.success) {
        setGalat(result.error.message);
        setData([]);
      } else {
        setData(result.data ?? []);
      }
      setLoading(false);
    })();

    return () => {
      batal = true;
    };
  }, [session.loading, idKoperasi, filter, reloadKey]);

  /** Muat ulang dari aksi pengguna (menampilkan spinner). */
  const muatUlang = () => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  };

  /** Ganti filter sekaligus tampilkan spinner. */
  const gantiFilter = (opsi: PendaftaranStatus | "Semua") => {
    if (opsi === filter) return;
    setLoading(true);
    setFilter(opsi);
  };

  /** Hitungan per status dari data yang sedang tampil (informatif saja). */
  const ringkasan = useMemo(() => {
    return {
      total: data.length,
      diajukan: data.filter((d) => d.status === "Diajukan").length,
      ditinjau: data.filter((d) => d.status === "Ditinjau").length,
    };
  }, [data]);

  if (session.loading) {
    return <FullPageSpinner />;
  }

  if (!session.koperasiAktif || idKoperasi === null) {
    return (
      <PengurusShell
        session={session}
        activeId="verifikasi"
        title="Verifikasi Pendaftaran"
      >
        <BukanPengurusCard
          judul="Tidak Ada Koperasi yang Dikelola"
          deskripsi="Verifikasi pendaftaran hanya tersedia bagi pengurus dengan jabatan aktif pada suatu koperasi."
          tautanLabel="Kembali ke Ringkasan Pengurus"
          tautanHref="/dashboard/pengurus"
        />
      </PengurusShell>
    );
  }

  return (
    <PengurusShell
      session={session}
      activeId="verifikasi"
      title="Verifikasi Pendaftaran"
      subtitle={session.koperasiAktif.koperasi.nama_koperasi}
      topbarBadge={`${ringkasan.total} formulir`}
    >
      {/* Filter status */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-medium uppercase tracking-wider text-slate-400">
            Status
          </span>
          {FILTER.map((opsi) => {
            const aktif = filter === opsi;
            return (
              <button
                key={opsi}
                type="button"
                onClick={() => gantiFilter(opsi)}
                className={`rounded-lg border px-3 py-1.5 text-[11px] font-medium transition ${
                  aktif
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {opsi}
              </button>
            );
          })}
          <button
            type="button"
            onClick={muatUlang}
            className="ml-auto rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
          >
            Muat ulang
          </button>
        </div>
      </section>

      {galat && <AlertBox tone="error">{galat}</AlertBox>}

      {loading ? (
        <InlineSpinner label="Memuat formulir pendaftaran..." />
      ) : data.length === 0 ? (
        <section className="rounded-xl border border-slate-200 bg-white p-10 shadow-xs flex flex-col items-center text-center">
          <div className="h-12 w-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 text-lg">
            —
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-900">
            Belum Ada Formulir
          </h2>
          <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-500">
            {filter === "Semua"
              ? "Belum ada calon anggota yang mengirim formulir pendaftaran ke koperasi ini."
              : `Tidak ada formulir dengan status "${filter}".`}
          </p>
          <Link
            href="/dashboard/pengurus/pendaftaran/pengaturan"
            className="mt-6 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800 transition"
          >
            Atur Syarat Pendaftaran
          </Link>
        </section>
      ) : (
        <section className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Formulir Masuk
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Klik baris untuk meninjau berkas dan memberi keputusan
              </p>
            </div>
            <div className="hidden sm:flex items-center gap-2 text-[11px] text-slate-500">
              <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-amber-800">
                {ringkasan.diajukan} diajukan
              </span>
              <span className="rounded-full bg-sky-50 border border-sky-200 px-2 py-0.5 text-sky-800">
                {ringkasan.ditinjau} ditinjau
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/60">
                  {["Pendaftar", "Tanggal Ajuan", "Status", ""].map((h) => (
                    <th
                      key={h}
                      className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.map((item) => (
                  <tr
                    key={item.id_pendaftaran}
                    className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60 transition"
                  >
                    <td className="px-6 py-4">
                      <p className="text-xs font-medium text-slate-900">
                        {item.nama_pendaftar}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {item.email ?? "—"}
                      </p>
                    </td>
                    <td className="px-6 py-4 text-xs text-slate-600 whitespace-nowrap">
                      {formatWaktu(item.tanggal_ajuan)}
                    </td>
                    <td className="px-6 py-4">
                      <StatusBadge status={item.status} />
                    </td>
                    <td className="px-6 py-4 text-right">
                      <Link
                        href={`/dashboard/pengurus/pendaftaran/${item.id_pendaftaran}`}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 transition"
                      >
                        Tinjau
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
