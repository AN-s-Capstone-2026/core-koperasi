"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";

import type { HasilAksi } from "@/lib/simpanan";
import type {
  DampakKonfigurasi,
  HasilSimpanKonfigurasi,
  KonfigurasiSimpananDetail,
  KonflikTerbayar,
  UbahKonfigurasiPayload,
} from "@/types/simpanan";

import { AlertBox } from "../../_components/PengurusStates";
import { formatPeriodePanjang, formatWaktu } from "../../_utils/format";
import { adalahPeriodeBulan, bacaKonflik } from "../_utils/konflik";
import DampakKonfigurasiRingkas from "./DampakKonfigurasiRingkas";
import KonfirmasiKonfigurasiDialog from "./KonfirmasiKonfigurasiDialog";
import KonflikTerbayarList from "./KonflikTerbayarList";

/**
 * Form konfigurasi nominal pokok & wajib (T16).
 *
 * Alur simpannya sengaja dua langkah: tombol "Simpan nominal" selalu mengambil
 * pratinjau S13 **baru**, lalu membuka dialog konfirmasi berisi angka dampak.
 * Pratinjau yang tampil sambil mengetik hanya untuk umpan balik; angka yang
 * dikonfirmasi tidak pernah berasal dari respons lama.
 *
 * Nilai awal mengikuti snapshot terakhir, tetapi `berlaku_mulai` default ke
 * bulan berjalan dari server (S6). Menyimpan dengan `berlaku_mulai` yang sama
 * memperbarui baris riwayat itu, bukan menambah baris baru — sesuai
 * effective-dated upsert pada S2.
 */

interface NilaiForm {
  pokok: string;
  wajib: string;
  jatuhTempo: string;
  mulai: string;
}

const KELAS_INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none transition focus:ring-2 focus:ring-slate-200 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500";

const LABEL_KELAS =
  "block text-[11px] font-medium uppercase tracking-wider text-slate-500";

/** Bilangan cacah dari teks input; `null` bila bukan digit bulat. */
const keBilanganCacah = (teks: string): number | null => {
  const bersih = teks.trim();
  if (!/^\d+$/.test(bersih)) return null;
  const nilai = Number(bersih);
  return Number.isSafeInteger(nilai) ? nilai : null;
};

const nilaiAwal = (
  konfigurasi: KonfigurasiSimpananDetail | null,
  bulanBerjalan: string,
): NilaiForm => ({
  pokok: String(konfigurasi?.nominal_pokok ?? 0),
  wajib: String(konfigurasi?.nominal_wajib ?? 0),
  jatuhTempo: String(konfigurasi?.jatuh_tempo_hari ?? 10),
  mulai: bulanBerjalan,
});

const PESAN_NOMINAL_DI_BAWAH_TERBAYAR =
  "Nominal baru lebih kecil dari nominal yang sudah terbayar pada sebagian tagihan. Naikkan nominal, atau atur khusus periode tersebut lewat override.";

const pesanGalat = (
  hasil: Extract<HasilAksi<unknown>, { ok: false }>,
): string => {
  switch (hasil.code) {
    case "NOMINAL_DI_BAWAH_TERBAYAR":
      return PESAN_NOMINAL_DI_BAWAH_TERBAYAR;
    case "VALIDATION_ERROR":
      return hasil.message;
    case "FORBIDDEN":
      return "Anda tidak memiliki kewenangan mengubah konfigurasi koperasi ini.";
    case "UNAUTHORIZED":
      return "Sesi berakhir. Silakan login ulang.";
    case "NETWORK_ERROR":
      return "Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi.";
    default:
      return hasil.message;
  }
};

interface KonfigurasiSimpananFormProps {
  konfigurasi: KonfigurasiSimpananDetail | null;
  /** `ringkasan.periode_berjalan` (S6) — default `berlaku_mulai`. */
  bulanBerjalan: string;
  menyimpan: boolean;
  pratinjau: (
    payload: UbahKonfigurasiPayload,
  ) => Promise<HasilAksi<DampakKonfigurasi>>;
  simpan: (
    payload: UbahKonfigurasiPayload,
  ) => Promise<HasilAksi<HasilSimpanKonfigurasi>>;
  /** Segarkan ringkasan tagihan setelah nominal berubah. */
  onSukses: () => void;
  /** Apakah pengguna berhak mengubah konfigurasi (`simpanan.config`). */
  canConfig?: boolean;
  /** Prefix tautan Buku Anggota pada daftar konflik. */
  anggotaHrefPrefix?: string | null;
}

