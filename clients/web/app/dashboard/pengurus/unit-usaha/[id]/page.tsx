"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

import PengurusShell from "../../_components/PengurusShell";
import { FullPageSpinner, InlineSpinner } from "../../_components/PengurusStates";
import { usePengurusSession } from "../../_hooks/usePengurusSession";
import {
  fetchRingkasanUnit,
  fetchUnitUsahaDetail,
} from "@/lib/unit-usaha";
import type {
  RingkasanUnitUsaha,
  TransaksiUnitUsaha,
  UnitUsaha,
} from "@/types/unit-usaha";
import { useTransaksiUnit } from "../_hooks/useTransaksiUnit";
import { useUnitUsaha } from "../_hooks/useUnitUsaha";
import PengelolaAssignmentCard from "./_components/PengelolaAssignmentCard";
import BukuKasWorkspace from "../../buku-kas/_components/BukuKasWorkspace";
import UnitUsahaTabs from "../_components/UnitUsahaTabs";
import { useAccessTemplates } from "../hak-akses/_hooks/useAccessTemplates";

const rupiah = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });

export default function UnitUsahaDetailPage() {
  const params = useParams<{ id: string }>();
  const idUnit = Number(params.id);
  const session = usePengurusSession();
  const idKoperasi = session.koperasiAktif?.id_koperasi ?? null;
  const directory = useUnitUsaha(idKoperasi);
  const ledger = useTransaksiUnit(idKoperasi, idUnit, { page: 1, limit: 20 });
  const access = useAccessTemplates(idKoperasi);
  const [detail, setDetail] = useState<UnitUsaha | null>(null);
  const [summary, setSummary] = useState<RingkasanUnitUsaha | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (idKoperasi === null || !Number.isInteger(idUnit)) return;
    let cancelled = false;
    const accessToken = localStorage.getItem("access_token");
    if (!accessToken) return;
    void Promise.all([
      fetchUnitUsahaDetail(accessToken, idKoperasi, idUnit),
      fetchRingkasanUnit(accessToken, idKoperasi, idUnit),
    ]).then(([unitResult, summaryResult]) => {
      if (cancelled) return;
      if (!unitResult.success) { setDetail(null); setError(unitResult.error.message); return; }
      setDetail(unitResult.data);
      setSummary(summaryResult.success ? summaryResult.data : null);
      setError(null);
    });
    return () => { cancelled = true; };
  }, [idKoperasi, idUnit, refresh]);

  const changeStatus = async () => {
    if (!detail) return;
    const next = detail.status === "Aktif" ? "Nonaktif" : "Aktif";
    if (!window.confirm(next === "Nonaktif" ? "Nonaktifkan unit? Riwayat tetap tersimpan dan transaksi baru akan ditolak." : "Aktifkan kembali unit ini?")) return;
    const result = await directory.update(idUnit, { status: next });
    setMessage(result.ok ? `Unit berhasil dibuat ${next.toLowerCase()}.` : (result.message ?? "Status gagal diubah."));
    if (result.ok) setRefresh((value) => value + 1);
  };
  const reverse = async (transaction: TransaksiUnitUsaha) => {
    const reason = window.prompt("Alasan pembalikan transaksi:");
    if (!reason?.trim() || !window.confirm("Konfirmasi pembalikan. Transaksi asli tetap tersimpan.")) return;
    const result = await ledger.reverse(transaction, reason.trim());
    setMessage(result.ok ? "Transaksi berhasil dibalik." : (result.message ?? "Pembalikan gagal."));
    if (result.ok) setRefresh((value) => value + 1);
  };

  if (session.loading) return <FullPageSpinner />;
  return (
    <PengurusShell session={session} activeId="unit-usaha" title={detail?.nama_unit ?? "Detail Unit Usaha"} subtitle={session.koperasiAktif?.koperasi.nama_koperasi}>
      <UnitUsahaTabs />
      <Link href="/dashboard/pengurus/unit-usaha" className="text-xs font-semibold text-emerald-800 hover:underline">← Kembali ke direktori</Link>
      {error ? <div role="alert" className="border border-red-200 bg-red-50 p-5 text-sm text-red-800"><h2 className="font-semibold">Unit tidak dapat dibuka</h2><p className="mt-1">{error}</p></div> : !detail ? <div className="p-10 text-center"><InlineSpinner label="Memuat detail unit..." /></div> : <>
        <section className="grid gap-px border border-slate-200 bg-slate-200 sm:grid-cols-3">
          {[['Saldo saat ini', rupiah.format(detail.saldo_saat_ini)], ['Pemasukan periode', rupiah.format(summary?.total_pemasukan ?? 0)], ['Pengeluaran periode', rupiah.format(summary?.total_pengeluaran ?? 0)]].map(([label, value]) => <div key={label} className="bg-white p-4"><p className="text-[11px] uppercase tracking-wider text-slate-500">{label}</p><p className="mt-2 font-mono text-lg font-semibold text-slate-950">{value}</p></div>)}
        </section>
        {message && <p role="status" className="border-l-4 border-emerald-700 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{message}</p>}
        {detail.modul_aktif.includes("KATALOG_BARANG") && <nav aria-label="Operasional swalayan" className="grid gap-3 sm:grid-cols-3"><Link href={`/dashboard/pengurus/unit-usaha/${idUnit}/barang`} className="border border-slate-200 bg-white p-4 font-semibold hover:border-emerald-500">Master barang<p className="mt-1 text-xs font-normal text-slate-500">Identitas dan harga jual</p></Link>{detail.modul_aktif.includes("PEMBELIAN") && <Link href={`/dashboard/pengurus/unit-usaha/${idUnit}/pembelian`} className="border border-slate-200 bg-white p-4 font-semibold hover:border-emerald-500">Pembelian stok<p className="mt-1 text-xs font-normal text-slate-500">Catat dan audit faktur</p></Link>}{detail.modul_aktif.includes("PENJUALAN") && <Link href={`/dashboard/pengurus/unit-usaha/${idUnit}/penjualan`} className="border border-slate-200 bg-white p-4 font-semibold hover:border-emerald-500">Penjualan<p className="mt-1 text-xs font-normal text-slate-500">Pendapatan, HPP, dan laba</p></Link>}{detail.modul_aktif.includes("INVENTARIS") && <Link href={`/dashboard/pengurus/unit-usaha/${idUnit}/stok`} className="border border-slate-200 bg-white p-4 font-semibold hover:border-emerald-500">Saldo & mutasi stok<p className="mt-1 text-xs font-normal text-slate-500">Ledger read-only</p></Link>}</nav>}
        {idKoperasi !== null && detail.modul_aktif.includes("BUKU_KAS") && <BukuKasWorkspace idKoperasi={idKoperasi} idUnit={idUnit} lockUnit />}
        <section className="grid gap-5 lg:grid-cols-[1fr_1fr]">
          <div className="border border-slate-200 bg-white p-5"><div className="flex items-start justify-between gap-3"><div><h2 className="font-semibold text-slate-950">Profil operasional</h2><p className="mt-1 text-sm text-slate-500">{detail.deskripsi || "Belum ada deskripsi."}</p></div><span className="border border-slate-200 px-2 py-1 text-xs font-semibold">{detail.status}</span></div><dl className="mt-5 grid gap-3 text-sm"><div><dt className="text-xs text-slate-500">Jenis</dt><dd className="font-medium">{detail.jenis_label}</dd></div><div><dt className="text-xs text-slate-500">Alamat</dt><dd className="font-medium">{detail.alamat || "—"}</dd></div></dl><button onClick={changeStatus} className="mt-5 border border-slate-300 px-3 py-2 text-xs font-semibold">{detail.status === "Aktif" ? "Nonaktifkan unit" : "Aktifkan unit"}</button></div>
          <PengelolaAssignmentCard unit={detail} options={directory.pengelola} templates={access.templates} acting={directory.acting || access.acting} onAssign={async (idPengelola, nextUnit, idTemplate) => { const result = await directory.assign(idPengelola, nextUnit, idTemplate); if (result.ok) setRefresh((value) => value + 1); return result; }} onChangeTemplate={async (idPengelola, idTemplate) => { const result = await access.assign(idPengelola, idTemplate); if (result.ok) setRefresh((value) => value + 1); return result; }} />
        </section>
        <section><div className="mb-3 flex items-center justify-between"><div><h2 className="font-semibold text-slate-950">Ledger transaksi</h2><p className="text-xs text-slate-500">Entri tercatat tidak dapat diedit atau dihapus.</p></div><button onClick={ledger.reload} className="text-xs font-semibold underline">Muat ulang</button></div>{ledger.loading ? <InlineSpinner label="Memuat detail unit..." /> : ledger.error ? <p role="alert" className="text-sm text-red-700">{ledger.error}</p> : ledger.transactions.length === 0 ? <div className="border border-dashed p-8 text-center text-sm text-slate-500">Belum ada transaksi.</div> : <div className="overflow-x-auto border border-slate-200 bg-white"><table className="min-w-[760px] w-full text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-4 py-3">Referensi</th><th className="px-4 py-3">Tanggal</th><th className="px-4 py-3">Kategori</th><th className="px-4 py-3 text-right">Nominal</th><th className="px-4 py-3">Status</th><th className="px-4 py-3"></th></tr></thead><tbody className="divide-y">{ledger.transactions.map((item) => <tr key={item.id_transaksi} className={item.status === "Dibalik" ? "text-slate-400 line-through" : ""}><td className="px-4 py-3 font-mono text-xs">{item.no_referensi}<p className="font-sans text-slate-500">oleh {item.dicatat_oleh.nama} ({item.dicatat_oleh.peran})</p></td><td className="px-4 py-3">{item.tanggal_transaksi}</td><td className="px-4 py-3">{item.kategori.nama}</td><td className={`px-4 py-3 text-right font-mono ${item.jenis === "Pemasukan" ? "text-emerald-700" : "text-red-700"}`}>{item.jenis === "Pemasukan" ? "+" : "−"}{rupiah.format(item.nominal)}</td><td className="px-4 py-3">{item.status}{item.pembalikan && <p className="max-w-48 text-xs no-underline">{item.pembalikan.alasan}</p>}</td><td className="px-4 py-3">{item.status === "Tercatat" && <button onClick={() => void reverse(item)} className="text-xs font-semibold text-red-700 underline">Balikkan</button>}</td></tr>)}</tbody></table></div>}</section>
      </>}
    </PengurusShell>
  );
}
