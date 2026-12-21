"use client";

import { FormEvent, useRef, useState } from "react";
import PemilihAnggota, { type AnggotaPilihan } from "@/app/dashboard/pengurus/simpanan/_components/PemilihAnggota";
import { hitungPratinjauPenjualan, pelangganPenjualan } from "@/lib/retail-helpers";
import { bangunHtmlNotaPenjualan, cetakNotaHtml, namaFileNota, unduhNotaHtml } from "@/lib/nota-transaksi";
import type { Barang, BuatPenjualanInput, JenisPelanggan, Penjualan } from "@/types/retail";
import PenjualanConfirmation from "./PenjualanConfirmation";

const rupiah = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
type Draft = { key: number; id: string; qty: string; price: string };

export default function PenjualanForm({ idKoperasi, products, acting, onCreate }: { idKoperasi: number; products: Barang[]; acting: boolean; onCreate: (payload: BuatPenjualanInput) => Promise<{ ok: boolean; data?: Penjualan; message?: string }> }) {
  const next = useRef(2);
  const submitTrigger = useRef<HTMLButtonElement>(null);
  const [date, setDate] = useState(today());
  const [method, setMethod] = useState<"Tunai" | "Transfer">("Tunai");
  const [customerType, setCustomerType] = useState<JenisPelanggan>("Umum");
  const [member, setMember] = useState<AnggotaPilihan | null>(null);
  const [reference, setReference] = useState("");
  const [rows, setRows] = useState<Draft[]>([{ key: 1, id: "", qty: "", price: "" }]);
  const [pending, setPending] = useState<BuatPenjualanInput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<Penjualan | null>(null);

  const updateProduct = (row: Draft, id: string) => {
    const product = products.find((item) => item.id_barang === Number(id));
    setRows((all) => all.map((item) => item.key === row.key ? { ...item, id, price: product?.harga_jual_aktif ? String(product.harga_jual_aktif) : "" } : item));
  };
  const parsedItems = () => rows.map((row) => ({ id_barang: Number(row.id), jumlah: Number(row.qty), harga_jual_per_unit: Number(row.price) }));
  const preview = (() => { try { return hitungPratinjauPenjualan(parsedItems()); } catch { return { subtotals: rows.map(() => 0), totalJumlah: 0, total: 0 }; } })();

  const prepare = (event: FormEvent) => {
    event.preventDefault();
    const items = parsedItems();
    if (items.some((item) => !Number.isInteger(item.id_barang) || item.id_barang <= 0)) return setError("Pilih barang pada setiap item.");
    try { hitungPratinjauPenjualan(items); } catch (caught) { return setError(caught instanceof Error ? caught.message : "Rincian penjualan tidak valid."); }
    if (new Set(items.map((item) => item.id_barang)).size !== items.length) return setError("Barang yang sama tidak boleh muncul dua kali.");
    const unavailable = items.find((item) => (products.find((product) => product.id_barang === item.id_barang)?.stok_saat_ini ?? 0) < item.jumlah);
    if (unavailable) return setError("Jumlah melebihi stok yang tersedia.");
    try {
      const customer = pelangganPenjualan(customerType, member);
      setPending({ tanggal_penjualan: date, metode: method, ...customer, referensi_eksternal: reference.trim() || null, items });
      setError(null);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Pelanggan tidak valid."); }
  };
  const confirm = async () => {
    if (!pending) return;
    const result = await onCreate(pending);
    if (!result.ok) { setPending(null); setError(result.message ?? "Penjualan gagal disimpan."); submitTrigger.current?.focus(); return; }
    setSuccess(result.data ?? null); setPending(null); setError(null);
    setRows([{ key: next.current++, id: "", qty: "", price: "" }]); setReference(""); setMember(null); setCustomerType("Umum");
    submitTrigger.current?.focus();
  };

  return <>
    {success && <div role="status" aria-live="polite" className="flex flex-wrap items-center justify-between gap-3 border-l-4 border-emerald-700 bg-emerald-50 p-4 text-sm"><div><p className="font-semibold">Penjualan {success.no_referensi} berhasil dicatat.</p><p>Total {rupiah.format(success.total_penjualan)} · {success.pelanggan.jenis === "Anggota" ? `${success.pelanggan.nama} (${success.pelanggan.no_anggota})` : "Pelanggan umum"}</p></div><div className="flex gap-2"><button type="button" onClick={() => unduhNotaHtml(bangunHtmlNotaPenjualan(success), namaFileNota("nota-penjualan", success.no_referensi))} className="border border-emerald-700 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900">Simpan Nota</button><button type="button" onClick={() => cetakNotaHtml(bangunHtmlNotaPenjualan(success))} className="bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white">Cetak Nota</button></div></div>}
    {error && <p role="alert" className="border-l-4 border-red-700 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
    <form onSubmit={prepare} className="space-y-5">
      <section className="grid gap-4 border border-slate-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs font-medium">Jenis pelanggan<select value={customerType} onChange={(event) => { setCustomerType(event.target.value as JenisPelanggan); setMember(null); }} className="mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-sm"><option value="Umum">Pelanggan umum</option><option value="Anggota">Anggota koperasi</option></select></label>
        <label className="text-xs font-medium">Tanggal penjualan<input required type="date" value={date} onChange={(event) => setDate(event.target.value)} className="mt-1.5 w-full border border-slate-300 px-3 py-2 text-sm" /></label>
        <label className="text-xs font-medium">Metode pembayaran<select value={method} onChange={(event) => setMethod(event.target.value as typeof method)} className="mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-sm"><option>Tunai</option><option>Transfer</option></select></label>
        <label className="text-xs font-medium">Referensi eksternal<input value={reference} onChange={(event) => setReference(event.target.value)} placeholder="Contoh: POS-1042…" autoComplete="off" name="referensi_penjualan" className="mt-1.5 w-full border border-slate-300 px-3 py-2 text-sm" /></label>
        {customerType === "Anggota" && <div className="sm:col-span-2 lg:col-span-4"><label id="pelanggan-anggota" className="mb-1.5 block text-xs font-medium">Anggota pelanggan</label><PemilihAnggota idKoperasi={idKoperasi} nilai={member} onPilih={setMember} idLabel="pelanggan-anggota" /></div>}
      </section>
      <section className="space-y-3"><div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="font-semibold">Barang Terjual</h2><p className="text-xs text-slate-500">Harga aktif terisi otomatis. Periksa harga sebelum melanjutkan.</p></div><button type="button" onClick={() => setRows((items) => [...items, { key: next.current++, id: "", qty: "", price: "" }])} className="border border-slate-300 px-3 py-2 text-xs font-semibold hover:border-emerald-700">Tambah Item</button></div>
        {rows.map((row, index) => <fieldset key={row.key} className="grid gap-3 border border-slate-200 bg-slate-50 p-4 sm:grid-cols-[minmax(0,1fr)_8rem_10rem_8rem_auto]"><legend className="px-1 text-xs font-semibold">Item {index + 1}</legend><label className="min-w-0 text-xs">Barang<select required value={row.id} onChange={(event) => updateProduct(row, event.target.value)} className="mt-1 w-full border bg-white px-3 py-2"><option value="">Pilih barang</option>{products.map((product) => <option key={product.id_barang} value={product.id_barang}>{product.kode_barang} — {product.nama_barang}</option>)}</select></label><label className="text-xs">Jumlah<input required type="number" min="1" step="1" value={row.qty} onChange={(event) => setRows((items) => items.map((item) => item.key === row.key ? { ...item, qty: event.target.value } : item))} className="mt-1 w-full border px-3 py-2" /></label><label className="text-xs">Harga/unit<input required type="number" min="1" step="1" value={row.price} onChange={(event) => setRows((items) => items.map((item) => item.key === row.key ? { ...item, price: event.target.value } : item))} className="mt-1 w-full border px-3 py-2" /></label><div className="self-end pb-2 text-right"><p className="text-[11px] text-slate-500">Subtotal</p><p className="font-mono text-sm font-semibold tabular-nums">{rupiah.format(preview.subtotals[index] ?? 0)}</p></div><button type="button" disabled={rows.length === 1} onClick={() => setRows((items) => items.filter((item) => item.key !== row.key))} className="self-end border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 disabled:opacity-30">Hapus</button></fieldset>)}
      </section>
      <section className="flex flex-wrap items-center justify-between gap-4 border border-slate-300 bg-white p-5"><dl className="flex gap-8 text-sm"><div><dt className="text-xs text-slate-500">Total jumlah</dt><dd className="mt-1 font-semibold tabular-nums">{preview.totalJumlah} barang</dd></div><div><dt className="text-xs text-slate-500">Total penjualan</dt><dd className="mt-1 font-mono text-xl font-bold tabular-nums">{rupiah.format(preview.total)}</dd></div></dl><button ref={submitTrigger} disabled={acting || products.length === 0} className="bg-slate-950 px-5 py-3 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-40">Tinjau Penjualan</button></section>
    </form>
    {pending && <PenjualanConfirmation payload={pending} member={member} products={products} acting={acting} onCancel={() => { setPending(null); submitTrigger.current?.focus(); }} onConfirm={confirm} />}
  </>;
}
