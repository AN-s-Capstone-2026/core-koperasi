"use client";

import { useCallback } from "react";

import { formatRupiah } from "@/lib/tagihan-simpanan";

import { AlertBox } from "../../_components/PengurusStates";
import { usePengurusSession } from "../../_hooks/usePengurusSession";
import KonfigurasiSimpananForm from "../_components/KonfigurasiSimpananForm";
import OverrideNominalPanel from "../_components/OverrideNominalPanel";
import RiwayatKonfigurasiTable from "../_components/RiwayatKonfigurasiTable";
import SimpananPageShell from "../_components/SimpananPageShell";
import { useKonfigurasi } from "../_hooks/useKonfigurasi";
import { useTagihan } from "../_hooks/useTagihan";

/**
 * Bagian Konfigurasi Nominal (T16–T17).
 *
 * Sumber bulan berjalan adalah S6 (`ringkasan.periode_berjalan`), bukan jam
 * perangkat: `berlaku_mulai` default dan generator tagihan harus memakai bulan
 * yang sama dengan server. S6 juga dipakai ulang sebagai umpan balik setelah
 * simpan, sehingga angka tunggakan di halaman ini langsung berubah tanpa reload.
 */
export default function PengaturanSimpananPage() {
  const session = usePengurusSession();
  const idKoperasi = session.koperasiAktif?.id_koperasi ?? null;

  const {
    ringkasan,
    loading: memuatTagihan,
    error: galatTagihan,
    reload: muatUlangTagihan,
  } = useTagihan(idKoperasi, { filter: { limit: 1 } });

  const {
    konfigurasi,
    nominalPeriode,
    metaNominalPeriode,
    loading: memuatKonfigurasi,
    error: galatKonfigurasi,
    reload: muatUlangKonfigurasi,
    menyimpan,
    pratinjau,
    menyimpanNominal,
    simpan,
    simpanNominal,
  } = useKonfigurasi(idKoperasi);

  const setelahSimpan = useCallback(() => {
    muatUlangTagihan();
  }, [muatUlangTagihan]);

  const memuatAwal =
    (memuatKonfigurasi || memuatTagihan) &&
    konfigurasi === null &&
    ringkasan === null;

  const galatPemuatan = galatKonfigurasi ?? galatTagihan;
  const bulanBerjalan = ringkasan?.periode_berjalan ?? null;

  return (
    <SimpananPageShell
      session={session}
      title="Konfigurasi Nominal"
      deskripsi="Nominal pokok dan wajib yang berlaku"
    >
      <div className="space-y-4">
        {memuatAwal && (
          <section
            role="status"
            aria-live="polite"
            className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs"
          >
            <div className="space-y-3">
              <div className="h-3 w-44 animate-pulse rounded bg-slate-100" />
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
                <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
              </div>
              <div className="h-24 animate-pulse rounded-lg bg-slate-100" />
            </div>
            <span className="sr-only">Memuat konfigurasi simpanan…</span>
          </section>
        )}

        {galatPemuatan && (
          <AlertBox tone="error">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{galatPemuatan}</span>
              <button
                type="button"
                onClick={() => {
                  muatUlangKonfigurasi();
                  muatUlangTagihan();
                }}
                className="rounded-md border border-red-300 bg-white px-2.5 py-1 text-[11px] font-medium text-red-800 transition hover:bg-red-100"
              >
                Coba lagi
              </button>
            </div>
          </AlertBox>
        )}

        {!galatPemuatan && !memuatAwal && bulanBerjalan !== null && (
          <>
            {ringkasan !== null && (
              <dl className="grid gap-2 sm:grid-cols-3">
                {[
                  {
                    label: "Total tunggakan",
                    nilai: formatRupiah(ringkasan.total_tunggakan),
                  },
                  {
                    label: "Anggota menunggak",
                    nilai: String(ringkasan.jumlah_anggota_menunggak),
                  },
                  {
                    label: "Tagihan jatuh tempo",
                    nilai: String(ringkasan.jumlah_tagihan_jatuh_tempo),
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs"
                  >
                    <dt className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                      {item.label}
                    </dt>
                    <dd className="mt-0.5 text-base font-semibold tabular-nums text-slate-900">
                      {item.nilai}
                    </dd>
                  </div>
                ))}
              </dl>
            )}

            <KonfigurasiSimpananForm
              konfigurasi={konfigurasi}
              bulanBerjalan={bulanBerjalan}
              menyimpan={menyimpan}
              pratinjau={pratinjau}
              simpan={simpan}
              onSukses={setelahSimpan}
            />

            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="border-b border-slate-100 px-6 py-4">
                <h2 className="text-sm font-semibold text-slate-900">
                  Riwayat perubahan nominal
                </h2>
                <p className="mt-0.5 max-w-3xl text-xs leading-relaxed text-slate-500">
                  Setiap baris berlaku sejak tanggal mulainya sampai bulan
                  sebelum baris berikutnya. Menyimpan periode yang sama
                  memperbarui baris itu, bukan menambah baris baru.
                </p>
              </div>
              <RiwayatKonfigurasiTable riwayat={konfigurasi?.riwayat ?? []} />
            </section>

            <OverrideNominalPanel
              konfigurasi={konfigurasi}
              nominalPeriode={nominalPeriode}
              meta={metaNominalPeriode}
              bulanBerjalan={bulanBerjalan}
              menyimpan={menyimpanNominal}
              simpanNominal={simpanNominal}
            />
          </>
        )}

        {!galatPemuatan && !memuatAwal && bulanBerjalan === null && (
          <AlertBox tone="info">
            Ringkasan tagihan belum tersedia. Muat ulang halaman untuk memuat
            periode berjalan dari server.
          </AlertBox>
        )}
      </div>
    </SimpananPageShell>
  );
}
