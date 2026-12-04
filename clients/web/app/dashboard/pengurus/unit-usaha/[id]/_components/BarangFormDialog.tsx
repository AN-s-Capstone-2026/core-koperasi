"use client";

import { FormEvent, useEffect, useRef, useState } from "react";

import type {
  Barang,
  BuatBarangInput,
  UbahBarangInput,
} from "@/types/retail";

type HasilSimpan = { ok: boolean; message?: string };

export default function BarangFormDialog({
  item,
  onClose,
  onCreate,
  onUpdate,
  acting,
}: {
  item: Barang | null;
  onClose: () => void;
  onCreate: (input: BuatBarangInput) => Promise<HasilSimpan>;
  onUpdate: (idBarang: number, input: UbahBarangInput) => Promise<HasilSimpan>;
  acting: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const close = () => {
    dialog.current?.close();
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const code = String(data.get("kode_barang") ?? "").trim();
    const name = String(data.get("nama_barang") ?? "").trim();
    const unit = String(data.get("satuan") ?? "").trim();
    const priceText = String(data.get("harga_jual_aktif") ?? "").trim();
    const price = priceText ? Number(priceText) : null;

    if (!code || !name || !unit) {
      setError("Kode, nama, dan satuan barang wajib diisi.");
      return;
    }
    if (price !== null && (!Number.isSafeInteger(price) || price <= 0)) {
      setError("Harga jual harus berupa Rupiah bulat positif.");
      return;
    }

    const values: BuatBarangInput = {
      kode_barang: code,
      nama_barang: name,
      merek: String(data.get("merek") ?? "").trim() || null,
      jenis: String(data.get("jenis") ?? "").trim() || null,
      varian: String(data.get("varian") ?? "").trim() || null,
      ukuran: String(data.get("ukuran") ?? "").trim() || null,
      satuan: unit,
      harga_jual_aktif: price,
    };
    const result = item
      ? await onUpdate(item.id_barang, {
          ...values,
          status: String(data.get("status")) as "Aktif" | "Nonaktif",
        })
      : await onCreate(values);
    if (!result.ok) {
      setError(result.message ?? "Barang gagal disimpan.");
      return;
    }
    close();
  };

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      className="m-auto w-[min(42rem,calc(100%-2rem))] border border-slate-300 bg-white p-0 backdrop:bg-slate-950/50"
    >
      <form onSubmit={submit} className="p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-slate-950">
          {item ? "Edit barang" : "Tambah barang"}
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Stok hanya berubah melalui pembelian, penjualan, atau reversal.
        </p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="text-xs font-medium">Kode barang<input autoFocus name="kode_barang" defaultValue={item?.kode_barang ?? ""} className="mt-1.5 w-full border border-slate-300 px-3 py-2 text-sm" /></label>
          <label className="text-xs font-medium">Nama barang<input name="nama_barang" defaultValue={item?.nama_barang ?? ""} className="mt-1.5 w-full border border-slate-300 px-3 py-2 text-sm" /></label>
          <label className="text-xs font-medium">Merek<input name="merek" defaultValue={item?.merek ?? ""} className="mt-1.5 w-full border border-slate-300 px-3 py-2 text-sm" /></label>
          <label className="text-xs font-medium">Jenis<input name="jenis" defaultValue={item?.jenis ?? ""} className="mt-1.5 w-full border border-slate-300 px-3 py-2 text-sm" /></label>
          <label className="text-xs font-medium">Varian<input name="varian" defaultValue={item?.varian ?? ""} className="mt-1.5 w-full border border-slate-300 px-3 py-2 text-sm" /></label>
          <label className="text-xs font-medium">Ukuran/kemasan<input name="ukuran" defaultValue={item?.ukuran ?? ""} className="mt-1.5 w-full border border-slate-300 px-3 py-2 text-sm" /></label>
          <label className="text-xs font-medium">Satuan<input name="satuan" defaultValue={item?.satuan ?? ""} placeholder="bungkus, botol, pcs" className="mt-1.5 w-full border border-slate-300 px-3 py-2 text-sm" /></label>
          <label className="text-xs font-medium">Harga jual aktif<input name="harga_jual_aktif" type="number" min="1" step="1" defaultValue={item?.harga_jual_aktif ?? ""} className="mt-1.5 w-full border border-slate-300 px-3 py-2 text-sm" /></label>
          {item && <label className="text-xs font-medium sm:col-span-2">Status<select name="status" defaultValue={item.status} className="mt-1.5 w-full border border-slate-300 px-3 py-2 text-sm"><option>Aktif</option><option>Nonaktif</option></select></label>}
        </div>
        {error && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={close} className="border border-slate-300 px-4 py-2 text-xs">Batal</button>
          <button disabled={acting} className="bg-slate-950 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">{acting ? "Menyimpan…" : "Simpan barang"}</button>
        </div>
      </form>
    </dialog>
  );
}
