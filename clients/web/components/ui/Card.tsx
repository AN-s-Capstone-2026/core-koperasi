import Link from "next/link";
import type { ReactNode } from "react";

interface CardProps {
  className?: string;
  padded?: boolean;
  children: ReactNode;
}

/** Kartu putih mengambang lembut — fondasi semua permukaan konten di dashboard. */
export function Card({ className = "", padded = true, children }: CardProps) {
  return (
    <section
      className={`rounded-[20px] border border-slate-200/70 bg-white shadow-[0_12px_32px_-16px_rgba(15,23,42,0.09),0_2px_8px_-2px_rgba(15,23,42,0.04)] ${
        padded ? "p-6" : ""
      } ${className}`}
    >
      {children}
    </section>
  );
}

interface StatCardProps {
  label: string;
  value: ReactNode;
  caption: string;
  icon: ReactNode;
  valueTone?: "default" | "success" | "warning" | "danger";
  statusDot?: "success" | "warning" | "danger" | null;
}

const VALUE_TONE_CLASSES = {
  default: "text-[#0B1120]",
  success: "text-emerald-700",
  warning: "text-amber-700",
  danger: "text-rose-700",
};

const STAT_DOT_CLASSES = {
  success: "bg-emerald-500 ring-4 ring-emerald-50",
  warning: "bg-amber-500 ring-4 ring-amber-50",
  danger: "bg-rose-500 ring-4 ring-rose-50",
};

/** Kartu statistik ringkas dengan wadah ikon lembut di sudut kanan atas. */
export function StatCard({
  label,
  value,
  caption,
  icon,
  valueTone = "default",
  statusDot = null,
}: StatCardProps) {
  return (
    <div className="rounded-[18px] border border-slate-200/70 bg-white p-5 shadow-[0_10px_28px_-16px_rgba(15,23,42,0.09),0_2px_6px_-2px_rgba(15,23,42,0.03)] transition-all duration-200 hover:border-blue-200/80 hover:shadow-[0_16px_34px_-16px_rgba(37,99,235,0.14)] flex flex-col justify-between gap-3">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[12px] font-medium text-slate-500 leading-snug">
          {label}
        </p>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[#F1F5FF] text-slate-600">
          {icon}
        </span>
      </div>

      <div className="space-y-1">
        <p
          className={`text-[18px] font-bold tracking-[-0.015em] flex items-center gap-2 ${VALUE_TONE_CLASSES[valueTone]}`}
        >
          {statusDot && (
            <span
              aria-hidden="true"
              className={`h-2 w-2 shrink-0 rounded-full ${STAT_DOT_CLASSES[statusDot]}`}
            />
          )}
          <span className="truncate">{value}</span>
        </p>
        <p className="text-[11px] text-slate-400 leading-snug">{caption}</p>
      </div>
    </div>
  );
}

interface ShortcutCardProps {
  href: string;
  badgeText: string;
  title: string;
  description: string;
  ctaLabel?: string;
}

/** Kartu pintasan modul berlatar tint biru sangat muda di dalam kartu induk. */
export function ShortcutCard({
  href,
  badgeText,
  title,
  description,
  ctaLabel = "Buka Halaman →",
}: ShortcutCardProps) {
  return (
    <Link
      href={href}
      className="group rounded-[16px] border border-blue-100/70 bg-[#F4F7FF] p-5 transition-all duration-200 hover:border-blue-200 hover:bg-white hover:shadow-[0_14px_30px_-14px_rgba(37,99,235,0.2)] flex flex-col justify-between gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1120] focus-visible:ring-offset-2"
    >
      <div>
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#0B1120] text-xs font-bold text-white shadow-xs">
          {badgeText}
        </span>
        <h4 className="mt-4 text-[14px] font-bold tracking-[-0.01em] text-[#0B1120] group-hover:text-blue-700 transition-colors">
          {title}
        </h4>
        <p className="mt-1.5 text-[12px] leading-relaxed text-slate-500">
          {description}
        </p>
      </div>
      <span className="text-[12px] font-semibold text-blue-600 group-hover:translate-x-0.5 transition-transform">
        {ctaLabel}
      </span>
    </Link>
  );
}

interface InfoRowProps {
  label: string;
  value: ReactNode;
}

/** Panel informasi berlatar tint biru muda dengan label uppercase kecil. */
export function InfoRow({ label, value }: InfoRowProps) {
  return (
    <div className="rounded-[14px] border border-blue-100/60 bg-[#F4F7FF] px-4 py-3.5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">
        {label}
      </p>
      <div className="mt-1 text-[13px] font-bold text-[#0B1120] leading-snug">
        {value}
      </div>
    </div>
  );
}
