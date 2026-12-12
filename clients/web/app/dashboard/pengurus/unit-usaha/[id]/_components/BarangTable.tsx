import type { Barang } from "@/types/retail";

const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export default function BarangTable({
  items,
  onEdit,
}: {
  items: Barang[];
  onEdit?: (item: Barang, trigger: HTMLButtonElement) => void;
}) {
  return (
    <div className="overflow-x-auto border border-slate-200 bg-white">
      <table className="w-full min-w-[780px] text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
          <tr>
            <th className="px-4 py-3">Barang</th>
            <th className="px-4 py-3">Klasifikasi</th>
            <th className="px-4 py-3 text-right">Harga jual</th>
            <th className="px-4 py-3 text-right">Stok</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3"><span className="sr-only">Aksi</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {items.map((item) => (
            <tr key={item.id_barang} className="hover:bg-emerald-50/40">
              <td className="px-4 py-4">
                <p className="font-semibold text-slate-950">{item.nama_barang}</p>
                <p className="mt-0.5 font-mono text-xs text-slate-500">{item.kode_barang}</p>
              </td>
              <td className="px-4 py-4 text-slate-600">
                {[item.merek, item.jenis, item.varian, item.ukuran]
                  .filter(Boolean)
                  .join(" · ") || "—"}
              </td>
              <td className="px-4 py-4 text-right font-mono text-xs font-semibold">
                {item.harga_jual_aktif === null
                  ? "Belum diatur"
                  : rupiah.format(item.harga_jual_aktif)}
              </td>
              <td className="px-4 py-4 text-right">
                <span className="font-mono font-semibold">{item.stok_saat_ini}</span>{" "}
                <span className="text-xs text-slate-500">{item.satuan}</span>
              </td>
              <td className="px-4 py-4">
                <span className={`inline-flex border px-2 py-1 text-[11px] font-semibold ${item.status === "Aktif" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-slate-200 bg-slate-100 text-slate-600"}`}>
                  {item.status}
                </span>
              </td>
              <td className="px-4 py-4 text-right">
                {onEdit && <button
                  type="button"
                  onClick={(event) => onEdit(item, event.currentTarget)}
                  className="text-xs font-semibold text-emerald-800 underline underline-offset-2"
                >
                  Edit
                </button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
