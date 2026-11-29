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
    Draft: "bg-slate-100 border-slate-200 text-slate-700",
    Submitted: "bg-blue-50 border-blue-200 text-blue-700",
    In_Review: "bg-purple-50 border-purple-200 text-purple-700",
    Revision: "bg-amber-50 border-amber-200 text-amber-800",
    Approved: "bg-emerald-50 border-emerald-200 text-emerald-800",
    Rejected: "bg-rose-50 border-rose-200 text-rose-800",
    Ditinjau: "bg-purple-50 border-purple-200 text-purple-700",
    Disetujui: "bg-emerald-50 border-emerald-200 text-emerald-800",
    Ditolak: "bg-rose-50 border-rose-200 text-rose-800",
  };

  const titik: Record<string, string> = {
    Draft: "bg-slate-400",
    Submitted: "bg-blue-600 animate-pulse",
    In_Review: "bg-purple-600 animate-pulse",
    Revision: "bg-amber-500",
    Approved: "bg-emerald-600",
    Rejected: "bg-rose-600",
    Ditinjau: "bg-purple-600",
    Disetujui: "bg-emerald-600",
    Ditolak: "bg-rose-600",
  };

  const tampilanLabel = labelMap[status] ?? status;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
        gaya[status] ?? "bg-slate-100 border-slate-200 text-slate-600"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          titik[status] ?? "bg-slate-400"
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
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-800"
    >
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
      Pengurus
    </span>
  );
}

/** Badge status keanggotaan (ANGGOTA.Status_Keanggotaan). */
export function KeanggotaanBadge({ status }: { status: string }) {
  const gaya: Record<string, string> = {
    Aktif: "bg-emerald-50 border-emerald-200 text-emerald-800",
    "Tidak Aktif": "bg-slate-100 border-slate-200 text-slate-600",
    Calon: "bg-amber-50 border-amber-200 text-amber-800",
    Keluar: "bg-red-50 border-red-200 text-red-800",
  };
  const titik: Record<string, string> = {
    Aktif: "bg-emerald-500",
    "Tidak Aktif": "bg-slate-400",
    Calon: "bg-amber-500",
    Keluar: "bg-red-500",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-medium ${
        gaya[status] ?? "bg-slate-100 border-slate-200 text-slate-600"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          titik[status] ?? "bg-slate-400"
        }`}
      />
      {status}
    </span>
  );
}
