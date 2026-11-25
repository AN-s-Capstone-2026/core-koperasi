"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";

import PengurusShell from "../_components/PengurusShell";
import {
  BukanPengurusCard,
  FullPageSpinner,
  InlineSpinner,
} from "../_components/PengurusStates";
import { usePengurusSession } from "../_hooks/usePengurusSession";
import { useUnitUsaha } from "./_hooks/useUnitUsaha";
import { jenisUnitBolehDibuat } from "@/lib/unit-usaha";
import type { JenisUnitUsahaKode, StatusUnitUsaha, UnitUsahaInput } from "@/types/unit-usaha";
import UnitUsahaTabs from "./_components/UnitUsahaTabs";

const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

const emptyForm: UnitUsahaInput = {
  nama_unit: "",
  jenis_utama: "TOKO_BARANG",
  modul_aktif: [],
  deskripsi: "",
  alamat: "",
};

export default function UnitUsahaPage() {
  const session = usePengurusSession();
  const idKoperasi = session.koperasiAktif?.id_koperasi ?? null;
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [jenis, setJenis] = useState<JenisUnitUsahaKode | "">("");
  const [status, setStatus] = useState<StatusUnitUsaha | "">("");
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<UnitUsahaInput>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const unit = useUnitUsaha(idKoperasi, {
    q: query,
    jenis,
    status,
    page,
    limit: 20,
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const closeDialog = () => {
    dialog.current?.close();
    trigger.current?.focus();
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.nama_unit.trim() || !form.jenis_utama) {
      setFormError("Nama dan jenis unit wajib diisi.");
      return;
    }
    if (!jenisUnitBolehDibuat(form.jenis_utama)) {
      setFormError("Jenis unit ini belum didukung. Pilih Toko / Barang.");
      return;
    }
    const jenisTerpilih = unit.jenisUnit.find((item) => item.kode === form.jenis_utama);
    const result = await unit.create({
      ...form,
      modul_aktif: form.modul_aktif?.length
        ? form.modul_aktif
        : jenisTerpilih?.modul_default ?? [],
    });
    if (!result.ok) {
      setFormError(result.message ?? "Unit gagal dibuat.");
      return;
    }
    setForm(emptyForm);
    setFormError(null);
    closeDialog();
  };

  if (session.loading) return <FullPageSpinner />;
  if (!session.koperasiAktif || idKoperasi === null)
    return (
      <PengurusShell session={session} activeId="unit-usaha" title="Unit Usaha">
        <BukanPengurusCard
          judul="Tidak Ada Koperasi yang Dikelola"
          deskripsi="Direktori unit usaha tersedia bagi Pengurus aktif."
          tautanLabel="Kembali ke ringkasan"
          tautanHref="/dashboard/pengurus"
        />
      </PengurusShell>
    );

  const totalPages = unit.meta
    ? Math.max(1, Math.ceil(unit.meta.total / unit.meta.limit))
    : 1;

  return (
    <PengurusShell
      session={session}
      activeId="unit-usaha"
      title="Unit Usaha"
      subtitle={session.koperasiAktif.koperasi.nama_koperasi}
      topbarBadge={`${unit.meta?.total ?? unit.units.length} unit`}
    >
      <UnitUsahaTabs />
      <section className="border-b border-slate-300 pb-5 sm:flex sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">
            Operasional koperasi
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
            Kendalikan setiap unit dari satu buku kerja.
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            Saldo dan aktivitas berasal dari perhitungan server. Buka unit untuk penugasan Pengelola dan ledger transaksi.
          </p>
        </div>
        <button
          ref={trigger}
          type="button"
          onClick={() => dialog.current?.showModal()}
          className="mt-4 rounded-md bg-slate-950 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 sm:mt-0"
        >
          Tambah unit
        </button>
      </section>

      <section className="grid gap-3 border border-slate-200 bg-white p-4 sm:grid-cols-[minmax(0,1fr)_12rem_10rem]">
        <label className="text-xs font-medium text-slate-700">
          Cari unit
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Nama atau deskripsi"
            className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-700 focus:ring-1 focus:ring-emerald-700"
          />
        </label>
        <label className="text-xs font-medium text-slate-700">
          Jenis
          <select
            value={jenis}
            onChange={(event) => { setJenis(event.target.value as JenisUnitUsahaKode | ""); setPage(1); }}
            className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">Semua jenis</option>
            {unit.jenisUnit.map((type) => <option key={type.kode} value={type.kode}>{type.nama}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-700">
          Status
          <select
            value={status}
            onChange={(event) => { setStatus(event.target.value as StatusUnitUsaha | ""); setPage(1); }}
            className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">Semua</option>
            <option>Aktif</option>
            <option>Nonaktif</option>
          </select>
        </label>
      </section>

      {unit.loading ? (
        <div className="border border-slate-200 bg-white p-10 text-center"><InlineSpinner label="Memuat unit usaha..." /></div>
      ) : unit.error ? (
        <div role="alert" className="border border-red-200 bg-red-50 p-5 text-sm text-red-800">
          <p className="font-semibold">Data unit tidak dapat dimuat.</p>
          <p className="mt-1">{unit.error}</p>
          <button onClick={unit.reload} className="mt-3 underline">Coba lagi</button>
        </div>
      ) : unit.units.length === 0 ? (
        <div className="border border-dashed border-slate-300 bg-white p-10 text-center">
          <h3 className="font-semibold text-slate-900">{query || jenis || status ? "Tidak ada hasil yang cocok" : "Belum ada unit usaha"}</h3>
          <p className="mt-1 text-sm text-slate-500">{query || jenis || status ? "Ubah pencarian atau filter untuk melihat unit lain." : "Tambahkan unit pertama untuk mulai mencatat operasional."}</p>
        </div>
      ) : (
        <div className="overflow-x-auto border border-slate-200 bg-white">
          <table className="min-w-[800px] w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
              <tr><th className="px-4 py-3">Unit</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Pengelola</th><th className="px-4 py-3 text-right">Saldo</th><th className="px-4 py-3 text-right">Aktivitas tercatat</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {unit.units.map((item) => (
                <tr key={item.id_unit_usaha} className="hover:bg-emerald-50/40">
                  <td className="px-4 py-4"><Link href={`/dashboard/pengurus/unit-usaha/${item.id_unit_usaha}`} className="font-semibold text-slate-950 hover:text-emerald-800 hover:underline">{item.nama_unit}</Link><p className="mt-0.5 text-xs text-slate-500">{item.jenis_label}</p></td>
                  <td className="px-4 py-4"><span className={`inline-flex border px-2 py-1 text-[11px] font-semibold ${item.status === "Aktif" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-slate-200 bg-slate-100 text-slate-600"}`}>{item.status}</span></td>
                  <td className="px-4 py-4 text-slate-700">{item.pengelola.length > 0 ? `${item.pengelola.length} orang` : "Belum ditugaskan"}</td>
                  <td className="px-4 py-4 text-right font-mono text-xs font-semibold text-slate-900">{rupiah.format(item.saldo_saat_ini)}</td>
                  <td className="px-4 py-4 text-right text-slate-600">{item.jumlah_transaksi} transaksi sepanjang waktu</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && <nav aria-label="Pagination unit usaha" className="flex items-center justify-between text-xs text-slate-600"><span>Halaman {page} dari {totalPages}</span><div className="flex gap-2"><button disabled={page === 1} onClick={() => setPage((value) => value - 1)} className="border border-slate-300 px-3 py-2 disabled:opacity-40">Sebelumnya</button><button disabled={page === totalPages} onClick={() => setPage((value) => value + 1)} className="border border-slate-300 px-3 py-2 disabled:opacity-40">Berikutnya</button></div></nav>}

      <dialog ref={dialog} onClose={() => trigger.current?.focus()} className="m-auto w-[min(32rem,calc(100%-2rem))] border border-slate-300 bg-white p-0 backdrop:bg-slate-950/50">
        <form onSubmit={submit} className="p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-slate-950">Tambah unit usaha</h2>
          <p className="mt-1 text-sm text-slate-500">Unit baru langsung berstatus aktif.</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="text-xs font-medium">Nama unit<input autoFocus value={form.nama_unit} onChange={(e) => setForm({...form, nama_unit: e.target.value})} className="mt-1 w-full border border-slate-300 px-3 py-2 text-sm" /></label>
            <label className="text-xs font-medium">Jenis<select value={form.jenis_utama} onChange={(e) => { const kode = e.target.value as JenisUnitUsahaKode; const pilihan = unit.jenisUnit.find((item) => item.kode === kode); setForm({...form, jenis_utama: kode, modul_aktif: pilihan?.modul_default ?? []}); }} className="mt-1 w-full border border-slate-300 bg-white px-3 py-2 text-sm">{unit.jenisUnit.map((item) => <option key={item.kode} value={item.kode} disabled={!jenisUnitBolehDibuat(item.kode)}>{jenisUnitBolehDibuat(item.kode) ? item.nama : `${item.nama} (belum aktif)`}</option>)}</select><span className="mt-1 block text-[11px] font-normal text-slate-500">Saat ini hanya <strong>Toko / Barang</strong> yang dapat dibuat. Jenis lain menunggu modul operasionalnya.</span></label>
            <label className="text-xs font-medium sm:col-span-2">Deskripsi<textarea value={form.deskripsi ?? ""} onChange={(e) => setForm({...form, deskripsi: e.target.value})} className="mt-1 min-h-20 w-full border border-slate-300 px-3 py-2 text-sm" /></label>
            <label className="text-xs font-medium sm:col-span-2">Alamat<input value={form.alamat ?? ""} onChange={(e) => setForm({...form, alamat: e.target.value})} className="mt-1 w-full border border-slate-300 px-3 py-2 text-sm" /></label>
          </div>
          {formError && <p role="alert" className="mt-3 text-xs text-red-700">{formError}</p>}
          <div className="mt-6 flex justify-end gap-2"><button type="button" onClick={closeDialog} className="border border-slate-300 px-4 py-2 text-xs">Batal</button><button disabled={unit.acting} className="bg-slate-950 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">{unit.acting ? "Menyimpan…" : "Simpan unit"}</button></div>
        </form>
      </dialog>
    </PengurusShell>
  );
}
