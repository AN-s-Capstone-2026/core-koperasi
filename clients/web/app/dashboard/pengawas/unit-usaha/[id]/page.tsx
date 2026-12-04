"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";

import { DashboardSpinner } from "../../../_components/DashboardShell";
import { useDashboardSession } from "../../../_hooks/useDashboardSession";
import PengawasShell from "../../_components/PengawasShell";
import BukuKasWorkspace from "@/app/dashboard/pengurus/buku-kas/_components/BukuKasWorkspace";
import PengawasUnitTabs from "../_components/PengawasUnitTabs";
import { useDetailUnit, useLedgerPengawas } from "../_hooks/useDataUnitPengawas";

const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export default function PengawasUnitUsahaDetailPage() {
  const params = useParams<{ id: string }>();
  const idUnit = Number(params.id);
  const session = useDashboardSession({ requiredRole: "Pengawas" });
  const idKoperasi = session.user?.id_koperasi ?? null;
  const [page, setPage] = useState(1);
  const unit = useDetailUnit(idKoperasi, Number.isInteger(idUnit) ? idUnit : null);
  const ledger = useLedgerPengawas(idKoperasi, Number.isInteger(idUnit) ? idUnit : null, { page, limit: 20 });

  if (session.loadingUser) return <DashboardSpinner />;

  const detail = unit.detail;
  const totalPages = ledger.meta
    ? Math.max(1, Math.ceil(ledger.meta.total / ledger.meta.limit))
    : 1;

  return (
    <PengawasShell
      session={session}
      activeId="unit-usaha"
      title={detail?.nama_unit ?? "Detail Unit Usaha"}
      subtitle="Pengawasan unit usaha · baca saja"
    >
      <PengawasUnitTabs idUnit={idUnit} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Link href="/dashboard/pengawas/unit-usaha" className="text-xs font-semibold text-emerald-800 hover:underline">
          ← Kembali ke daftar unit
        </Link>
        <span className="border border-amber-300 bg-amber-50 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-900">
          Baca saja · tanpa ubah data
        </span>
      </div>

      {unit.error ? (
        <div role="alert" className="border border-red-200 bg-red-50 p-5 text-sm text-red-800">
          <h2 className="font-semibold">Unit tidak dapat dibuka</h2>
          <p className="mt-1">{unit.error}</p>
        </div>
      ) : !detail ? (
        <div aria-busy="true" className="border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Memuat detail unit...
        </div>
      ) : (
        <>
          <section className="grid gap-px border border-slate-200 bg-slate-200 sm:grid-cols-3">
            {[
              ["Saldo saat ini", rupiah.format(detail.saldo_saat_ini)],
              ["Pemasukan periode", rupiah.format(unit.summary?.total_pemasukan ?? 0)],
              ["Pengeluaran periode", rupiah.format(unit.summary?.total_pengeluaran ?? 0)],
            ].map(([label, value]) => (
              <div key={label} className="bg-white p-4">
                <p className="text-[11px] uppercase tracking-wider text-slate-500">{label}</p>
                <p className="mt-2 font-mono text-lg font-semibold text-slate-950">{value}</p>
              </div>
            ))}
          </section>

          <section className="grid gap-5 lg:grid-cols-[1fr_1fr]">
            <div className="border border-slate-200 bg-white p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-slate-950">Profil operasional</h2>
                  <p className="mt-1 text-sm text-slate-500">{detail.deskripsi || "Belum ada deskripsi."}</p>
                </div>
                <span className="border border-slate-200 px-2 py-1 text-xs font-semibold">{detail.status}</span>
              </div>
              <dl className="mt-5 grid gap-3 text-sm">
                <div><dt className="text-xs text-slate-500">Jenis</dt><dd className="font-medium">{detail.jenis_label}</dd></div>
                <div><dt className="text-xs text-slate-500">Alamat</dt><dd className="font-medium">{detail.alamat || "—"}</dd></div>
                <div><dt className="text-xs text-slate-500">Modul aktif</dt><dd className="font-medium">{detail.modul_aktif.join(", ") || "—"}</dd></div>
                <div><dt className="text-xs text-slate-500">Terakhir diperbarui</dt><dd className="font-medium">{detail.updated_at}</dd></div>
              </dl>
            </div>

            <div className="border border-slate-200 bg-white p-5">
              <h2 className="font-semibold text-slate-950">Tim pengelola</h2>
              <p className="mt-1 text-sm text-slate-500">Penugasan Pengelola dibaca dari server dan tidak dapat diubah dari area Pengawas.</p>
              {detail.pengelola.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">Belum ada Pengelola yang ditugaskan.</p>
              ) : (
                <ul className="mt-4 divide-y divide-slate-100 border border-slate-200 text-sm">
                  {detail.pengelola.map((orang) => (
                    <li key={orang.id_pengelola} className="px-3 py-3">
                      <p className="font-medium">{orang.nama}</p>
                      <p className="text-xs text-slate-500">{orang.nip} · {orang.posisi_fungsional} · {orang.role_unit}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <nav aria-label="Rincian unit usaha" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { segmen: "barang", label: "Master barang", keterangan: "Identitas dan harga jual" },
              { segmen: "pembelian", label: "Pembelian stok", keterangan: "Faktur dan penerimaan" },
              { segmen: "penjualan", label: "Penjualan", keterangan: "Pendapatan, HPP, dan laba" },
              { segmen: "stok", label: "Saldo & mutasi stok", keterangan: "Ledger persediaan" },
            ].map((tautan) => (
              <Link
                key={tautan.segmen}
                href={`/dashboard/pengawas/unit-usaha/${idUnit}/${tautan.segmen}`}
                className="border border-slate-200 bg-white p-4 font-semibold text-slate-900 hover:border-emerald-500 hover:text-emerald-800"
              >
                {tautan.label}
                <p className="mt-1 text-xs font-normal text-slate-500">{tautan.keterangan}</p>
              </Link>
            ))}
          </nav>

          {idKoperasi !== null && detail.modul_aktif.includes("BUKU_KAS") && (
            <BukuKasWorkspace
              idKoperasi={idKoperasi}
              idUnit={idUnit}
              lockUnit
              canCreate={false}
              canExport={false}
            />
          )}

          <section>
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-slate-950">Ledger transaksi</h2>
                <p className="text-xs text-slate-500">Entri tercatat tidak dapat diedit, dihapus, atau dibalik oleh Pengawas.</p>
              </div>
              <button onClick={ledger.reload} className="text-xs font-semibold underline">Muat ulang</button>
            </div>
            {ledger.loading ? (
              <div aria-busy="true" className="border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">Memuat ledger...</div>
            ) : ledger.error ? (
              <p role="alert" className="text-sm text-red-700">{ledger.error}</p>
            ) : ledger.transactions.length === 0 ? (
              <div className="border border-dashed p-8 text-center text-sm text-slate-500">Belum ada transaksi.</div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 bg-white">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Referensi</th>
                      <th className="px-4 py-3">Tanggal</th>
                      <th className="px-4 py-3">Kategori</th>
                      <th className="px-4 py-3 text-right">Nominal</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {ledger.transactions.map((item) => (
                      <tr key={item.id_transaksi} className={item.status === "Dibalik" ? "text-slate-400 line-through" : ""}>
                        <td className="px-4 py-3 font-mono text-xs">
                          {item.no_referensi}
                          <p className="font-sans text-slate-500">oleh {item.dicatat_oleh.nama} ({item.dicatat_oleh.peran})</p>
                        </td>
                        <td className="px-4 py-3">{item.tanggal_transaksi}</td>
                        <td className="px-4 py-3">{item.kategori.nama}</td>
                        <td className={`px-4 py-3 text-right font-mono ${item.jenis === "Pemasukan" ? "text-emerald-700" : "text-red-700"}`}>
                          {item.jenis === "Pemasukan" ? "+" : "−"}{rupiah.format(item.nominal)}
                        </td>
                        <td className="px-4 py-3">
                          {item.status}
                          {item.pembalikan && <p className="max-w-48 text-xs no-underline">{item.pembalikan.alasan}</p>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {totalPages > 1 && (
              <nav aria-label="Pagination ledger" className="mt-3 flex items-center justify-between text-xs">
                <span>Halaman {page} dari {totalPages}</span>
                <div className="flex gap-2">
                  <button disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="border px-3 py-2 disabled:opacity-40">Sebelumnya</button>
                  <button disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)} className="border px-3 py-2 disabled:opacity-40">Berikutnya</button>
                </div>
              </nav>
            )}
          </section>
        </>
      )}
    </PengawasShell>
  );
}
