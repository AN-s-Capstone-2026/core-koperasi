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
      <section className="rounded-[20px] border border-slate-200/70 bg-white p-6 shadow-[0_12px_32px_-16px_rgba(15,23,42,0.09)] sm:flex sm:items-end sm:justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-700">
            Operasional koperasi
          </p>
          <h2 className="mt-1.5 text-[20px] font-extrabold tracking-[-0.02em] text-[#0B1120]">
            Kendalikan setiap unit dari satu buku kerja.
          </h2>
          <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-slate-500">
            Saldo dan aktivitas berasal dari perhitungan server. Buka unit untuk penugasan Pengelola dan ledger transaksi.
          </p>
        </div>
        <button
          ref={trigger}
          type="button"
          onClick={() => dialog.current?.showModal()}
          className="mt-4 inline-flex h-10 shrink-0 items-center justify-center rounded-[10px] bg-[#0B1120] px-5 text-xs font-semibold text-white shadow-[0_8px_20px_-8px_rgba(11,17,32,0.45)] hover:bg-[#172038] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1120] focus-visible:ring-offset-2 transition cursor-pointer sm:mt-0"
        >
          Tambah unit
        </button>
      </section>

      <section className="grid gap-3 rounded-[18px] border border-slate-200/70 bg-white p-4 shadow-[0_10px_28px_-16px_rgba(15,23,42,0.08)] sm:grid-cols-[minmax(0,1fr)_12rem_10rem]">
        <label className="text-xs font-semibold text-[#0B1120]">
          Cari unit
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Nama atau deskripsi"
            className="mt-1.5 h-10 w-full rounded-[10px] border border-slate-200 bg-white px-3.5 text-sm font-normal outline-none transition focus:border-[#0B1120] focus:ring-2 focus:ring-blue-500/15"
          />
        </label>
        <label className="text-xs font-semibold text-[#0B1120]">
          Jenis
          <select
            value={jenis}
            onChange={(event) => { setJenis(event.target.value as JenisUnitUsahaKode | ""); setPage(1); }}
            className="mt-1.5 h-10 w-full rounded-[10px] border border-slate-200 bg-white px-3 text-sm font-normal outline-none transition focus:border-[#0B1120] focus:ring-2 focus:ring-blue-500/15"
          >
            <option value="">Semua jenis</option>
            {unit.jenisUnit.map((type) => <option key={type.kode} value={type.kode}>{type.nama}</option>)}
          </select>
        </label>
        <label className="text-xs font-semibold text-[#0B1120]">
          Status
          <select
            value={status}
            onChange={(event) => { setStatus(event.target.value as StatusUnitUsaha | ""); setPage(1); }}
            className="mt-1.5 h-10 w-full rounded-[10px] border border-slate-200 bg-white px-3 text-sm font-normal outline-none transition focus:border-[#0B1120] focus:ring-2 focus:ring-blue-500/15"
          >
            <option value="">Semua</option>
            <option>Aktif</option>
            <option>Nonaktif</option>
          </select>
        </label>
      </section>

      {unit.loading ? (
        <InlineSpinner label="Memuat unit usaha..." />
      ) : unit.error ? (
        <div role="alert" className="rounded-[18px] border border-rose-200/80 bg-rose-50/90 p-5 text-sm text-rose-800">
          <p className="font-semibold">Data unit tidak dapat dimuat.</p>
          <p className="mt-1 text-xs">{unit.error}</p>
          <button onClick={unit.reload} className="mt-3 rounded-[9px] border border-rose-300 bg-white px-3.5 py-1.5 text-xs font-semibold hover:bg-rose-100 transition cursor-pointer">Coba lagi</button>
        </div>
      ) : unit.units.length === 0 ? (
        <div className="rounded-[20px] border border-dashed border-slate-300 bg-white p-10 text-center">
          <h3 className="font-bold text-[#0B1120]">{query || jenis || status ? "Tidak ada hasil yang cocok" : "Belum ada unit usaha"}</h3>
          <p className="mt-1 text-sm text-slate-500">{query || jenis || status ? "Ubah pencarian atau filter untuk melihat unit lain." : "Tambahkan unit pertama untuk mulai mencatat operasional."}</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[20px] border border-slate-200/70 bg-white shadow-[0_12px_32px_-16px_rgba(15,23,42,0.09)]">
          <table className="min-w-[800px] w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr><th className="px-5 py-3.5">Unit</th><th className="px-5 py-3.5">Status</th><th className="px-5 py-3.5">Pengelola</th><th className="px-5 py-3.5 text-right">Saldo</th><th className="px-5 py-3.5 text-right">Aktivitas tercatat</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {unit.units.map((item) => (
                <tr key={item.id_unit_usaha} className="hover:bg-[#F8FAFF] transition-colors">
                  <td className="px-5 py-4"><Link href={`/dashboard/pengurus/unit-usaha/${item.id_unit_usaha}`} className="font-bold text-[#0B1120] hover:text-blue-700 hover:underline">{item.nama_unit}</Link><p className="mt-0.5 text-xs text-slate-500">{item.jenis_label}</p></td>
                  <td className="px-5 py-4"><span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${item.status === "Aktif" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-slate-100 text-slate-600"}`}>{item.status}</span></td>
                  <td className="px-5 py-4 text-slate-700">{item.pengelola.length > 0 ? `${item.pengelola.length} orang` : "Belum ditugaskan"}</td>
                  <td className="px-5 py-4 text-right font-mono text-xs font-semibold text-[#0B1120]">{rupiah.format(item.saldo_saat_ini)}</td>
                  <td className="px-5 py-4 text-right text-slate-500">{item.jumlah_transaksi} transaksi sepanjang waktu</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && <nav aria-label="Pagination unit usaha" className="flex items-center justify-between text-xs text-slate-600"><span>Halaman {page} dari {totalPages}</span><div className="flex gap-2"><button disabled={page === 1} onClick={() => setPage((value) => value - 1)} className="rounded-[9px] border border-slate-200 bg-white px-3.5 py-2 font-semibold hover:bg-slate-50 disabled:opacity-40 cursor-pointer">Sebelumnya</button><button disabled={page === totalPages} onClick={() => setPage((value) => value + 1)} className="rounded-[9px] border border-slate-200 bg-white px-3.5 py-2 font-semibold hover:bg-slate-50 disabled:opacity-40 cursor-pointer">Berikutnya</button></div></nav>}

      <dialog ref={dialog} onClose={() => trigger.current?.focus()} className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-[22px] border border-slate-200/80 bg-white p-0 shadow-2xl backdrop:bg-[#0B1120]/50 backdrop:backdrop-blur-[2px]">
        <form onSubmit={submit} className="p-6 sm:p-7">
          <h2 className="text-lg font-extrabold tracking-[-0.015em] text-[#0B1120]">Tambah unit usaha</h2>
          <p className="mt-1 text-sm text-slate-500">Unit baru langsung berstatus aktif.</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="text-xs font-semibold text-[#0B1120]">Nama unit<input autoFocus value={form.nama_unit} onChange={(e) => setForm({...form, nama_unit: e.target.value})} className="mt-1.5 h-10 w-full rounded-[10px] border border-slate-200 px-3.5 text-sm font-normal outline-none focus:border-[#0B1120] focus:ring-2 focus:ring-blue-500/15" /></label>
            <label className="text-xs font-semibold text-[#0B1120]">Jenis<select value={form.jenis_utama} onChange={(e) => { const kode = e.target.value as JenisUnitUsahaKode; const pilihan = unit.jenisUnit.find((item) => item.kode === kode); setForm({...form, jenis_utama: kode, modul_aktif: pilihan?.modul_default ?? []}); }} className="mt-1.5 h-10 w-full rounded-[10px] border border-slate-200 bg-white px-3 text-sm font-normal outline-none focus:border-[#0B1120] focus:ring-2 focus:ring-blue-500/15">{unit.jenisUnit.map((item) => <option key={item.kode} value={item.kode} disabled={!jenisUnitBolehDibuat(item.kode)}>{jenisUnitBolehDibuat(item.kode) ? item.nama : `${item.nama} (belum aktif)`}</option>)}</select><span className="mt-1 block text-[11px] font-normal text-slate-500">Saat ini hanya <strong>Toko / Barang</strong> yang dapat dibuat. Jenis lain menunggu modul operasionalnya.</span></label>
            <label className="text-xs font-semibold text-[#0B1120] sm:col-span-2">Deskripsi<textarea value={form.deskripsi ?? ""} onChange={(e) => setForm({...form, deskripsi: e.target.value})} className="mt-1.5 min-h-20 w-full rounded-[10px] border border-slate-200 px-3.5 py-2.5 text-sm font-normal outline-none focus:border-[#0B1120] focus:ring-2 focus:ring-blue-500/15" /></label>
            <label className="text-xs font-semibold text-[#0B1120] sm:col-span-2">Alamat<input value={form.alamat ?? ""} onChange={(e) => setForm({...form, alamat: e.target.value})} className="mt-1.5 h-10 w-full rounded-[10px] border border-slate-200 px-3.5 text-sm font-normal outline-none focus:border-[#0B1120] focus:ring-2 focus:ring-blue-500/15" /></label>
          </div>
          {formError && <p role="alert" className="mt-3 text-xs font-medium text-rose-600">{formError}</p>}
          <div className="mt-6 flex justify-end gap-2.5"><button type="button" onClick={closeDialog} className="rounded-[10px] border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-[#0B1120] hover:bg-slate-50 cursor-pointer">Batal</button><button disabled={unit.acting} className="rounded-[10px] bg-[#0B1120] px-5 py-2 text-xs font-semibold text-white hover:bg-[#172038] disabled:opacity-50 cursor-pointer">{unit.acting ? "Menyimpan…" : "Simpan unit"}</button></div>
        </form>
      </dialog>
    </PengurusShell>
  );
}
