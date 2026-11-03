"use client";

import { Suspense, useCallback, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

import type { JenisSimpanan, TransaksiSimpanan } from "@/types/simpanan";

import { usePengurusSession } from "../../_hooks/usePengurusSession";
import { AlertBox } from "../../_components/PengurusStates";
import CatatTransaksiPanel from "../_components/CatatTransaksiPanel";
import DetailTransaksiDialog from "../_components/DetailTransaksiDialog";
import SimpananPageShell from "../_components/SimpananPageShell";
import TransaksiTable, {
  FILTER_TRANSAKSI_KOSONG,
  type FilterTransaksiUI,
} from "../_components/TransaksiTable";
import { useKonfigurasi } from "../_hooks/useKonfigurasi";
import { useTagihan } from "../_hooks/useTagihan";
import { useTransaksi } from "../_hooks/useTransaksi";

/**
 * Bagian Catat Transaksi.
 *
 * Halaman ini memuat tiga sumber yang saling melengkapi:
 * - **S6** (lewat `useTagihan` dengan limit 1) hanya untuk `periode_berjalan`;
 *   bulan berjalan harus berasal dari server agar sama dengan tagihan yang
 *   dibuat generator, bukan dari jam perangkat pengurus.
 * - **S1/S3** (`useKonfigurasi`) untuk nominal yang berlaku per periode dan
 *   override, sehingga pemilih bulan tahu mana yang sudah punya nominal.
 * - **S8** dimuat panel per anggota, dan **S10/S11** untuk riwayat + bukti.
 *
 * Deep link dari matriks (`id_anggota`, `periode`, `jenis`) diterapkan dengan
 * me-remount panel lewat `key`, sehingga berpindah sel matriks saat halaman
 * sudah terbuka tetap memilih anggota/bulan yang baru.
 */

const LIMIT = 20;
const POLA_PERIODE = /^\d{4}-(0[1-9]|1[0-2])$/;

interface Kueri {
  filter: FilterTransaksiUI;
  page: number;
}

const KUERI_AWAL: Kueri = { filter: FILTER_TRANSAKSI_KOSONG, page: 1 };

interface Awal {
  idAnggota: number | null;
  periode: string | null;
  jenis: JenisSimpanan | null;
}

function TransaksiSimpananContent() {
  const session = usePengurusSession();
  const idKoperasi = session.koperasiAktif?.id_koperasi ?? null;

  const params = useSearchParams();
  const awal = useMemo<Awal>(() => {
    const id = Number(params.get("id_anggota"));
    const periode = params.get("periode");
    const jenis = params.get("jenis");

    return {
      idAnggota: Number.isInteger(id) && id > 0 ? id : null,
      periode: periode !== null && POLA_PERIODE.test(periode) ? periode : null,
      jenis:
        jenis === "Pokok" || jenis === "Wajib" || jenis === "Sukarela"
          ? jenis
          : null,
    };
  }, [params]);

  const {
    ringkasan,
    loading: memuatTagihan,
    error: galatTagihan,
    reload: muatUlangTagihan,
  } = useTagihan(idKoperasi, { filter: { limit: 1 } });

  const {
    konfigurasi,
    nominalPeriode,
    loading: memuatKonfigurasi,
    error: galatKonfigurasi,
    reload: muatUlangKonfigurasi,
  } = useKonfigurasi(idKoperasi);

  const [kueri, setKueri] = useState<Kueri>(KUERI_AWAL);

  const filterRiwayat = useMemo(
    () => ({
      jenis: kueri.filter.jenis || undefined,
      id_anggota: kueri.filter.anggota?.id_anggota,
      dari: kueri.filter.dari || undefined,
      sampai: kueri.filter.sampai || undefined,
      page: kueri.page,
      limit: LIMIT,
    }),
    [kueri],
  );

  const riwayat = useTransaksi(idKoperasi, { filter: filterRiwayat });

  const [bukti, setBukti] = useState<{
    id: number;
    awal: TransaksiSimpanan | null;
  } | null>(null);
  const pemicuRef = useRef<HTMLElement | null>(null);

  const ubahFilter = useCallback((patch: Partial<FilterTransaksiUI>) => {
    setKueri((k) => ({
      ...k,
      filter: { ...k.filter, ...patch },
      page: 1,
    }));
  }, []);

  const pindahHalaman = useCallback((tujuan: number) => {
    setKueri((k) => (tujuan === k.page ? k : { ...k, page: tujuan }));
  }, []);

  const bukaBukti = useCallback(
    (transaksi: TransaksiSimpanan, pemicu: HTMLElement | null) => {
      pemicuRef.current = pemicu;
      setBukti({ id: transaksi.id_transaksi, awal: transaksi });
    },
    [],
  );

  const bukaBuktiDariId = useCallback((id: number) => {
    pemicuRef.current = null;
    setBukti({ id, awal: null });
  }, []);

  const tutupBukti = useCallback(() => {
    setBukti(null);
    pemicuRef.current?.focus();
    pemicuRef.current = null;
  }, []);

  const setelahSimpan = useCallback(() => {
    // Riwayat sudah disegarkan oleh `useTransaksi.catat`; kartu/tabel tagihan
    // perlu dimuat ulang agar angka `terbayar` dan `sisa` ikut berubah.
    muatUlangTagihan();
  }, [muatUlangTagihan]);

  const kunciPanel = `${awal.idAnggota ?? "x"}:${awal.periode ?? "x"}:${
    awal.jenis ?? "x"
  }`;

  const galatPemuatan = galatTagihan ?? galatKonfigurasi;

  return (
    <>
      <SimpananPageShell
        session={session}
        title="Catat Transaksi"
        deskripsi="Pencatatan setoran simpanan anggota"
      >
        <div className="space-y-4">
          {(memuatTagihan || memuatKonfigurasi) &&
            ringkasan === null &&
            konfigurasi === null && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs"
              >
                <div className="space-y-2">
                  <div className="h-3 w-48 animate-pulse rounded bg-slate-100" />
                  <div className="h-9 w-full animate-pulse rounded-lg bg-slate-100" />
                </div>
                <span className="sr-only">Memuat data simpanan…</span>
              </div>
            )}

          {galatPemuatan && (
            <AlertBox tone="error">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>{galatPemuatan}</span>
                <button
                  type="button"
                  onClick={() => {
                    muatUlangTagihan();
                    muatUlangKonfigurasi();
                  }}
                  className="rounded-md border border-red-300 bg-white px-2.5 py-1 text-[11px] font-medium text-red-800 transition hover:bg-red-100"
                >
                  Coba lagi
                </button>
              </div>
            </AlertBox>
          )}

          {!galatPemuatan && (
            <CatatTransaksiPanel
              key={kunciPanel}
              idKoperasi={idKoperasi}
              bulanBerjalan={ringkasan?.periode_berjalan ?? null}
              konfigurasi={konfigurasi}
              nominalPeriode={nominalPeriode}
              awal={awal}
              catat={riwayat.catat}
              mencatat={riwayat.mencatat}
              onSukses={setelahSimpan}
              onLihatBukti={bukaBuktiDariId}
            />
          )}

          <TransaksiTable
            idKoperasi={idKoperasi}
            transaksi={riwayat.transaksi}
            meta={riwayat.meta}
            loading={riwayat.loading}
            error={riwayat.error}
            filter={kueri.filter}
            onUbahFilter={ubahFilter}
            halaman={kueri.page}
            onPindahHalaman={pindahHalaman}
            onPilih={bukaBukti}
            onMuatUlang={riwayat.reload}
          />
        </div>
      </SimpananPageShell>

      {/*
        Di luar shell agar overlay `fixed` tidak terkena `space-y` shell;
        dipasang hanya saat dibuka sehingga S11 selalu dimuat ulang.
      */}
      {bukti && (
        <DetailTransaksiDialog
          idTransaksi={bukti.id}
          awal={bukti.awal}
          ambilDetail={riwayat.ambilDetail}
          onTutup={tutupBukti}
        />
      )}
    </>
  );
}

export default function TransaksiSimpananPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500 shadow-xs">
          Memuat halaman transaksi…
        </div>
      }
    >
      <TransaksiSimpananContent />
    </Suspense>
  );
}
