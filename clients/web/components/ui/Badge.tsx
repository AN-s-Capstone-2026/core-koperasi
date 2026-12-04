import type { ReactNode } from "react";

export type BadgeVariant =
  | "success"
  | "info"
  | "warning"
  | "danger"
  | "neutral"
  | "navy";

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  success:
    "bg-emerald-500 text-white border-emerald-600 shadow-[0_2px_10px_-2px_rgba(16,185,129,0.55)]",
  info: "bg-blue-600 text-white border-blue-700 shadow-[0_2px_10px_-2px_rgba(37,99,235,0.5)]",
  warning:
    "bg-amber-400 text-amber-950 border-amber-500 shadow-[0_2px_10px_-2px_rgba(245,158,11,0.45)]",
  danger:
    "bg-red-600 text-white border-red-700 shadow-[0_2px_10px_-2px_rgba(220,38,38,0.5)]",
  neutral: "bg-slate-200 text-slate-800 border-slate-300",
  navy: "bg-[#0B1120] text-white border-[#0B1120]",
};

const DOT_CLASSES: Record<BadgeVariant, string> = {
  success: "bg-white",
  info: "bg-white",
  warning: "bg-amber-950",
  danger: "bg-white",
  neutral: "bg-slate-600",
  navy: "bg-sky-400",
};

interface BadgeProps {
  variant?: BadgeVariant;
  dot?: boolean;
  className?: string;
  children: ReactNode;
}

export function Badge({
  variant = "neutral",
  dot = false,
  className = "",
  children,
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold leading-tight ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {dot && (
        <span
          aria-hidden="true"
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOT_CLASSES[variant]}`}
        />
      )}
      <span>{children}</span>
    </span>
  );
}
