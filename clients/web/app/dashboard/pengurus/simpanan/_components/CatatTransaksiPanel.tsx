"use client";

import Link from "next/link";
import { useCallback, useMemo, useRef, useState, type FormEvent } from "react";

import {
  buatIdempotencyKey,
  type HasilAksi,
} from "@/lib/simpanan";
import {
  bangunBulanPilihan,
  bulanDariTanggal,
  keAlokasi,
  sisaSetelahBayar,
  tanggalHariIni,
  totalTerpilih,
} from "@/lib/simpanan/periode";
import { formatRupiah } from "@/lib/tagihan-simpanan";
import {
  nominalBerlaku,
  type CatatTransaksiPayload,
  type JenisSimpanan,
  type KonfigurasiSimpananDetail,
  type MetodePembayaran,
  type NominalPeriode,
} from "@/types/simpanan";

import { formatTanggal } from "../../_utils/format";
import { AlertBox } from "../../_components/PengurusStates";
import { useSimpananAnggota } from "../_hooks/useSimpananAnggota";
import type { UseTransaksi } from "../_hooks/useTransaksi";
import PemilihAnggota, { type AnggotaPilihan } from "./PemilihAnggota";
import PemilihPeriode from "./PemilihPeriode";

/**
 * Form pencatatan setoran simpanan (§6.2).
 *
 * Tiga mode berbagi satu form karena kolom pembayaran (tanggal, metode,
 * catatan) sama untuk semuanya:
 * - **Wajib** — pemilih periode multi-bulan dengan drag/keyboard (T11–T12),
 *   boleh sebagian per bulan lewat "Sesuaikan nominal".
 * - **Pokok** — satu tagihan, nominal terkunci sebesar sisa (D5).
 * - **Sukarela** — setoran bebas; penarikan ditunda (Q4), jadi tidak ada
 *   pilihan arah dan tidak ada validasi saldo.
 *
 * Idempotensi (T13): `Idempotency-Key` dibuat sekali untuk satu isi form dan
 * dipertahankan saat percobaan ulang. Kuncinya diganti hanya ketika payload
 * berubah, sehingga klik ganda atau retry setelah putus koneksi tidak pernah
 * membuat dua transaksi — tetapi mengubah nominal tetap boleh dicoba lagi.
 */

interface CatatTransaksiPanelProps {
  idKoperasi: number | null;
  /** `ringkasan.periode_berjalan` (S6); `null` selama belum dimuat. */
  bulanBerjalan: string | null;
  konfigurasi: KonfigurasiSimpananDetail | null;
  nominalPeriode: NominalPeriode[];
  /** Deep link dari matriks/dialog: bulan dan jenis sudah terpilih. */
  awal?: {
    idAnggota: number | null;
    periode: string | null;
    jenis: JenisSimpanan | null;
  };
  catat: UseTransaksi["catat"];
  mencatat: boolean;
  /** Segarkan kartu ringkasan & daftar tagihan setelah transaksi sukses. */
  onSukses: () => void;
  onLihatBukti: (idTransaksi: number) => void;
  /** Tautan ke halaman pengaturan; `null` menyembunyikan pintasan saat nominal belum diatur. */
  pengaturanHref?: string | null;
}

const KELAS_INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none transition focus:ring-2 focus:ring-slate-200 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500";

const LABEL_KELAS =
  "block text-[11px] font-medium uppercase tracking-wider text-slate-500";

