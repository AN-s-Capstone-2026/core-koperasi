import type { Barang } from "@/types/retail";

export interface PembelianItemDraft {
  key: number;
  id_barang: string;
  jumlah: string;
  harga_beli_per_unit: string;
  harga_jual_baru: string;
}

export default function PembelianItemRow({
  index,
  value,
  products,
  canRemove,
  onChange,
  onRemove,
}: {
  index: number;
  value: PembelianItemDraft;
  products: Barang[];
  canRemove: boolean;
  onChange: (next: PembelianItemDraft) => void;
  onRemove: () => void;
}) {
  return (
    <fieldset className="grid gap-3 border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-[minmax(12rem,1fr)_8rem_10rem_10rem_auto]">
      <legend className="px-1 text-xs font-semibold text-slate-700">Item {index + 1}</legend>
      <label className="text-xs font-medium">Barang<select required value={value.id_barang} onChange={(event) => onChange({ ...value, id_barang: event.target.value })} className="mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-sm"><option value="">Pilih barang</option>{products.map((product) => <option key={product.id_barang} value={product.id_barang}>{product.kode_barang} — {product.nama_barang}</option>)}</select></label>
      <label className="text-xs font-medium">Jumlah<input required type="number" min="1" step="1" value={value.jumlah} onChange={(event) => onChange({ ...value, jumlah: event.target.value })} className="mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-sm" /></label>
      <label className="text-xs font-medium">Harga beli/unit<input required type="number" min="1" step="1" value={value.harga_beli_per_unit} onChange={(event) => onChange({ ...value, harga_beli_per_unit: event.target.value })} className="mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-sm" /></label>
      <label className="text-xs font-medium">Harga jual baru<input type="number" min="1" step="1" value={value.harga_jual_baru} onChange={(event) => onChange({ ...value, harga_jual_baru: event.target.value })} placeholder="Opsional" className="mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-sm" /></label>
      <button type="button" disabled={!canRemove} onClick={onRemove} className="self-end border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 disabled:opacity-30">Hapus</button>
    </fieldset>
  );
}