export default function KonfigurasiSimpananForm({
  konfigurasi,
  bulanBerjalan,
  menyimpan,
  pratinjau,
  simpan,
  onSukses,
  canConfig = true,
  anggotaHrefPrefix = "/dashboard/pengurus/anggota",
}: KonfigurasiSimpananFormProps) {
  const bawaan = useMemo(
    () => nilaiAwal(konfigurasi, bulanBerjalan),
    [konfigurasi, bulanBerjalan],
  );

  /**
   * Suntingan pengguna diikat ke sidik snapshot: saat server mengirim data
   * baru (setelah simpan), nilai kembali ke snapshot terbaru tanpa effect.
   */
  const sidik = `${konfigurasi?.riwayat.at(-1)?.id_konfigurasi ?? 0}:${
    konfigurasi?.diperbarui_pada ?? "-"
  }`;

  const [suntingan, setSuntingan] = useState<{
    sidik: string;
    nilai: NilaiForm;
  } | null>(null);

  const nilai = suntingan?.sidik === sidik ? suntingan.nilai : bawaan;

  const ubah = (patch: Partial<NilaiForm>) =>
    setSuntingan({ sidik, nilai: { ...nilai, ...patch } });

  const pokok = keBilanganCacah(nilai.pokok);
  const wajib = keBilanganCacah(nilai.wajib);
  const hari = keBilanganCacah(nilai.jatuhTempo);

  const pesanValidasi = useMemo(() => {
    if (pokok === null)
      return "Nominal simpanan pokok harus bilangan bulat 0 atau lebih.";
    if (wajib === null)
      return "Nominal simpanan wajib harus bilangan bulat 0 atau lebih.";
    if (hari === null || hari < 1 || hari > 28)
      return "Tanggal jatuh tempo harus bilangan bulat 1–28 agar ada di semua bulan.";
    if (!adalahPeriodeBulan(nilai.mulai))
      return "Periode berlaku mulai wajib dipilih (format YYYY-MM).";
    return null;
  }, [pokok, wajib, hari, nilai.mulai]);

  const payload = useMemo<UbahKonfigurasiPayload | null>(() => {
    if (
      pesanValidasi !== null ||
      pokok === null ||
      wajib === null ||
      hari === null
    ) {
      return null;
    }

    return {
      nominal_pokok: pokok,
      nominal_wajib: wajib,
      jatuh_tempo_hari: hari,
      berlaku_mulai: nilai.mulai,
    };
  }, [pesanValidasi, pokok, wajib, hari, nilai.mulai]);

  const kotor = useMemo(
    () =>
      (Object.keys(nilai) as (keyof NilaiForm)[]).some(
        (kunci) => nilai[kunci] !== bawaan[kunci],
      ),
    [nilai, bawaan],
  );

  const sidikPayload = payload === null ? null : JSON.stringify(payload);

  const [hasilPratinjau, setHasilPratinjau] = useState<{
    sidik: string;
    hasil: HasilAksi<DampakKonfigurasi>;
  } | null>(null);

  /** Pratinjau otomatis: debounce 450 ms, dibatalkan bila isian berubah lagi. */
  useEffect(() => {
    if (!kotor || payload === null) return;

    const kunci = JSON.stringify(payload);
    let batal = false;

    const id = setTimeout(() => {
      void (async () => {
        const hasil = await pratinjau(payload);
        if (!batal) setHasilPratinjau({ sidik: kunci, hasil });
      })();
    }, 450);

    return () => {
      batal = true;
      clearTimeout(id);
    };
  }, [kotor, payload, pratinjau]);

  const pratinjauAktif =
    kotor && sidikPayload !== null && hasilPratinjau?.sidik === sidikPayload
      ? hasilPratinjau.hasil
      : null;

  const [sedangPeriksa, setSedangPeriksa] = useState(false);
  const [dialog, setDialog] = useState<{
    payload: UbahKonfigurasiPayload;
    dampak: DampakKonfigurasi;
  } | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [konflik, setKonflik] = useState<KonflikTerbayar[]>([]);
  const [sukses, setSukses] = useState<{
    mulai: string;
    dampak: DampakKonfigurasi;
  } | null>(null);

  const periksa = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (payload === null) {
      setGalat(pesanValidasi);
      return;
    }

    setGalat(null);
    setKonflik([]);
    setSukses(null);
    setSedangPeriksa(true);
    const hasil = await pratinjau(payload);
    setSedangPeriksa(false);

    if (!hasil.ok) {
      setGalat(pesanGalat(hasil));
      return;
    }

    if (!hasil.data.dapat_disimpan) {
      setGalat(PESAN_NOMINAL_DI_BAWAH_TERBAYAR);
      setKonflik(bacaKonflik(hasil.data.konflik));
      return;
    }

    setKonflik([]);
    setDialog({ payload, dampak: hasil.data });
  };

  const simpanSekarang = async () => {
    if (dialog === null) return;

    const dikonfirmasi = dialog;
    const hasil = await simpan(dikonfirmasi.payload);
    setDialog(null);

    if (!hasil.ok) {
      setGalat(pesanGalat(hasil));
      setKonflik(bacaKonflik(hasil.details));
      return;
    }

    setGalat(null);
    setKonflik([]);
    setSukses({
      mulai: dikonfirmasi.payload.berlaku_mulai,
      dampak: hasil.data.dampak,
    });
    setSuntingan(null);
    onSukses();
  };

  const belumDiatur = (konfigurasi?.berlaku_mulai ?? null) === null;

  return (
    <>
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Nominal simpanan
            </h2>
            <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-slate-500">
              Nilai <span className="font-medium text-slate-700">0</span> berarti
              jenis itu nonaktif: tidak ada tagihan baru, tetapi tagihan lama
              tetap ada.
            </p>
          </div>

          {konfigurasi !== null && konfigurasi.berlaku_mulai !== null ? (
            <div className="text-right text-[11px] leading-relaxed text-slate-500">
              <p>
                Aktif sejak{" "}
                <span className="font-medium text-slate-900">
                  {formatPeriodePanjang(konfigurasi.berlaku_mulai)}
                </span>
              </p>
              <p>
                Diubah {konfigurasi.diperbarui_oleh ?? "—"} ·{" "}
                {formatWaktu(konfigurasi.diperbarui_pada)}
              </p>
            </div>
          ) : (
            <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800">
              Belum diatur
            </span>
          )}
        </div>

        <form
          onSubmit={(event) => {
            if (!canConfig) {
              event.preventDefault();
              return;
            }
            return periksa(event);
          }}
          noValidate
        >
          <div className="grid gap-5 px-6 py-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="space-y-4">
              {!canConfig && (
                <AlertBox tone="info">
                  Mode lihat saja (<code>simpanan.view</code>). Untuk mengubah
                  nominal simpanan diperlukan izin <code>simpanan.config</code>.
                </AlertBox>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="konfigurasi-pokok" className={LABEL_KELAS}>
                    Simpanan pokok
                  </label>
                  <input
                    id="konfigurasi-pokok"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    value={nilai.pokok}
                    disabled={menyimpan || !canConfig}
                    onChange={(event) => ubah({ pokok: event.target.value })}
                    className={`${KELAS_INPUT} mt-1.5`}
                  />
                  <p className="mt-1 text-[10px] text-slate-500">
                    Dibayar sekali sebesar nilai ini.
                  </p>
                </div>

                <div>
                  <label htmlFor="konfigurasi-wajib" className={LABEL_KELAS}>
                    Simpanan wajib
                  </label>
                  <input
                    id="konfigurasi-wajib"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    value={nilai.wajib}
                    disabled={menyimpan || !canConfig}
                    onChange={(event) => ubah({ wajib: event.target.value })}
                    className={`${KELAS_INPUT} mt-1.5`}
                  />
                  <p className="mt-1 text-[10px] text-slate-500">
                    Ditagihkan setiap bulan untuk anggota aktif.
                  </p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="konfigurasi-jatuh-tempo" className={LABEL_KELAS}>
                    Tanggal jatuh tempo
                  </label>
                  <input
                    id="konfigurasi-jatuh-tempo"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={28}
                    step={1}
                    value={nilai.jatuhTempo}
                    disabled={menyimpan || !canConfig}
                    onChange={(event) =>
                      ubah({ jatuhTempo: event.target.value })
                    }
                    className={`${KELAS_INPUT} mt-1.5`}
                  />
                  <p className="mt-1 text-[10px] text-slate-500">
                    Tanggal 1–28, aman untuk semua bulan.
                  </p>
                </div>

                <div>
                  <label htmlFor="konfigurasi-berlaku-mulai" className={LABEL_KELAS}>
                    Berlaku mulai
                  </label>
                  <input
                    id="konfigurasi-berlaku-mulai"
                    type="month"
                    value={nilai.mulai}
                    disabled={menyimpan || !canConfig}
                    onChange={(event) => ubah({ mulai: event.target.value })}
                    className={`${KELAS_INPUT} mt-1.5`}
                  />
                  <p className="mt-1 text-[10px] text-slate-500">
                    Boleh bulan lampau (backfill) atau bulan depan. Default bulan
                    berjalan ({formatPeriodePanjang(bulanBerjalan)}).
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 text-[11px] leading-relaxed text-slate-600">
                Perubahan menghitung ulang tagihan yang <strong>belum lunas</strong>{" "}
                pada periode yang dicakup, dan menyimpan tagihan lunas apa adanya.
                Nominal tidak boleh turun di bawah pembayaran yang sudah diterima.
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <h3 className="text-xs font-semibold text-slate-900">
                Pratinjau dampak
              </h3>

              <div className="mt-2">
                {!kotor ? (
                  <p className="text-[11px] text-slate-500">
                    Ubah nominal atau periode untuk melihat berapa tagihan yang
                    dibuat dan dihitung ulang sebelum menyimpan.
                  </p>
                ) : payload === null ? (
                  <p className="text-[11px] text-amber-800" role="status">
                    {pesanValidasi}
                  </p>
                ) : pratinjauAktif === null ? (
                  <div role="status" aria-live="polite" className="space-y-2">
                    <div className="h-3 w-40 animate-pulse rounded bg-slate-200" />
                    <div className="h-12 w-full animate-pulse rounded-lg bg-slate-200" />
                    <span className="sr-only">Menghitung dampak…</span>
                  </div>
                ) : pratinjauAktif.ok ? (
                  <DampakKonfigurasiRingkas dampak={pratinjauAktif.data} />
                ) : (
                  <p className="text-[11px] text-red-700" role="alert">
                    {pesanGalat(pratinjauAktif)}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-3 border-t border-slate-100 bg-slate-50/60 px-6 py-4">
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
                <AlertBox tone="success">
                  Nominal untuk{" "}
                  <span className="font-medium">
                    {formatPeriodePanjang(sukses.mulai)}
                  </span>{" "}
                  tersimpan. {sukses.dampak.tagihan_dibuat} tagihan dibuat,{" "}
                  {sukses.dampak.tagihan_dihitung_ulang} dihitung ulang,{" "}
                  {sukses.dampak.tagihan_tetap} tetap.
                </AlertBox>
              </div>
            )}

            {belumDiatur && (
              <p className="text-[11px] text-amber-800">
                Belum ada nominal yang pernah disimpan. Selama pokok dan wajib
                masih 0, halaman Tagihan tidak membuat tagihan apa pun.
              </p>
            )}

            {canConfig && (
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={!kotor || menyimpan}
                  onClick={() => {
                    setSuntingan(null);
                    setGalat(null);
                    setKonflik([]);
                    setSukses(null);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[11px] font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Batalkan perubahan
                </button>
                <button
                  type="submit"
                  disabled={
                    !kotor || payload === null || sedangPeriksa || menyimpan
                  }
                  className="rounded-lg bg-slate-900 px-3.5 py-2 text-[11px] font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {sedangPeriksa || menyimpan
                    ? "Memeriksa dampak…"
                    : "Simpan nominal"}
                </button>
              </div>
            )}
          </div>
        </form>
      </section>

      {dialog && (
        <KonfirmasiKonfigurasiDialog
          payload={dialog.payload}
          dampak={dialog.dampak}
          menyimpan={menyimpan}
          onBatal={() => setDialog(null)}
          onSimpan={simpanSekarang}
        />
      )}
    </>
  );
}
