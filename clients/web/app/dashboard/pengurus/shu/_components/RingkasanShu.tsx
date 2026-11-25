import type { RingkasanShu as Ringkasan } from "@/types/shu";

const rupiah = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
export default function RingkasanShu({ data }: { data: Ringkasan }) {
  const metrics = [["Pendapatan", data.total_pendapatan], ["HPP", data.total_hpp], ["Beban", data.total_beban], ["Penghasilan bersih", data.penghasilan_bersih]] as const;
  return <section aria-labelledby="ringkasan-shu"><div className="mb-3 flex flex-wrap items-end justify-between gap-3"><div><h2 id="ringkasan-shu" className="font-semibold">Ringkasan penghasilan Toko</h2><p className="text-xs text-slate-500">Informasi dasar, bukan hasil pembagian SHU.</p></div><p className="text-xs text-slate-500">Versi {data.versi_perhitungan} · dihitung {new Date(data.dihitung_pada).toLocaleString("id-ID")}</p></div><div className="grid gap-px border border-slate-200 bg-slate-200 sm:grid-cols-2 lg:grid-cols-4">{metrics.map(([label, value]) => <div key={label} className="bg-white p-4"><p className="text-[11px] uppercase tracking-wider text-slate-500">{label}</p><p className={`mt-2 font-mono text-lg font-semibold ${value < 0 ? "text-red-700" : "text-slate-950"}`}>{rupiah.format(value)}</p>{value < 0 && <p className="text-[11px] text-red-700">Nilai negatif</p>}</div>)}</div></section>;
}
