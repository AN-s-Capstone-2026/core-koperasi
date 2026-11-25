import type { RingkasanBukuKas } from "@/types/retail";
const rupiah = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
export default function BukuKasSummary({ value }: { value: RingkasanBukuKas }) {
  const cards = [["Saldo awal", value.saldo_awal], ["Total pemasukan", value.total_debit], ["Total pengeluaran", value.total_kredit], ["Saldo sekarang", value.saldo_sekarang]] as const;
  return <section><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{cards.map(([label, amount]) => <div key={label} className="border border-slate-200 bg-white p-4"><p className="text-xs uppercase tracking-wider text-slate-500">{label}</p><p className="mt-2 font-mono text-lg font-semibold">{rupiah.format(amount)}</p></div>)}</div><p className="mt-2 text-right text-xs text-slate-500">As of {value.as_of} · {value.versi_perhitungan}</p></section>;
}
