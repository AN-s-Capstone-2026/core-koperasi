"use client";

import { useState } from "react";
import { Badge, Card } from "@/components/ui";
import { useRingkasanDana } from "../../unit-usaha/_hooks/useRingkasanDana";
import { rekonsiliasiDanaCocok } from "@/lib/unit-usaha-helpers";

const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});
const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(
    new Date(),
  );

export default function DanaSummary({ idKoperasi }: { idKoperasi: number }) {
  const [asOf, setAsOf] = useState(today());
  const summary = useRingkasanDana(idKoperasi, asOf);
  const data = summary.data;

  return (
    <div className="space-y-6">
      {/* Header Filter Tanggal */}
      <Card className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-700">
            Posisi dana terkonsolidasi
          </p>
          <h2 className="mt-1.5 text-[20px] font-extrabold tracking-[-0.02em] text-[#0B1120]">
            Satu angka, dengan jejak perhitungan terbuka.
          </h2>
          <p className="mt-1 text-[13px] text-slate-500">
            Simpanan anggota + dana operasional unit − eliminasi internal.
          </p>
        </div>
        <label className="text-xs font-semibold text-[#0B1120]">
          Posisi per tanggal
          <input
            type="date"
            value={asOf}
            onChange={(event) => setAsOf(event.target.value)}
            className="mt-1.5 block h-10 rounded-[10px] border border-slate-200 bg-white px-3.5 text-sm font-medium text-[#0B1120] outline-none transition focus:border-[#0B1120] focus:ring-2 focus:ring-blue-500/15"
          />
        </label>
      </Card>

      {summary.loading ? (
        <Card className="p-10 text-center text-sm text-slate-500">
          <div aria-busy="true">Memuat ringkasan dana…</div>
        </Card>
      ) : summary.error ? (
        <div
          role="alert"
          className="rounded-[18px] border border-rose-200/80 bg-rose-50/90 p-5 text-sm text-rose-800 shadow-xs"
        >
          <p className="font-semibold">Ringkasan dana gagal dimuat.</p>
          <p className="mt-1 text-xs">{summary.error}</p>
          <button
            type="button"
            onClick={summary.reload}
            className="mt-3 rounded-[9px] border border-rose-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 transition cursor-pointer"
          >
            Coba lagi
          </button>
        </div>
      ) : (
        data && (
          <>
            {/* Hero Total Dana Koperasi */}
            <section className="relative overflow-hidden rounded-[22px] bg-gradient-to-br from-[#0B1120] via-[#101C36] to-[#0B1120] p-6 text-white shadow-[0_20px_50px_-20px_rgba(11,17,32,0.55)] sm:p-8">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-12 -top-12 h-52 w-52 rounded-full bg-sky-400/15 blur-3xl"
              />
              <div className="relative z-10">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-300">
                  Total Dana Koperasi
                </p>
                <p className="mt-3 font-mono text-3xl font-bold tracking-tight sm:text-4xl">
                  {rupiah.format(data.total_dana_koperasi)}
                </p>
                <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/10 pt-4 text-xs text-slate-300">
                  <span>
                    Per {new Date(data.as_of).toLocaleString("id-ID")}
                  </span>
                  <span>Versi {data.versi_perhitungan}</span>
                  <Badge
                    variant={rekonsiliasiDanaCocok(data) ? "success" : "warning"}
                    dot
                  >
                    {rekonsiliasiDanaCocok(data)
                      ? "Rekonsiliasi cocok"
                      : "Perlu rekonsiliasi"}
                  </Badge>
                </div>
              </div>
            </section>

            {/* 3 Kartu Komponen Dana */}
            <section className="grid gap-4 sm:grid-cols-3">
              <Card className="p-5">
                <p className="text-xs font-medium text-slate-500">
                  Simpanan anggota
                </p>
                <p className="mt-2 font-mono text-xl font-bold text-[#0B1120]">
                  {rupiah.format(data.total_simpanan_anggota.total)}
                </p>
                <dl className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
                  <div className="flex justify-between">
                    <dt>Pokok</dt>
                    <dd className="font-mono font-medium text-[#0B1120]">
                      {rupiah.format(data.total_simpanan_anggota.pokok)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Wajib</dt>
                    <dd className="font-mono font-medium text-[#0B1120]">
                      {rupiah.format(data.total_simpanan_anggota.wajib)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Sukarela</dt>
                    <dd className="font-mono font-medium text-[#0B1120]">
                      {rupiah.format(data.total_simpanan_anggota.sukarela)}
                    </dd>
                  </div>
                </dl>
              </Card>

              <Card className="p-5 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    Dana operasional unit
                  </p>
                  <p className="mt-2 font-mono text-xl font-bold text-[#0B1120]">
                    {rupiah.format(data.dana_operasional_unit_usaha.total)}
                  </p>
                </div>
                <p className="mt-4 rounded-[12px] bg-[#F4F7FF] px-3 py-2 text-xs text-slate-600">
                  Akumulasi saldo seluruh unit usaha aktif.
                </p>
              </Card>

              <section className="rounded-[20px] border border-amber-200/80 bg-amber-50/80 p-5 shadow-[0_12px_32px_-16px_rgba(217,119,6,0.12)] flex flex-col justify-between">
                <div>
                  <p className="text-xs font-semibold text-amber-800">
                    Eliminasi internal
                  </p>
                  <p className="mt-2 font-mono text-xl font-bold text-amber-950">
                    − {rupiah.format(data.eliminasi_internal)}
                  </p>
                </div>
                <p className="mt-4 rounded-[12px] bg-white/70 px-3 py-2 text-xs text-amber-900">
                  Mencegah perhitungan ganda perpindahan internal.
                </p>
              </section>
            </section>

            {/* Tabel Dana per Unit */}
            <Card padded={false} className="overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100">
                <h3 className="text-[15px] font-bold text-[#0B1120]">
                  Dana per unit usaha
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-[480px] w-full text-sm">
                  <thead className="bg-[#F8FAFC] text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-6 py-3.5">Unit usaha</th>
                      <th className="px-6 py-3.5 text-right">Saldo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.dana_operasional_unit_usaha.per_unit.map((unit) => (
                      <tr
                        key={unit.id_unit_usaha}
                        className="hover:bg-[#F8FAFF] transition-colors"
                      >
                        <td className="px-6 py-3.5 font-semibold text-[#0B1120]">
                          {unit.nama_unit}
                        </td>
                        <td className="px-6 py-3.5 text-right font-mono font-semibold text-[#0B1120]">
                          {rupiah.format(unit.saldo)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </>
        )
      )}
    </div>
  );
}
