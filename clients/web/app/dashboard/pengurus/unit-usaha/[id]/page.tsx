"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

import PengurusShell from "../../_components/PengurusShell";
import {
  FullPageSpinner,
  InlineSpinner,
} from "../../_components/PengurusStates";
import { usePengurusSession } from "../../_hooks/usePengurusSession";
import { fetchRingkasanUnit, fetchUnitUsahaDetail } from "@/lib/unit-usaha";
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

const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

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
      if (!unitResult.success) {
        setDetail(null);
        setError(unitResult.error.message);
        return;
      }
      setDetail(unitResult.data);
      setSummary(summaryResult.success ? summaryResult.data : null);
      setError(null);
    });
    return () => {
      cancelled = true;
    };
  }, [idKoperasi, idUnit, refresh]);

  const changeStatus = async () => {
    if (!detail) return;
    const next = detail.status === "Aktif" ? "Nonaktif" : "Aktif";
    if (
      !window.confirm(
        next === "Nonaktif"
          ? "Nonaktifkan unit? Riwayat tetap tersimpan dan transaksi baru akan ditolak."
          : "Aktifkan kembali unit ini?",
      )
    )
      return;
    const result = await directory.update(idUnit, { status: next });
    setMessage(
      result.ok
        ? `Unit berhasil dibuat ${next.toLowerCase()}.`
        : (result.message ?? "Status gagal diubah."),
    );
    if (result.ok) setRefresh((value) => value + 1);
  };

  const reverse = async (transaction: TransaksiUnitUsaha) => {
    const reason = window.prompt("Alasan pembalikan transaksi:");
    if (
      !reason?.trim() ||
      !window.confirm(
        "Konfirmasi pembalikan. Transaksi asli tetap tersimpan.",
      )
    )
      return;
    const result = await ledger.reverse(transaction, reason.trim());
    setMessage(
      result.ok
        ? "Transaksi berhasil dibalik."
        : (result.message ?? "Pembalikan gagal."),
    );
    if (result.ok) setRefresh((value) => value + 1);
  };

  if (session.loading) return <FullPageSpinner />;

  return (
    <PengurusShell
      session={session}
      activeId="unit-usaha"
      title={detail?.nama_unit ?? "Detail Unit Usaha"}
      subtitle={session.koperasiAktif?.koperasi.nama_koperasi}
    >
      <UnitUsahaTabs />
      <Link
        href="/dashboard/pengurus/unit-usaha"
        className="inline-flex items-center rounded-[10px] border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-50"
      >
        ← Kembali ke direktori
      </Link>

      {error ? (
        <div
          role="alert"
          className="rounded-[16px] border border-rose-200/80 bg-rose-50 px-5 py-4 text-sm text-rose-800 shadow-[0_10px_24px_-20px_rgba(15,23,42,0.12)]"
        >
          <h2 className="font-bold">Unit tidak dapat dibuka</h2>
          <p className="mt-1">{error}</p>
        </div>
      ) : !detail ? (
        <div className="p-10 text-center">
          <InlineSpinner label="Memuat detail unit..." />
        </div>
      ) : (
        <div className="space-y-5">
          <section className="grid gap-4 sm:grid-cols-3">
            {[
              ["Saldo saat ini", rupiah.format(detail.saldo_saat_ini)],
              [
                "Pemasukan periode",
                rupiah.format(summary?.total_pemasukan ?? 0),
              ],
              [
                "Pengeluaran periode",
                rupiah.format(summary?.total_pengeluaran ?? 0),
              ],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-[18px] border border-slate-200/80 bg-white p-5 shadow-[0_12px_28px_-22px_rgba(15,23,42,0.16)]"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {label}
                </p>
                <p className="mt-2 font-mono text-xl font-bold tracking-tight text-slate-900">
                  {value}
                </p>
              </div>
            ))}
          </section>

          {message && (
            <p
              role="status"
              className="rounded-[14px] border border-emerald-200/80 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
            >
              {message}
            </p>
          )}

          {detail.modul_aktif.includes("KATALOG_BARANG") && (
            <nav
              aria-label="Operasional swalayan"
              className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
            >
              <Link
                href={`/dashboard/pengurus/unit-usaha/${idUnit}/barang`}
                className="rounded-[18px] border border-slate-200/80 bg-[#F4F7FF]/70 p-4 font-bold text-slate-900 transition-all hover:border-blue-300 hover:bg-white hover:shadow-sm"
              >
                Master barang
                <p className="mt-1 text-xs font-normal text-slate-500">
                  Identitas dan harga jual
                </p>
              </Link>
              {detail.modul_aktif.includes("PEMBELIAN") && (
                <Link
                  href={`/dashboard/pengurus/unit-usaha/${idUnit}/pembelian`}
                  className="rounded-[18px] border border-slate-200/80 bg-[#F4F7FF]/70 p-4 font-bold text-slate-900 transition-all hover:border-blue-300 hover:bg-white hover:shadow-sm"
                >
                  Pembelian stok
                  <p className="mt-1 text-xs font-normal text-slate-500">
                    Catat dan audit faktur
                  </p>
                </Link>
              )}
              {detail.modul_aktif.includes("PENJUALAN") && (
                <Link
                  href={`/dashboard/pengurus/unit-usaha/${idUnit}/penjualan`}
                  className="rounded-[18px] border border-slate-200/80 bg-[#F4F7FF]/70 p-4 font-bold text-slate-900 transition-all hover:border-blue-300 hover:bg-white hover:shadow-sm"
                >
                  Penjualan
                  <p className="mt-1 text-xs font-normal text-slate-500">
                    Pendapatan, HPP, dan laba
                  </p>
                </Link>
              )}
              {detail.modul_aktif.includes("INVENTARIS") && (
                <Link
                  href={`/dashboard/pengurus/unit-usaha/${idUnit}/stok`}
                  className="rounded-[18px] border border-slate-200/80 bg-[#F4F7FF]/70 p-4 font-bold text-slate-900 transition-all hover:border-blue-300 hover:bg-white hover:shadow-sm"
                >
                  Saldo & mutasi stok
                  <p className="mt-1 text-xs font-normal text-slate-500">
                    Ledger read-only
                  </p>
                </Link>
              )}
            </nav>
          )}

          {idKoperasi !== null && detail.modul_aktif.includes("BUKU_KAS") && (
            <BukuKasWorkspace idKoperasi={idKoperasi} idUnit={idUnit} lockUnit />
          )}

          <section className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-[20px] border border-slate-200/80 bg-white p-6 shadow-[0_12px_28px_-22px_rgba(15,23,42,0.16)]">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-bold text-slate-900">
                    Profil operasional
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    {detail.deskripsi || "Belum ada deskripsi."}
                  </p>
                </div>
                <span
                  className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                    detail.status === "Aktif"
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {detail.status}
                </span>
              </div>
              <dl className="mt-5 grid gap-3 text-sm">
                <div className="rounded-[12px] bg-[#F4F7FF]/60 p-3.5">
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Jenis
                  </dt>
                  <dd className="mt-1 font-semibold text-slate-900">
                    {detail.jenis_label}
                  </dd>
                </div>
                <div className="rounded-[12px] bg-[#F4F7FF]/60 p-3.5">
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Alamat
                  </dt>
                  <dd className="mt-1 font-semibold text-slate-900">
                    {detail.alamat || "—"}
                  </dd>
                </div>
              </dl>
              <button
                onClick={changeStatus}
                className="mt-5 rounded-[10px] border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                {detail.status === "Aktif"
                  ? "Nonaktifkan unit"
                  : "Aktifkan unit"}
              </button>
            </div>

            <PengelolaAssignmentCard
              unit={detail}
              options={directory.pengelola}
              templates={access.templates}
              acting={directory.acting || access.acting}
              onAssign={async (idPengelola, nextUnit, idTemplate) => {
                const result = await directory.assign(
                  idPengelola,
                  nextUnit,
                  idTemplate,
                );
                if (result.ok) setRefresh((value) => value + 1);
                return result;
              }}
              onChangeTemplate={async (idPengelola, idTemplate) => {
                const result = await access.assign(idPengelola, idTemplate);
                if (result.ok) setRefresh((value) => value + 1);
                return result;
              }}
            />
          </section>

          <section className="rounded-[20px] border border-slate-200/80 bg-white p-6 shadow-[0_12px_28px_-22px_rgba(15,23,42,0.16)]">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-bold text-slate-900">Ledger transaksi</h2>
                <p className="text-xs text-slate-500">
                  Entri tercatat tidak dapat diedit atau dihapus.
                </p>
              </div>
              <button
                onClick={ledger.reload}
                className="rounded-[10px] border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                Muat ulang
              </button>
            </div>

            {ledger.loading ? (
              <InlineSpinner label="Memuat detail unit..." />
            ) : ledger.error ? (
              <p
                role="alert"
                className="rounded-[12px] border border-rose-200/80 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
              >
                {ledger.error}
              </p>
            ) : ledger.transactions.length === 0 ? (
              <div className="rounded-[16px] border border-dashed border-slate-200 bg-[#F4F7FF]/50 p-8 text-center text-sm text-slate-500">
                Belum ada transaksi.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-[16px] border border-slate-200/80">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="bg-[#F4F7FF]/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Referensi</th>
                      <th className="px-4 py-3">Tanggal</th>
                      <th className="px-4 py-3">Kategori</th>
                      <th className="px-4 py-3 text-right">Nominal</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ledger.transactions.map((item) => (
                      <tr
                        key={item.id_transaksi}
                        className={
                          item.status === "Dibalik"
                            ? "text-slate-400 line-through"
                            : "transition-colors hover:bg-slate-50/70"
                        }
                      >
                        <td className="px-4 py-3 font-mono text-xs text-slate-900">
                          {item.no_referensi}
                          <p className="font-sans text-slate-500">
                            oleh {item.dicatat_oleh.nama} (
                            {item.dicatat_oleh.peran})
                          </p>
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {item.tanggal_transaksi}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {item.kategori.nama}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-mono font-semibold ${
                            item.jenis === "Pemasukan"
                              ? "text-emerald-700"
                              : "text-rose-700"
                          }`}
                        >
                          {item.jenis === "Pemasukan" ? "+" : "−"}
                          {rupiah.format(item.nominal)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              item.status === "Tercatat"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {item.status}
                          </span>
                          {item.pembalikan && (
                            <p className="mt-1 max-w-48 text-xs text-slate-500 no-underline">
                              {item.pembalikan.alasan}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {item.status === "Tercatat" && (
                            <button
                              onClick={() => void reverse(item)}
                              className="rounded-[8px] border border-rose-200 bg-rose-50/70 px-2.5 py-1 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100"
                            >
                              Balikkan
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </PengurusShell>
  );
}
