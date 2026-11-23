"use client";

import { useState, type FormEvent } from "react";

import type { HasilAksi } from "@/lib/simpanan";
import { formatRupiah } from "@/lib/tagihan-simpanan";
import type { MetaPagination } from "@/types/anggota";
import {
  nominalBerlaku,
  type KonfigurasiSimpananDetail,
  type KonflikTerbayar,
  type NominalPeriode,
  type UbahNominalPeriodePayload,
} from "@/types/simpanan";

import { AlertBox } from "../../_components/PengurusStates";
import { formatPeriodePanjang, formatWaktu } from "../../_utils/format";
import { adalahPeriodeBulan, bacaKonflik } from "../_utils/konflik";
import KonflikTerbayarList from "./KonflikTerbayarList";

/**
 * Override nominal simpanan wajib untuk satu periode (T17, Q1).
 *
 * Satu nominal berlaku untuk **semua anggota** koperasi pada periode itu —
 * tidak ada override per anggota. Karena itu form tidak punya pemilih anggota.
 *
 * Penghapusan override tidak punya tombol khusus: menyimpan `0` menghapus baris
 * override (S4) dan periode kembali memakai nominal riwayat. Ini juga mencegah
 * aksi destruktif yang tidak bisa dibatalkan tanpa konfirmasi.
 */

const KELAS_INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none transition focus:ring-2 focus:ring-slate-200 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500";

const LABEL_KELAS =
  "block text-[11px] font-medium uppercase tracking-wider text-slate-500";

const keBilanganCacah = (teks: string): number | null => {
  const bersih = teks.trim();
  if (!/^\d+$/.test(bersih)) return null;
  const nilai = Number(bersih);
  return Number.isSafeInteger(nilai) ? nilai : null;
};

const pesanGalat = (
  hasil: Extract<HasilAksi<unknown>, { ok: false }>,
): string => {
  switch (hasil.code) {
    case "NOMINAL_DI_BAWAH_TERBAYAR":
      return "Override ditolak: ada tagihan periode ini yang sudah dibayar melebihi nominal baru.";
    case "PERIODE_TIDAK_BERLAKU":
      return `${hasil.message}. Atur nominal pokok/wajib dengan periode berlaku yang sama atau lebih awal terlebih dahulu.`;
    case "VALIDATION_ERROR":
      return hasil.message;
    case "FORBIDDEN":
      return "Anda tidak memiliki kewenangan mengubah nominal koperasi ini.";
    case "UNAUTHORIZED":
      return "Sesi berakhir. Silakan login ulang.";
    case "NETWORK_ERROR":
      return "Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi.";
    default:
      return hasil.message;
  }
};

interface OverrideNominalPanelProps {
  konfigurasi: KonfigurasiSimpananDetail | null;
  nominalPeriode: NominalPeriode[];
  meta: MetaPagination | null;
  /** `ringkasan.periode_berjalan` (S6). */
  bulanBerjalan: string;
  menyimpan: boolean;
  simpanNominal: (
    periode: string,
    payload: UbahNominalPeriodePayload,
  ) => Promise<HasilAksi<NominalPeriode>>;
  /** Apakah pengguna berhak mengubah override periode (`simpanan.config`). */
  canConfig?: boolean;
  /** Prefix tautan Buku Anggota pada daftar konflik. */
  anggotaHrefPrefix?: string | null;
}

