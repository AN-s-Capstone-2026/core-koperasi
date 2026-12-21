"use client";

import Link from "next/link";
import { FormEvent, useRef, useState } from "react";

import { hitungPratinjauPembelian } from "@/lib/retail";
import { bangunHtmlNotaPembelian, cetakNotaHtml, namaFileNota, unduhNotaHtml } from "@/lib/nota-transaksi";
import type { Barang, BuatPembelianInput, Pemasok, Pembelian } from "@/types/retail";
import PembelianConfirmation from "./PembelianConfirmation";
import PembelianItemRow, { type PembelianItemDraft } from "./PembelianItemRow";

const rupiah = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
const emptyItem = (key: number): PembelianItemDraft => ({ key, id_barang: "", jumlah: "", harga_beli_per_unit: "", harga_jual_baru: "" });

export default function PembelianForm({
  idUnit,
  products,
  suppliers,
  balance,
  acting,
  onCreate,
}: {
  idUnit: number;
  products: Barang[];
  suppliers: Pemasok[];
  balance: number;
  acting: boolean;
  onCreate: (payload: BuatPembelianInput) => Promise<{ ok: boolean; data?: Pembelian; code?: string; message?: string }>;
}) {
  const nextKey = useRef(2);
  const submitTrigger = useRef<HTMLButtonElement>(null);
  const [date, setDate] = useState(today());
  const [supplierMode, setSupplierMode] = useState("free");
  const [supplierName, setSupplierName] = useState("");
  const [invoice, setInvoice] = useState("");
  const [items, setItems] = useState<PembelianItemDraft[]>([emptyItem(1)]);
  const [pending, setPending] = useState<{ payload: BuatPembelianInput; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<Pembelian | null>(null);

  const prepare = (event: FormEvent) => {
    event.preventDefault();
    const parsed = items.map((item) => ({
      id_barang: Number(item.id_barang),
      jumlah: Number(item.jumlah),
      harga_beli_per_unit: Number(item.harga_beli_per_unit),
      harga_jual_baru: item.harga_jual_baru ? Number(item.harga_jual_baru) : null,
    }));
    if (parsed.some((item) => !Number.isInteger(item.id_barang) || item.id_barang <= 0)) return setError("Pilih barang pada setiap item.");
    if (new Set(parsed.map((item) => item.id_barang)).size !== parsed.length) return setError("Barang yang sama tidak boleh ditambahkan dua kali.");
    let preview;
    try {
      preview = hitungPratinjauPembelian(parsed);
    } catch (caught) {
      return setError(caught instanceof Error ? caught.message : "Rincian pembelian tidak valid.");
    }
    const selectedSupplier = supplierMode === "free" ? null : suppliers.find((item) => item.id_pemasok === Number(supplierMode));
    const name = selectedSupplier?.nama ?? supplierName.trim();
    if (!name) return setError("Pemasok wajib dipilih atau diisi.");
    setError(null);
    setPending({ payload: { tanggal_pembelian: date, id_pemasok: selectedSupplier?.id_pemasok ?? null, nama_pemasok: name, nomor_faktur: invoice.trim() || null, items: parsed }, total: preview.total });
  };
  const confirm = async () => {
    if (!pending) return;
    const result = await onCreate(pending.payload);
    if (!result.ok) {
      setError(result.message ?? "Pembelian gagal disimpan.");
      setPending(null);
      submitTrigger.current?.focus();
      return;
    }
    setSuccess(result.data ?? null);
    setPending(null);
    setInvoice("");
    setItems([emptyItem(nextKey.current++)]);
    submitTrigger.current?.focus();
  };

  return (
    <>
      {success && <div role="status" className="flex flex-wrap items-center justify-between gap-3 border-l-4 border-emerald-700 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"><div><p className="font-semibold">Pembelian {success.no_referensi} berhasil dicatat.</p><p>Total server: {rupiah.format(success.total_pembelian)}{success.baris_buku_kas ? ` · saldo setelah transaksi: ${rupiah.format(success.baris_buku_kas.saldo_setelah)}` : ""}</p></div><div className="flex gap-2"><button type="button" onClick={() => unduhNotaHtml(bangunHtmlNotaPembelian(success), namaFileNota("nota-pembelian", success.no_referensi))} className="border border-emerald-700 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900">Simpan Nota</button><button type="button" onClick={() => cetakNotaHtml(bangunHtmlNotaPembelian(success))} className="bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white">Cetak Nota</button></div></div>}
      {error && <div role="alert" className="border-l-4 border-red-700 bg-red-50 px-4 py-3 text-sm text-red-900">{error}</div>}
      <form onSubmit={prepare} className="space-y-5">
        <section className="grid gap-4 border border-slate-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-xs font-medium">Tanggal pembelian<input required type="date" value={date} onChange={(event) => setDate(event.target.value)} className="mt-1.5 w-full border border-slate-300 px-3 py-2 text-sm" /></label>
          <label className="text-xs font-medium">Sumber pemasok<select value={supplierMode} onChange={(event) => setSupplierMode(event.target.value)} className="mt-1.5 w-full border border-slate-300 px-3 py-2 text-sm"><option value="free">Isi nama pemasok</option>{suppliers.map((supplier) => <option key={supplier.id_pemasok} value={supplier.id_pemasok}>{supplier.nama}</option>)}</select></label>
          {supplierMode === "free" && <label className="text-xs font-medium">Nama pemasok<input required value={supplierName} onChange={(event) => setSupplierName(event.target.value)} className="mt-1.5 w-full border border-slate-300 px-3 py-2 text-sm" /></label>}
          <label className="text-xs font-medium">Nomor faktur<input value={invoice} onChange={(event) => setInvoice(event.target.value)} placeholder="Opsional" className="mt-1.5 w-full border border-slate-300 px-3 py-2 text-sm" /></label>
        </section>
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold text-slate-950">Rincian barang</h2><p className="text-xs text-slate-500">Subtotal dan total di bawah adalah preview; server menghitung ulang saat disimpan.</p></div><div className="flex gap-3"><Link href={`/dashboard/pengurus/unit-usaha/${idUnit}/barang`} className="text-xs font-semibold text-emerald-800 underline">Kelola barang</Link><button type="button" onClick={() => setItems((value) => [...value, emptyItem(nextKey.current++)])} className="border border-slate-300 px-3 py-2 text-xs font-semibold">Tambah item</button></div></div>
          {items.map((item, index) => <PembelianItemRow key={item.key} index={index} value={item} products={products} canRemove={items.length > 1} onChange={(next) => setItems((value) => value.map((row) => row.key === item.key ? next : row))} onRemove={() => setItems((value) => value.filter((row) => row.key !== item.key))} />)}
        </section>
        <div className="flex flex-wrap items-center justify-between gap-4 border border-slate-200 bg-white p-5"><div><p className="text-xs uppercase tracking-wider text-slate-500">Saldo Buku Kas</p><p className="mt-1 font-mono text-lg font-semibold">{rupiah.format(balance)}</p></div><button ref={submitTrigger} disabled={acting || products.length === 0} className="bg-slate-950 px-5 py-3 text-xs font-semibold text-white disabled:opacity-40">Tinjau pembelian</button></div>
      </form>
      {pending && <PembelianConfirmation total={pending.total} balance={balance} itemCount={pending.payload.items.length} acting={acting} onCancel={() => { setPending(null); submitTrigger.current?.focus(); }} onConfirm={confirm} />}
    </>
  );
}