const pesanGalat = (hasil: Extract<HasilAksi<unknown>, { ok: false }>): string => {
  switch (hasil.code) {
    case "MELEBIHI_BATAS_PREPAYMENT":
      return "Bulan terpilih melewati batas pembayaran di muka (maksimal 12 bulan termasuk bulan ini). Kurangi bulan terjauh lalu coba lagi.";
    case "ALOKASI_TIDAK_VALID": {
      const rincian = Array.isArray(hasil.details)
        ? hasil.details
            .slice(0, 3)
            .map((baris) => {
              if (typeof baris !== "object" || baris === null) return null;
              const data = baris as { periode?: unknown; alasan?: unknown };
              return typeof data.periode === "string"
                ? `${data.periode}: ${String(data.alasan ?? "tidak valid")}`
                : null;
            })
            .filter((baris): baris is string => baris !== null)
        : [];
      return `Sebagian alokasi tidak valid${rincian.length > 0 ? ` — ${rincian.join("; ")}` : ""}. Periksa bulan dan nominal yang dipilih.`;
    }
    case "TAGIHAN_SUDAH_LUNAS":
      return `${hasil.message}. Muat ulang data anggota untuk melihat status terbaru.`;
    case "NOMINAL_MISMATCH":
      return "Simpanan pokok harus dibayar penuh sesuai sisa tagihan. Nominal tidak boleh dikurangi.";
    case "KONFIGURASI_BELUM_DIATUR":
      return "Nominal simpanan belum diatur, jadi tagihan belum bisa dibuat. Atur nominal terlebih dahulu di halaman Pengaturan.";
    case "PERIODE_TIDAK_BERLAKU":
      return `${hasil.message}. Pilih bulan yang memiliki nominal berlaku.`;
    case "ANGGOTA_TIDAK_AKTIF":
      return `${hasil.message}. Hanya anggota berstatus Aktif yang dapat dicatat setorannya.`;
    case "REQUEST_IN_PROGRESS":
      return "Permintaan sebelumnya masih diproses server. Tunggu sebentar, jangan kirim ulang dengan form yang diubah.";
    case "IDEMPOTENCY_KEY_REUSED":
      return "Isi form berubah saat pengiriman sedang berlangsung. Muat ulang halaman lalu ulangi pencatatan.";
    case "ANGGOTA_NOT_FOUND":
      return "Anggota tidak ditemukan pada koperasi aktif. Pilih ulang anggota.";
    case "UNAUTHORIZED":
      return "Sesi berakhir. Silakan login ulang.";
    case "NETWORK_ERROR":
      return "Tidak dapat menghubungi server. Periksa koneksi, lalu klik Simpan lagi — transaksi tidak akan tercatat dua kali.";
    default:
      return hasil.message;
  }
};

