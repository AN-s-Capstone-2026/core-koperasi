"use client";

import Link from "next/link";
import type { ReactNode } from "react";

/** Spinner penuh layar — dipakai saat sesi masih diperiksa. */
export function FullPageSpinner({ label }: { label?: string }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F4F7FB]">
      <div className="text-center space-y-2.5">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#0B1120] border-t-transparent mx-auto" />
        <p className="text-xs font-medium text-slate-500">
          {label ?? "Memeriksa sesi login..."}
        </p>
      </div>
    </div>
  );
}

/** Spinner di dalam area konten. */
export function InlineSpinner({ label }: { label: string }) {
  return (
    <div className="rounded-[20px] border border-slate-200/70 bg-white p-12 shadow-[0_12px_32px_-16px_rgba(15,23,42,0.09)] flex flex-col items-center justify-center gap-3">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#0B1120] border-t-transparent" />
      <p className="text-xs font-medium text-slate-500">{label}</p>
    </div>
  );
}

/** Kartu keadaan "bukan pengurus" / tidak punya akses. */
export function BukanPengurusCard({
  judul,
  deskripsi,
  tautanLabel,
  tautanHref,
}: {
  judul: string;
  deskripsi: string;
  tautanLabel: string;
  tautanHref: string;
}) {
  return (
    <section className="rounded-[20px] border border-slate-200/70 bg-white p-10 shadow-[0_12px_32px_-16px_rgba(15,23,42,0.09)] flex flex-col items-center text-center">
      <div className="h-12 w-12 rounded-full bg-[#F4F7FF] flex items-center justify-center text-slate-400 text-lg">
        —
      </div>
      <h2 className="mt-4 text-base font-bold tracking-[-0.015em] text-[#0B1120]">
        {judul}
      </h2>
      <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-500">
        {deskripsi}
      </p>
      <Link
        href={tautanHref}
        className="mt-6 rounded-[10px] bg-[#0B1120] px-5 py-2.5 text-xs font-semibold text-white shadow-[0_8px_20px_-8px_rgba(11,17,32,0.45)] hover:bg-[#172038] transition"
      >
        {tautanLabel}
      </Link>
    </section>
  );
}

/** Kotak error / sukses inline. */
export function AlertBox({
  tone,
  children,
}: {
  tone: "error" | "success" | "info";
  children: ReactNode;
}) {
  const gaya = {
    error: "bg-rose-50/90 border-rose-200/80 text-rose-800",
    success: "bg-emerald-50/90 border-emerald-200/80 text-emerald-800",
    info: "bg-[#F0F7FF] border-blue-200/80 text-slate-700",
  }[tone];

  return (
    <div className={`rounded-[14px] border px-4 py-3 text-xs leading-relaxed ${gaya}`}>
      {children}
    </div>
  );
}

/** Badge status formulir pendaftaran. */
export function StatusBadge({ status }: { status: string }) {
  const labelMap: Record<string, string> = {
    Draft: "Draft",
    Submitted: "Menunggu Review",
    In_Review: "Sedang Ditinjau",
    Revision: "Perlu Revisi",
    Approved: "Disetujui",
    Rejected: "Ditolak",
    Ditinjau: "Sedang Ditinjau",
    Disetujui: "Disetujui",
    Ditolak: "Ditolak",
  };

  const gaya: Record<string, string> = {
    Draft: "bg-slate-200 border-slate-300 text-slate-800",
    Submitted: "bg-blue-600 border-blue-700 text-white shadow-[0_2px_10px_-2px_rgba(37,99,235,0.5)]",
    In_Review: "bg-purple-600 border-purple-700 text-white shadow-[0_2px_10px_-2px_rgba(147,51,234,0.5)]",
    Revision: "bg-amber-400 border-amber-500 text-amber-950 shadow-[0_2px_10px_-2px_rgba(245,158,11,0.45)]",
    Approved: "bg-emerald-500 border-emerald-600 text-white shadow-[0_2px_10px_-2px_rgba(16,185,129,0.55)]",
    Rejected: "bg-red-600 border-red-700 text-white shadow-[0_2px_10px_-2px_rgba(220,38,38,0.5)]",
    Ditinjau: "bg-purple-600 border-purple-700 text-white shadow-[0_2px_10px_-2px_rgba(147,51,234,0.5)]",
    Disetujui: "bg-emerald-500 border-emerald-600 text-white shadow-[0_2px_10px_-2px_rgba(16,185,129,0.55)]",
    Ditolak: "bg-red-600 border-red-700 text-white shadow-[0_2px_10px_-2px_rgba(220,38,38,0.5)]",
  };

  const titik: Record<string, string> = {
    Draft: "bg-slate-600",
    Submitted: "bg-white animate-pulse",
    In_Review: "bg-white animate-pulse",
    Revision: "bg-amber-950",
    Approved: "bg-white",
    Rejected: "bg-white",
    Ditinjau: "bg-white",
    Disetujui: "bg-white",
    Ditolak: "bg-white",
  };

  const tampilanLabel = labelMap[status] ?? status;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold ${
        gaya[status] ?? "bg-slate-200 border-slate-300 text-slate-800"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          titik[status] ?? "bg-slate-600"
        }`}
      />
      {tampilanLabel}
    </span>
  );
}

/**
 * Badge "Pengurus" untuk anggota yang memegang jabatan aktif non-pengawas.
 *
 * `jabatan` hanya dipakai sebagai keterangan tambahan (`title`/`aria-label`);
 * badge tetap muncul walau daftar jabatan tidak dikirim.
 */
export function PengurusBadge({
  jabatan,
}: {
  jabatan?: readonly string[];
}) {
  const nama = (jabatan ?? []).filter((j) => j.trim() !== "");
  const label =
    nama.length > 0 ? `Pengurus — ${nama.join(", ")}` : "Pengurus";

  return (
    <span
      title={nama.length > 0 ? nama.join(", ") : undefined}
      aria-label={label}
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-indigo-700 bg-indigo-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-[0_2px_10px_-2px_rgba(79,70,229,0.5)]"
    >
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-white" />
      Pengurus
    </span>
  );
}

/** Badge status keanggotaan (ANGGOTA.Status_Keanggotaan). */
export function KeanggotaanBadge({ status }: { status: string }) {
  const gaya: Record<string, string> = {
    Aktif: "bg-emerald-500 border-emerald-600 text-white shadow-[0_2px_10px_-2px_rgba(16,185,129,0.55)]",
    "Tidak Aktif": "bg-slate-200 border-slate-300 text-slate-800",
    Calon: "bg-amber-400 border-amber-500 text-amber-950 shadow-[0_2px_10px_-2px_rgba(245,158,11,0.45)]",
    Keluar: "bg-red-600 border-red-700 text-white shadow-[0_2px_10px_-2px_rgba(220,38,38,0.5)]",
  };
  const titik: Record<string, string> = {
    Aktif: "bg-white",
    "Tidak Aktif": "bg-slate-600",
    Calon: "bg-amber-950",
    Keluar: "bg-white",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-bold ${
        gaya[status] ?? "bg-slate-200 border-slate-300 text-slate-800"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          titik[status] ?? "bg-slate-600"
        }`}
      />
      {status}
    </span>
  );
}
