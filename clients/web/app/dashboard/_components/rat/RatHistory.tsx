import type { RiwayatRat } from "@/types/rat";

export default function RatHistory({ rows }: { rows: RiwayatRat[] }) {
  return <section aria-labelledby="riwayat-rat"><h2 id="riwayat-rat" className="text-base font-semibold">Pembaruan RAT</h2><ol className="mt-3 divide-y border border-slate-200 bg-white">{rows.length === 0 ? <li className="p-5 text-sm text-slate-500">Belum ada pembaruan.</li> : rows.map((row) => <li key={row.id_riwayat} className="grid gap-1 p-4 sm:grid-cols-[10rem_1fr]"><time className="text-xs text-slate-500">{new Date(row.dibuat_pada).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}</time><div><p className="text-sm font-medium text-slate-900">{row.pesan}</p><p className="mt-1 text-xs text-slate-500">{row.pelaku} · {row.jenis}</p></div></li>)}</ol></section>;
}
