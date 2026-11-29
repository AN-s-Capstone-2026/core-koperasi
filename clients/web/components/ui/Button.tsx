import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "ghost"
  | "danger"
  | "success"
  | "warning"
  | "info";
export type ButtonSize = "sm" | "md" | "lg";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[#0B1120] text-white border border-[#0B1120] shadow-[0_8px_20px_-8px_rgba(11,17,32,0.5)] hover:bg-[#172038]",
  secondary:
    "bg-white text-[#0B1120] border border-slate-300 shadow-2xs hover:bg-slate-50 hover:border-slate-400",
  ghost:
    "bg-transparent text-slate-700 border border-transparent hover:bg-slate-100 hover:text-[#0B1120]",
  danger:
    "bg-red-600 text-white border border-red-700 shadow-[0_8px_18px_-6px_rgba(220,38,38,0.55)] hover:bg-red-700",
  success:
    "bg-emerald-500 text-white border border-emerald-600 shadow-[0_8px_18px_-6px_rgba(16,185,129,0.55)] hover:bg-emerald-600",
  warning:
    "bg-amber-400 text-amber-950 border border-amber-500 shadow-[0_8px_18px_-6px_rgba(245,158,11,0.45)] hover:bg-amber-500",
  info: "bg-blue-600 text-white border border-blue-700 shadow-[0_8px_18px_-6px_rgba(37,99,235,0.55)] hover:bg-blue-700",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs rounded-[9px] gap-1.5",
  md: "h-10 px-4 text-[13px] rounded-[10px] gap-2",
  lg: "h-11 px-5 text-sm rounded-[11px] gap-2",
};

const BASE_CLASSES =
  "inline-flex items-center justify-center font-bold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1120] focus-visible:ring-offset-2 disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  loading?: boolean;
}

export function Button({
  variant = "primary",
  size = "md",
  leftIcon,
  rightIcon,
  loading = false,
  disabled,
  className = "",
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`${BASE_CLASSES} ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...rest}
    >
      {loading ? (
        <span
          aria-hidden="true"
          className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      ) : (
        leftIcon
      )}
      <span>{children}</span>
      {!loading && rightIcon}
    </button>
  );
}

interface ButtonLinkProps {
  href: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function ButtonLink({
  href,
  variant = "primary",
  size = "md",
  leftIcon,
  rightIcon,
  className = "",
  children,
}: ButtonLinkProps) {
  return (
    <Link
      href={href}
      className={`${BASE_CLASSES} ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
    >
      {leftIcon}
      <span>{children}</span>
      {rightIcon}
    </Link>
  );
}