export default function OverrideNominalPanel({
  konfigurasi,
  nominalPeriode,
  meta,
  bulanBerjalan,
  menyimpan,
  simpanNominal,
  canConfig = true,
  anggotaHrefPrefix = "/dashboard/pengurus/anggota",
}: OverrideNominalPanelProps) {
  const [periode, setPeriode] = useState(bulanBerjalan);
  const [nominal, setNominal] = useState("");
  const [galat, setGalat] = useState<string | null>(null);
  const [konflik, setKonflik] = useState<KonflikTerbayar[]>([]);
  const [sukses, setSukses] = useState<string | null>(null);

  const dasar =
    konfigurasi === null ? null : nominalBerlaku(konfigurasi.riwayat, periode);
  const dasarNominal = dasar?.nominal_wajib ?? null;

  const periodeValid = adalahPeriodeBulan(periode);
  const angka = keBilanganCacah(nominal);

  const pesanValidasi = !periodeValid
    ? "Periode wajib dipilih (format YYYY-MM)."
    : dasar === null
      ? "Belum ada nominal konfigurasi yang berlaku untuk periode ini."
      : angka === null
        ? "Nominal harus bilangan bulat 0 atau lebih."
        : null;

  const kirim = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSukses(null);

    if (pesanValidasi !== null || angka === null) {
      setGalat(pesanValidasi);
      setKonflik([]);
      return;
    }

    setGalat(null);
    setKonflik([]);

    const hasil = await simpanNominal(periode, { nominal_wajib: angka });

    if (!hasil.ok) {
      setGalat(pesanGalat(hasil));
      setKonflik(bacaKonflik(hasil.details));
      return;
    }

    setSukses(
      angka === 0
        ? `Override ${formatPeriodePanjang(periode)} dihapus. Periode kembali memakai nominal riwayat${
            dasarNominal === null ? "" : ` (${formatRupiah(dasarNominal)})`
          }.`
        : `Override ${formatPeriodePanjang(periode)} disimpan: ${formatRupiah(
            hasil.data.nominal_wajib,
          )} untuk semua anggota koperasi.`,
    );
    setNominal("");
  };

  const ubahBaris = (baris: NominalPeriode) => {
    setPeriode(baris.periode);
    setNominal(String(baris.nominal_wajib));
    setGalat(null);
    setKonflik([]);
    setSukses(null);
  };

  const totalTersembunyi = meta ? Math.max(0, meta.total - nominalPeriode.length) : 0;

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
      <div className="border-b border-slate-100 px-6 py-4">
        <h2 className="text-sm font-semibold text-slate-900">
          Nominal khusus per periode
        </h2>
        <p className="mt-0.5 max-w-3xl text-xs leading-relaxed text-slate-500">
          Satu nominal berlaku untuk <strong>semua anggota</strong> pada periode
          itu dan menang atas nominal riwayat. Tagihan lunas tidak diubah.
        </p>
      </div>

      <div className="grid gap-5 px-6 py-5 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <form
          onSubmit={(event) => {
            if (!canConfig) {
              event.preventDefault();
              return;
            }
            return kirim(event);
          }}
          noValidate
          className="space-y-3"
        >
          {!canConfig && (
            <AlertBox tone="info">
              Mode lihat saja. Perubahan override periode memerlukan izin{" "}
              <code>simpanan.config</code>.
            </AlertBox>
          )}
          <div>
            <label htmlFor="override-periode" className={LABEL_KELAS}>
              Periode
            </label>
            <input
              id="override-periode"
              type="month"
              value={periode}
              disabled={menyimpan || !canConfig}
              onChange={(event) => {
                setPeriode(event.target.value);
                setGalat(null);
                setKonflik([]);
                setSukses(null);
              }}
              className={`${KELAS_INPUT} mt-1.5`}
            />
          </div>

          <div>
            <label htmlFor="override-nominal" className={LABEL_KELAS}>
              Nominal simpanan wajib
            </label>
            <input
              id="override-nominal"
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              value={nominal}
              disabled={menyimpan || !canConfig}
              onChange={(event) => {
                setNominal(event.target.value);
                setGalat(null);
                setKonflik([]);
                setSukses(null);
              }}
              className={`${KELAS_INPUT} mt-1.5`}
              placeholder={dasarNominal === null ? "—" : String(dasarNominal)}
            />
            <p className="mt-1 text-[10px] leading-relaxed text-slate-500">
              Isi <span className="font-medium text-slate-700">0</span> untuk
              menghapus override. Nominal riwayat untuk periode ini:{" "}
              <span className="font-medium text-slate-700">
                {dasarNominal === null ? "belum ada" : formatRupiah(dasarNominal)}
              </span>
              .
            </p>
          </div>

          {(dasar === null || !periodeValid) && (
            <p className="text-[11px] text-amber-800" role="status">
              {pesanValidasi}
            </p>
          )}

          {dasar !== null && periodeValid && nominal.trim() !== "" && angka === null && (
            <p className="text-[11px] text-amber-800" role="status">
              {pesanValidasi}
            </p>
          )}

          {canConfig && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={menyimpan || pesanValidasi !== null}
                className="rounded-lg bg-slate-900 px-3.5 py-2 text-[11px] font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {menyimpan ? "Menyimpan…" : "Simpan override"}
              </button>
              <button
                type="button"
                disabled={menyimpan}
                onClick={() => {
                  setPeriode(bulanBerjalan);
                  setNominal("");
                  setGalat(null);
                  setKonflik([]);
                  setSukses(null);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[11px] font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Reset
              </button>
            </div>
          )}

          {galat && (
            <div role="alert">
              <AlertBox tone="error">
                <p>{galat}</p>
                {konflik.length > 0 && (
                  <div className="mt-2">
                    <KonflikTerbayarList
                      konflik={konflik}
                      anggotaHrefPrefix={anggotaHrefPrefix}
                    />
                  </div>
                )}
              </AlertBox>
            </div>
          )}

          {sukses && (
            <div role="status" aria-live="polite">
              <AlertBox tone="success">{sukses}</AlertBox>
            </div>
          )}

          <p className="text-[10px] leading-relaxed text-slate-500">
            Bulan berjalan server: {formatPeriodePanjang(bulanBerjalan)}. Override
            hanya mengubah tagihan belum lunas pada periode itu; tagihan lunas
            tetap.
          </p>
        </form>

        <div className="overflow-hidden rounded-lg border border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Override aktif
            </h3>
            <span className="text-[10px] text-slate-500">
              {meta?.total ?? nominalPeriode.length} periode
            </span>
          </div>

          {nominalPeriode.length === 0 ? (
            <p className="px-4 py-8 text-center text-[11px] leading-relaxed text-slate-500">
              Belum ada override. Semua periode memakai nominal dari riwayat
              konfigurasi di atas.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-100">
                    {(canConfig
                      ? ["Periode", "Nominal", "Diubah oleh", "Waktu", ""]
                      : ["Periode", "Nominal", "Diubah oleh", "Waktu"]
                    ).map(
                      (judul) => (
                        <th
                          key={judul || "aksi"}
                          scope="col"
                          className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400"
                        >
                          {judul || <span className="sr-only">Aksi</span>}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {nominalPeriode.map((baris) => {
                    const riwayat =
                      konfigurasi === null
                        ? null
                        : nominalBerlaku(konfigurasi.riwayat, baris.periode);
                    const beda =
                      riwayat === null
                        ? null
                        : baris.nominal_wajib - riwayat.nominal_wajib;

                    return (
                      <tr
                        key={baris.periode}
                        className="border-b border-slate-50 last:border-0"
                      >
                        <td className="whitespace-nowrap px-3 py-2 text-xs text-slate-900">
                          {formatPeriodePanjang(baris.periode)}
                        </td>
                        <td className="px-3 py-2 text-xs tabular-nums">
                          <span className="font-medium text-slate-900">
                            {formatRupiah(baris.nominal_wajib)}
                          </span>
                          {beda !== null && beda !== 0 && (
                            <span
                              className={`ml-1.5 text-[10px] ${
                                beda > 0 ? "text-sky-700" : "text-amber-700"
                              }`}
                            >
                              {beda > 0 ? "+" : "−"}
                              {formatRupiah(Math.abs(beda))}
                            </span>
                          )}
                        </td>
                        <td className="max-w-28 truncate px-3 py-2 text-[11px] text-slate-600">
                          {baris.diubah_oleh}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-[10px] text-slate-500">
                          {formatWaktu(baris.diubah_pada)}
                        </td>
                        {canConfig && (
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => ubahBaris(baris)}
                              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[10px] font-medium text-slate-700 transition hover:bg-slate-50"
                              aria-label={`Ubah override ${formatPeriodePanjang(baris.periode)}`}
                            >
                              Ubah
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {totalTersembunyi > 0 && (
            <p className="border-t border-slate-100 px-4 py-2 text-[10px] text-slate-500">
              Menampilkan {nominalPeriode.length} dari {meta?.total} override.
              Persempit rentang bila perlu.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