export default function CatatTransaksiPanel({
  idKoperasi,
  bulanBerjalan,
  konfigurasi,
  nominalPeriode,
  awal,
  catat,
  mencatat,
  onSukses,
  onLihatBukti,
  pengaturanHref = "/dashboard/pengurus/simpanan/pengaturan",
}: CatatTransaksiPanelProps) {
  const [idAnggota, setIdAnggota] = useState<number | null>(
    awal?.idAnggota ?? null,
  );
  const [anggota, setAnggota] = useState<AnggotaPilihan | null>(null);
  const [jenis, setJenis] = useState<JenisSimpanan>(
    awal?.jenis === "Pokok" || awal?.jenis === "Sukarela"
      ? awal.jenis
      : "Wajib",
  );

  const [pilihanManual, setPilihanManual] = useState<Record<
    string,
    number
  > | null>(null);
  const [modeSesuaikan, setModeSesuaikan] = useState(false);
  const [nominalSukarela, setNominalSukarela] = useState("");

  const [tanggal, setTanggal] = useState("");
  const [metode, setMetode] = useState<MetodePembayaran>("Tunai");
  const [catatan, setCatatan] = useState("");

  const [galat, setGalat] = useState<string | null>(null);
  const [sukses, setSukses] = useState<{
    referensi: string;
    idTransaksi: number;
  } | null>(null);

  const sedangKirim = useRef(false);
  /** Kunci idempotensi terikat pada satu sidik payload. */
  const kunciRef = useRef<{ sidik: string; kunci: string } | null>(null);

  const s8 = useSimpananAnggota(idKoperasi, idAnggota);

  const anggotaTampil =
    anggota ?? (s8.data ? s8.data.anggota : null);

  const tagihanWajib = useMemo(
    () =>
      (s8.data?.tagihan_outstanding ?? []).filter(
        (baris) => baris.jenis_simpanan === "Wajib",
      ),
    [s8.data],
  );

  const tagihanPokok = useMemo(
    () =>
      (s8.data?.tagihan_outstanding ?? []).filter(
        (baris) => baris.jenis_simpanan === "Pokok",
      ),
    [s8.data],
  );

  const pokok = tagihanPokok[0] ?? null;
  const adaPokok = tagihanPokok.length > 0;

  /**
   * Jenis Pokok hanya ditawarkan bila memang ada tagihan pokok outstanding
   * (T10). Bila data belum dimuat, pilihan awal dari deep link dibiarkan.
   */
  const jenisAktif: JenisSimpanan =
    jenis === "Pokok" && s8.data !== null && !adaPokok ? "Wajib" : jenis;

  const overrides = useMemo(
    () => new Map(nominalPeriode.map((baris) => [baris.periode, baris.nominal_wajib])),
    [nominalPeriode],
  );

  const nominalEfektif = useCallback(
    (periode: string): number | null => {
      if (!konfigurasi) return null;
      const baris = nominalBerlaku(konfigurasi.riwayat, periode);
      if (!baris) return null;
      const nilai = overrides.get(periode) ?? baris.nominal_wajib;
      return nilai > 0 ? nilai : null;
    },
    [konfigurasi, overrides],
  );

  const bulanPilihan = useMemo(() => {
    if (!s8.data || !bulanBerjalan) return [];
    return bangunBulanPilihan({
      tagihan: tagihanWajib,
      periodeMasuk: bulanDariTanggal(s8.data.anggota.tanggal_masuk),
      bulanBerjalan,
      nominalEfektif,
    });
  }, [s8.data, bulanBerjalan, tagihanWajib, nominalEfektif]);

  /** Deep link memilih satu bulan; pilihan manual pengguna menang setelahnya. */
  const terpilih = useMemo(() => {
    if (pilihanManual !== null) return pilihanManual;
    const periode = awal?.periode;
    if (!periode) return {};

    const item = bulanPilihan.find(
      (baris) => baris.periode === periode && baris.dapatDipilih,
    );
    if (!item) return {};
    return { [item.periode]: item.sisa > 0 ? item.sisa : item.nominal };
  }, [pilihanManual, awal?.periode, bulanPilihan]);

  const total = jenisAktif === "Wajib" ? totalTerpilih(terpilih) : 0;
  const sisaSetelah =
    jenisAktif === "Wajib" ? sisaSetelahBayar(bulanPilihan, terpilih) : 0;

  const nominalSukarelaAngka = Number(nominalSukarela);
  const nominalSukarelaValid =
    Number.isInteger(nominalSukarelaAngka) && nominalSukarelaAngka > 0;

  const saldoSukarela = s8.data?.saldo_sukarela?.saldo ?? 0;
  const nonAktif =
    anggotaTampil !== null && anggotaTampil.status_keanggotaan !== "Aktif";

  const resetPilihan = () => {
    setPilihanManual(null);
    setModeSesuaikan(false);
    setNominalSukarela("");
    setGalat(null);
    setSukses(null);
    kunciRef.current = null;
  };

  const ubahAnggota = (nilai: AnggotaPilihan | null) => {
    setAnggota(nilai);
    setIdAnggota(nilai?.id_anggota ?? null);
    resetPilihan();
  };

  const buildPayload = (tanggalBayar: string): CatatTransaksiPayload | null => {
    if (idAnggota === null) return null;

    const dasar = {
      id_anggota: idAnggota,
      tanggal_bayar: tanggalBayar,
      metode,
      catatan: catatan.trim() === "" ? null : catatan.trim(),
    };

    if (jenisAktif === "Sukarela") {
      if (!nominalSukarelaValid) return null;
      return {
        ...dasar,
        jenis_simpanan: "Sukarela",
        nominal: nominalSukarelaAngka,
      };
    }

    if (jenisAktif === "Pokok") {
      if (!pokok) return null;
      return {
        ...dasar,
        jenis_simpanan: "Pokok",
        alokasi: [{ periode: pokok.periode, nominal: pokok.sisa }],
      };
    }

    const alokasi = keAlokasi(terpilih);
    if (alokasi.length === 0) return null;
    return { ...dasar, jenis_simpanan: "Wajib", alokasi };
  };

  const validasi = (tanggalBayar: string): string | null => {
    if (idAnggota === null) return "Pilih anggota terlebih dahulu.";
    if (nonAktif)
      return `Anggota berstatus ${anggotaTampil?.status_keanggotaan}; setoran baru tidak dapat dicatat.`;
    if (tanggalBayar > tanggalHariIni())
      return "Tanggal bayar tidak boleh melewati hari ini.";

    if (jenisAktif === "Sukarela") {
      return nominalSukarelaValid
        ? null
        : "Nominal setoran harus bilangan bulat lebih dari 0.";
    }

    if (jenisAktif === "Pokok") {
      return pokok
        ? null
        : "Tidak ada tagihan simpanan pokok yang bisa dibayar untuk anggota ini.";
    }

    if (keAlokasi(terpilih).length === 0) {
      return "Pilih minimal satu bulan yang belum lunas.";
    }
    return null;
  };

  const kirim = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sedangKirim.current) return;

    setSukses(null);
    const tanggalBayar = tanggal || tanggalHariIni();
    const pesan = validasi(tanggalBayar);
    if (pesan) {
      setGalat(pesan);
      return;
    }

    const payload = buildPayload(tanggalBayar);
    if (!payload) {
      setGalat("Isian belum lengkap.");
      return;
    }

    const sidik = JSON.stringify(payload);
    if (kunciRef.current?.sidik !== sidik) {
      kunciRef.current = { sidik, kunci: buatIdempotencyKey() };
    }

    setGalat(null);
    sedangKirim.current = true;
    const hasil = await catat(payload, kunciRef.current.kunci);
    sedangKirim.current = false;

    if (hasil.ok) {
      kunciRef.current = null;
      setSukses({
        referensi: hasil.data.transaksi.no_referensi,
        idTransaksi: hasil.data.transaksi.id_transaksi,
      });
      setPilihanManual(null);
      setModeSesuaikan(false);
      setNominalSukarela("");
      setCatatan("");
      s8.reload();
      onSukses();
      return;
    }

    setGalat(pesanGalat(hasil));
  };

  if (bulanBerjalan === null) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div role="status" aria-live="polite" className="space-y-2">
          <div className="h-3 w-40 animate-pulse rounded bg-slate-100" />
          <div className="h-9 w-full animate-pulse rounded-lg bg-slate-100" />
          <div className="h-9 w-2/3 animate-pulse rounded-lg bg-slate-100" />
          <span className="sr-only">Memuat periode berjalan…</span>
        </div>
      </section>
    );
  }

  const tombolSibuk = mencatat;

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
      <div className="border-b border-slate-100 px-6 py-4">
        <h2 className="text-sm font-semibold text-slate-900">
          Form pencatatan setoran
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Pilih anggota, jenis simpanan, dan periode. Setoran sukarela tidak
          membuat tagihan; penarikan belum tersedia.
        </p>
      </div>

      <form onSubmit={kirim} noValidate>
        <div className="grid gap-5 px-6 py-5 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.25fr)]">
          <div className="space-y-4">
            <div>
              <label htmlFor="anggota-transaksi" className={LABEL_KELAS}>
                Anggota
              </label>
              <div className="mt-1.5">
                <PemilihAnggota
                  idLabel="anggota-transaksi"
                  idKoperasi={idKoperasi}
                  nilai={anggotaTampil}
                  onPilih={ubahAnggota}
                  disabled={mencatat}
                />
              </div>
              {idAnggota !== null && !anggotaTampil && s8.loading && (
                <p className="mt-1.5 text-[11px] text-slate-500" role="status">
                  Memuat data anggota…
                </p>
              )}
            </div>

            {anggotaTampil && (
              <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-900">
                      {anggotaTampil.nama}
                    </p>
                    <p className="font-mono text-[10px] text-slate-500">
                      {anggotaTampil.no_anggota} · sejak{" "}
                      {formatTanggal(anggotaTampil.tanggal_masuk)}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      anggotaTampil.status_keanggotaan === "Aktif"
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-amber-50 text-amber-800"
                    }`}
                  >
                    {anggotaTampil.status_keanggotaan}
                  </span>
                </div>

                {nonAktif && (
                  <p className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-amber-800">
                    Anggota tidak berstatus Aktif. Tunggakan lama tetap tampil,
                    tetapi setoran baru tidak dapat dicatat.
                  </p>
                )}

                {s8.loading ? (
                  <div
                    role="status"
                    aria-busy="true"
                    className="mt-2 space-y-1.5"
                  >
                    <div className="h-2.5 w-32 animate-pulse rounded bg-slate-200" />
                    <div className="h-2.5 w-24 animate-pulse rounded bg-slate-200" />
                    <span className="sr-only">Memuat tunggakan…</span>
                  </div>
                ) : s8.error ? (
                  <div className="mt-2">
                    <AlertBox tone="error">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>{s8.error}</span>
                        <button
                          type="button"
                          onClick={s8.reload}
                          className="rounded-md border border-red-300 bg-white px-2 py-0.5 text-[10px] font-medium text-red-800 hover:bg-red-100"
                        >
                          Coba lagi
                        </button>
                      </div>
                    </AlertBox>
                  </div>
                ) : (
                  <dl className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
                    <div>
                      <dt className="text-slate-500">Total tunggakan</dt>
                      <dd className="font-semibold tabular-nums text-slate-900">
                        {formatRupiah(s8.data?.total_tunggakan ?? 0)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Saldo sukarela</dt>
                      <dd className="font-semibold tabular-nums text-slate-900">
                        {formatRupiah(saldoSukarela)}
                      </dd>
                    </div>
                  </dl>
                )}
              </div>
            )}

            <fieldset>
              <legend className={LABEL_KELAS}>Jenis simpanan</legend>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {(
                  [
                    { id: "Wajib", label: "Wajib", selalu: true },
                    { id: "Pokok", label: "Pokok", selalu: false },
                    { id: "Sukarela", label: "Sukarela", selalu: true },
                  ] as { id: JenisSimpanan; label: string; selalu: boolean }[]
                )
                  .filter((opsi) => opsi.selalu || adaPokok)
                  .map((opsi) => (
                    <button
                      key={opsi.id}
                      type="button"
                      aria-pressed={jenisAktif === opsi.id}
                      disabled={mencatat}
                      onClick={() => {
                        setJenis(opsi.id);
                        setPilihanManual(null);
                        setNominalSukarela("");
                        setGalat(null);
                        setSukses(null);
                        kunciRef.current = null;
                      }}
                      className={`rounded-lg border px-3 py-1.5 text-[11px] font-medium transition ${
                        jenisAktif === opsi.id
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {opsi.label}
                    </button>
                  ))}
              </div>
            </fieldset>

            {jenisAktif === "Wajib" &&
              s8.data &&
              !s8.data.konfigurasi_terisi &&
              tagihanWajib.length === 0 && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
                  Nominal simpanan belum diatur, sehingga belum ada bulan yang
                  bisa dibayar.
                  {pengaturanHref ? (
                    <>
                      {" "}
                      <Link
                        href={pengaturanHref}
                        className="font-medium underline underline-offset-2"
                      >
                        Atur nominal
                      </Link>
                      .
                    </>
                  ) : null}
                </p>
              )}
          </div>

          <div className="space-y-4">
            {jenisAktif === "Wajib" && (
              <PemilihPeriode
                bulan={bulanPilihan}
                terpilih={terpilih}
                modeSesuaikan={modeSesuaikan}
                disabled={mencatat || nonAktif || s8.loading}
                onUbahMode={setModeSesuaikan}
                onUbahTerpilih={(nilai) => {
                  setPilihanManual(nilai);
                  setGalat(null);
                  setSukses(null);
                  kunciRef.current = null;
                }}
              />
            )}

            {jenisAktif === "Pokok" && (
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <h3 className="text-xs font-semibold text-slate-900">
                  Simpanan pokok
                </h3>
                {pokok ? (
                  <>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Dibayar penuh sekali untuk periode anggota masuk.
                    </p>
                    <dl className="mt-3 space-y-1.5 text-[11px]">
                      <div className="flex justify-between gap-3">
                        <dt className="text-slate-500">Periode</dt>
                        <dd className="font-medium text-slate-900">
                          {pokok.periode}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-slate-500">Nominal tagihan</dt>
                        <dd className="tabular-nums text-slate-900">
                          {formatRupiah(pokok.nominal)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-3 border-t border-slate-100 pt-1.5">
                        <dt className="font-medium text-slate-700">
                          Harus dibayar
                        </dt>
                        <dd className="font-semibold tabular-nums text-slate-900">
                          {formatRupiah(pokok.sisa)}
                        </dd>
                      </div>
                    </dl>
                    <p className="mt-2 text-[10px] text-slate-500">
                      Nominal dikunci sebesar sisa; simpanan pokok tidak boleh
                      dibayar sebagian.
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-[11px] text-slate-500">
                    Tidak ada tagihan pokok outstanding. Bila pokok sudah lunas,
                    tidak ada yang perlu dibayar.
                  </p>
                )}
              </div>
            )}

            {jenisAktif === "Sukarela" && (
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <h3 className="text-xs font-semibold text-slate-900">
                  Setoran sukarela
                </h3>
                <p className="mt-1 text-[11px] text-slate-500">
                  Setoran bebas tanpa tagihan. Penarikan belum tersedia.
                </p>

                <div className="mt-3">
                  <label htmlFor="nominal-sukarela" className={LABEL_KELAS}>
                    Nominal setoran
                  </label>
                  <input
                    id="nominal-sukarela"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    step={1}
                    value={nominalSukarela}
                    disabled={mencatat || nonAktif}
                    onChange={(event) => {
                      setNominalSukarela(event.target.value);
                      setGalat(null);
                      setSukses(null);
                      kunciRef.current = null;
                    }}
                    className={`${KELAS_INPUT} mt-1.5`}
                    placeholder="0"
                  />
                </div>

                <dl className="mt-3 space-y-1.5 text-[11px]">
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">Saldo saat ini</dt>
                    <dd className="tabular-nums text-slate-900">
                      {formatRupiah(saldoSukarela)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3 border-t border-slate-100 pt-1.5">
                    <dt className="font-medium text-slate-700">
                      Saldo sesudah setoran
                    </dt>
                    <dd className="font-semibold tabular-nums text-emerald-700">
                      {formatRupiah(
                        saldoSukarela + (nominalSukarelaValid ? nominalSukarelaAngka : 0),
                      )}
                    </dd>
                  </div>
                </dl>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="tanggal-bayar" className={LABEL_KELAS}>
                  Tanggal bayar
                </label>
                <input
                  id="tanggal-bayar"
                  type="date"
                  value={tanggal}
                  disabled={mencatat}
                  onChange={(event) => {
                    setTanggal(event.target.value);
                    setGalat(null);
                    setSukses(null);
                    kunciRef.current = null;
                  }}
                  className={`${KELAS_INPUT} mt-1.5`}
                />
                <p className="mt-1 text-[10px] text-slate-500">
                  Kosongkan untuk memakai hari ini (Asia/Jakarta).
                </p>
              </div>

              <div>
                <label htmlFor="metode-bayar" className={LABEL_KELAS}>
                  Metode
                </label>
                <select
                  id="metode-bayar"
                  value={metode}
                  disabled={mencatat}
                  onChange={(event) => {
                    setMetode(event.target.value as MetodePembayaran);
                    setGalat(null);
                    setSukses(null);
                    kunciRef.current = null;
                  }}
                  className={`${KELAS_INPUT} mt-1.5`}
                >
                  <option value="Tunai">Tunai</option>
                  <option value="Transfer">Transfer</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="catatan-transaksi" className={LABEL_KELAS}>
                Catatan <span className="font-normal normal-case">(opsional)</span>
              </label>
              <textarea
                id="catatan-transaksi"
                rows={2}
                value={catatan}
                disabled={mencatat}
                maxLength={500}
                onChange={(event) => {
                  setCatatan(event.target.value);
                  setGalat(null);
                  setSukses(null);
                  kunciRef.current = null;
                }}
                className={`${KELAS_INPUT} mt-1.5 resize-y`}
                placeholder="Mis. titipan bendahara, nomor bukti transfer…"
              />
            </div>
          </div>
        </div>

        <div className="border-t border-slate-100 bg-slate-50/60 px-6 py-4">
          {galat && (
            <div className="mb-3" role="alert">
              <AlertBox tone="error">{galat}</AlertBox>
            </div>
          )}

          {sukses && (
            <div
              role="status"
              aria-live="polite"
              className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-emerald-800">
                  Transaksi tersimpan. Referensi{" "}
                  <span className="font-mono font-semibold">
                    {sukses.referensi}
                  </span>
                  .
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onLihatBukti(sukses.idTransaksi)}
                    className="rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-medium text-emerald-800 transition hover:bg-emerald-100"
                  >
                    Lihat bukti
                  </button>
                  <button
                    type="button"
                    onClick={() => setSukses(null)}
                    className="rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-medium text-emerald-800 transition hover:bg-emerald-100"
                  >
                    Catat lagi
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="space-y-1.5 text-[11px] text-slate-600">
              {jenisAktif === "Wajib" && (
                <>
                  <p>
                    <span className="font-medium text-slate-900">
                      {Object.keys(terpilih).length} bulan
                    </span>{" "}
                    · Total{" "}
                    <span className="font-semibold tabular-nums text-slate-900">
                      {formatRupiah(total)}
                    </span>{" "}
                    · Sisa setelah bayar{" "}
                    <span className="tabular-nums">
                      {formatRupiah(sisaSetelah)}
                    </span>
                  </p>
                  {Object.keys(terpilih).length > 0 && (
                    <p className="font-mono text-[10px] text-slate-500">
                      {keAlokasi(terpilih)
                        .map((baris) => baris.periode)
                        .join(" · ")}
                    </p>
                  )}
                </>
              )}

              {jenisAktif === "Pokok" && (
                <p>
                  Simpanan pokok{" "}
                  <span className="font-mono">{pokok?.periode ?? "—"}</span> ·
                  dibayar{" "}
                  <span className="font-semibold tabular-nums text-slate-900">
                    {formatRupiah(pokok?.sisa ?? 0)}
                  </span>
                </p>
              )}

              {jenisAktif === "Sukarela" && (
                <p>
                  Setoran{" "}
                  <span className="font-semibold tabular-nums text-slate-900">
                    {formatRupiah(nominalSukarelaValid ? nominalSukarelaAngka : 0)}
                  </span>{" "}
                  · Saldo sesudah{" "}
                  <span className="tabular-nums">
                    {formatRupiah(
                      saldoSukarela + (nominalSukarelaValid ? nominalSukarelaAngka : 0),
                    )}
                  </span>
                </p>
              )}

              <p className="text-[10px] text-slate-500">
                Tanggal bayar: {formatTanggal(tanggal || tanggalHariIni())} ·
                Metode: {metode}
              </p>
            </div>

            <button
              type="submit"
              disabled={
                tombolSibuk ||
                nonAktif ||
                idAnggota === null ||
                s8.loading ||
                (jenisAktif === "Pokok" && !pokok)
              }
              className="inline-flex shrink-0 items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {tombolSibuk ? "Menyimpan…" : "Simpan transaksi"}
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
