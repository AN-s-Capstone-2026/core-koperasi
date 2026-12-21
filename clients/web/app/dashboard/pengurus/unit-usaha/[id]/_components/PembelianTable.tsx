import type { Pembelian } from "@/types/retail";

const rupiah = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });

export default function PembelianTable({
  items,
  onDetail,
}: {
  items: Pembelian[];
  onDetail: (item: Pembelian, trigger: HTMLButtonElement) => void;
}) {
  return (
    <div className="overflow-x-auto border border-slate-200 bg-white">
      <table className="w-full min-w-[760px] text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3">Referensi</th><th className="px-4 py-3">Pemasok / faktur</th><th className="px-4 py-3">Item</th><th className="px-4 py-3 text-right">Total</th><th className="px-4 py-3">Status</th><th className="px-4 py-3"><span className="sr-only">Aksi</span></th></tr></thead>
        <tbody className="divide-y divide-slate-100">
          {items.map((item) => <tr key={item.id_pembelian} className="hover:bg-emerald-50/40"><td className="px-4 py-4"><p className="font-mono text-xs font-semibold">{item.no_referensi}</p><p className="mt-1 text-xs text-slate-500">{item.tanggal_pembelian}</p></td><td className="px-4 py-4"><p>{item.pemasok.nama}</p><p className="text-xs text-slate-500">{item.nomor_faktur ?? "Tanpa faktur"}</p></td><td className="px-4 py-4">{item.jumlah_item ?? item.items?.length ?? 0} barang</td><td className="px-4 py-4 text-right font-mono font-semibold">{rupiah.format(item.total_pembelian)}</td><td className="px-4 py-4"><span className={`inline-flex border px-2 py-1 text-[11px] font-semibold ${item.status === "Tercatat" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-slate-200 bg-slate-100 text-slate-600"}`}>{item.status}</span></td><td className="px-4 py-4 text-right"><button type="button" onClick={(event) => onDetail(item, event.currentTarget)} className="text-xs font-semibold text-emerald-800 underline">Detail</button></td></tr>)}
        </tbody>
      </table>
    </div>
  );
}
