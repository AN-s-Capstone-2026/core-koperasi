import type { StatusRat } from "@/types/rat";

const WARNA: Record<StatusRat, string> = {
  Terjadwal: "border-blue-200/80 bg-blue-50 text-blue-700",
  Berlangsung: "border-emerald-200/80 bg-emerald-50 text-emerald-700",
  Selesai: "border-slate-200 bg-slate-100 text-slate-700",
  Dibatalkan: "border-rose-200/80 bg-rose-50 text-rose-700",
};

export default function RatStatusBadge({ status }: { status: StatusRat }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${WARNA[status]}`}
    >
      {status}
    </span>
  );
}
