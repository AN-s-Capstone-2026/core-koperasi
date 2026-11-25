import type { StatusRat } from "@/types/rat";

const WARNA: Record<StatusRat, string> = {
  Terjadwal: "border-blue-200 bg-blue-50 text-blue-800",
  Berlangsung: "border-emerald-200 bg-emerald-50 text-emerald-800",
  Selesai: "border-slate-300 bg-slate-100 text-slate-700",
  Dibatalkan: "border-red-200 bg-red-50 text-red-800",
};

export default function RatStatusBadge({ status }: { status: StatusRat }) {
  return <span className={`inline-flex border px-2.5 py-1 text-xs font-semibold ${WARNA[status]}`}>{status}</span>;
}
