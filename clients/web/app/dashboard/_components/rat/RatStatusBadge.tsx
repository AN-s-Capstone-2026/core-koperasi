import type { StatusRat } from "@/types/rat";

const WARNA: Record<StatusRat, string> = {
  Terjadwal:
    "border-blue-700 bg-blue-600 text-white shadow-[0_2px_10px_-2px_rgba(37,99,235,0.5)]",
  Berlangsung:
    "border-emerald-600 bg-emerald-500 text-white shadow-[0_2px_10px_-2px_rgba(16,185,129,0.55)]",
  Selesai: "border-slate-300 bg-slate-200 text-slate-800",
  Dibatalkan:
    "border-red-700 bg-red-600 text-white shadow-[0_2px_10px_-2px_rgba(220,38,38,0.5)]",
};

export default function RatStatusBadge({ status }: { status: StatusRat }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${WARNA[status]}`}
    >
      {status}
    </span>
  );
}
