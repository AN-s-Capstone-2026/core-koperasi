"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { InlineSpinner } from "@/app/dashboard/pengurus/_components/PengurusStates";
import { useBukuKasOptions } from "@/app/dashboard/pengurus/buku-kas/_hooks/useBukuKasOptions";
import { useTransaksiUnit } from "@/app/dashboard/pengurus/unit-usaha/_hooks/useTransaksiUnit";
import { fetchRingkasanBukuKas } from "@/lib/retail";
import type { CatatTransaksiUnitInput } from "@/types/unit-usaha";
import PengelolaRoute from "../_components/PengelolaRoute";
import { usePengelolaSession } from "../_hooks/usePengelolaSession";

const rupiah = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());

export default function TransaksiPengelolaPage() {
  const session = usePengelolaSession();
  const context = session.context;
  const unit = context?.unit_usaha;
  const canView = session.can("unit_usaha.transaksi.view");
  const ledger = useTransaksiUnit(
    canView ? (context?.id_koperasi ?? null) : null,
    unit?.id_unit_usaha ?? null,
    { page: 1, limit: 100 },
  );
  const options = useBukuKasOptions(
    canView ? (context?.id_koperasi ?? null) : null,
    unit?.id_unit_usaha,
  );
  const canCreate = session.can("unit_usaha.transaksi.create");
  const canReverse = session.can("unit_usaha.transaksi.reverse");

  const [show, setShow] = useState(false);
  const [jenis, setJenis] = useState<CatatTransaksiUnitInput["jenis"]>("Pemasukan");
  const [nominalText, setNominalText] = useState("");
  const [saldo, setSaldo] = useState<number | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const kategoriSesuai = useMemo(
    () => options.categories.filter((x) => x.jenis === jenis),
    [options.categories, jenis],
  );

  useEffect(() => {
    if (!show || !context?.id_koperasi || !unit?.id_unit_usaha) return;
    const token = localStorage.getItem("access_token");
    if (!token) return;
    let cancelled = false;
    void fetchRingkasanBukuKas(token, context.id_koperasi, unit.id_unit_usaha).then((res) => {
      if (!cancelled) setSaldo(res.success ? res.data.saldo_sekarang : null);
    });
    return () => {
      cancelled = true;
    };
  }, [show, context?.id_koperasi, unit?.id_unit_usaha]);

  const nominalPreview = Number(nominalText);
  const saldoKurang =
    jenis === "Pengeluaran" &&
    saldo !== null &&
    Number.isFinite(nominalPreview) &&
    nominalPreview > saldo;

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const nominal = Number(form.get("nominal"));
    if (jenis === "Pengeluaran" && saldo !== null && nominal > saldo) {
      setFormError(`Saldo / modal unit tidak cukup (${rupiah.format(saldo)}).`);
      return;
    }
    const payload: CatatTransaksiUnitInput = {
      jenis,
      id_kategori: Number(form.get("kategori")),
      nominal,
      tanggal_transaksi: String(form.get("tanggal")),
      metode: String(form.get("metode")) as CatatTransaksiUnitInput["metode"],
      deskripsi: String(form.get("deskripsi")),
    };
    setFormError(null);
    const result = await ledger.create(payload);
    if (result.ok) {
      setShow(false);
      setNominalText("");
      setMessage("Transaksi berhasil dicatat.");
    } else {
      setFormError(result.message ?? "Transaksi gagal dicatat.");
    }
  };

  const reverse = async (item: (typeof ledger.transactions)[number]) => {
    const reason = window.prompt("Alasan pembalikan transaksi:");
    if (!reason?.trim()) return;
    const result = await ledger.reverse(item, reason.trim());
    setMessage(result.ok ? "Transaksi berhasil dibalik." : result.message ?? "Pembalikan gagal.");
  };

  return (
    <PengelolaRoute session={session} activeId="transaksi" title="Transaksi Unit" permission="unit_usaha.transaksi.view" module="BUKU_KAS">
      <div className="flex flex-wrap justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">Ledger transaksi unit</h2>
          <p className="mt-1 text-sm text-slate-600">Entri immutable; koreksi dilakukan melalui pembalikan.</p>
        </div>
        {canCreate && (
          <button
            onClick={() => {
              setFormError(null);
              setNominalText("");
              setShow(true);
            }}
            className="bg-slate-950 px-4 py-2.5 text-xs font-semibold text-white"
          >
            Catat transaksi
          </button>
        )}
      </div>
      {message && <p role="status" className="border-l-4 border-emerald-700 bg-emerald-50 p-3 text-sm">{message}</p>}
      {ledger.loading ? (
        <InlineSpinner label="Memuat transaksi..." />
      ) : ledger.error ? (
        <p role="alert" className="text-red-700">{ledger.error}</p>
      ) : (
        <div className="overflow-x-auto border bg-white">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead className="bg-slate-50 text-xs">
              <tr>
                <th className="px-4 py-3">Referensi</th>
                <th className="px-4 py-3">Kategori</th>
                <th className="px-4 py-3 text-right">Nominal</th>
                <th className="px-4 py-3">Status</th>
                {canReverse && <th><span className="sr-only">Aksi</span></th>}
              </tr>
            </thead>
            <tbody className="divide-y">
              {ledger.transactions.map((item) => (
                <tr key={item.id_transaksi}>
                  <td className="px-4 py-3 font-mono text-xs">{item.no_referensi}</td>
                  <td className="px-4 py-3">{item.kategori.nama}</td>
                  <td className="px-4 py-3 text-right font-mono">{rupiah.format(item.nominal)}</td>
                  <td className="px-4 py-3">{item.status}</td>
                  {canReverse && (
                    <td className="px-4 py-3">
                      {item.status === "Tercatat" && (
                        <button onClick={() => void reverse(item)} className="text-xs font-semibold text-red-700 underline">
                          Balikkan
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {show && (
        <dialog open className="fixed inset-0 z-50 m-auto w-[min(34rem,calc(100%-2rem))] border bg-white p-6 backdrop:bg-slate-950/50">
          <form onSubmit={submit} className="grid gap-4">
            <h2 className="text-lg font-semibold">Catat transaksi unit</h2>
            <p className="border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
              Saldo / Modal Unit Saat Ini:{" "}
              <strong className="font-mono">{saldo !== null ? rupiah.format(saldo) : "—"}</strong>
            </p>
            <label className="text-xs">
              Jenis
              <select value={jenis} onChange={(e) => setJenis(e.target.value as CatatTransaksiUnitInput["jenis"])} className="mt-1 w-full border px-3 py-2">
                <option>Pemasukan</option>
                <option>Pengeluaran</option>
              </select>
            </label>
            <label className="text-xs">
              Kategori
              <select required key={jenis} name="kategori" className="mt-1 w-full border px-3 py-2">
                <option value="">Pilih kategori</option>
                {kategoriSesuai.map((x) => (
                  <option key={x.id_kategori} value={x.id_kategori}>{x.nama}</option>
                ))}
              </select>
            </label>
            <label className="text-xs">
              Tanggal
              <input required name="tanggal" type="date" defaultValue={today()} className="mt-1 w-full border px-3 py-2" />
            </label>
            <label className="text-xs">
              Nominal
              <input required name="nominal" type="number" min="1" step="1" value={nominalText} onChange={(e) => setNominalText(e.target.value)} className="mt-1 w-full border px-3 py-2" />
            </label>
            <label className="text-xs">
              Metode
              <select name="metode" className="mt-1 w-full border px-3 py-2">
                <option>Tunai</option>
                <option>Transfer</option>
              </select>
            </label>
            <label className="text-xs">
              Deskripsi
              <textarea required name="deskripsi" className="mt-1 w-full border px-3 py-2" />
            </label>
            {saldoKurang && (
              <p role="alert" className="text-xs text-red-700">
                Pengeluaran melebihi saldo / modal unit saat ini ({rupiah.format(saldo!)}).
              </p>
            )}
            {formError && <p role="alert" className="text-xs text-red-700">{formError}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShow(false)} className="border px-4 py-2 text-xs">Batal</button>
              <button disabled={ledger.acting || saldoKurang} className="bg-slate-950 px-4 py-2 text-xs text-white disabled:opacity-40">Simpan</button>
            </div>
          </form>
        </dialog>
      )}
    </PengelolaRoute>
  );
}
