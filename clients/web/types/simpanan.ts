import type { ApiSuccessResponse, ApiErrorResponse } from "./auth";
import type { MetaPagination } from "./anggota";

/* ============================================================
 * Nilai valid (mengikuti docs/api/06-simpanan-endpoints.md)
 * ============================================================ */

export type JenisSimpanan = "Pokok" | "Wajib" | "Sukarela";

/** Simpanan sukarela tidak punya tagihan. */
export type JenisTagihan = Extract<JenisSimpanan, "Pokok" | "Wajib">;

/**
 * Penarikan simpanan sukarela **ditunda** (Q4 di `tasks/plan.md`), sehingga
 * belum ada tipe `arah`: semua transaksi yang dicatat saat ini adalah setoran.
 * Saat aturan penarikan disepakati, tambahkan kembali union arah di sini
 * beserta varian payload, filter S10, dan field saldo terkait.
 */

/**
 * Status tagihan **diturunkan** backend dari `nominal`, `terbayar`, dan
 * `jatuh_tempo` — bukan disimpan (kontrak §A6).
 */
export type StatusTagihan =
  | "Belum Dibayar"
  | "Dibayar Sebagian"
  | "Jatuh Tempo"
  | "Lunas";

export type MetodePembayaran = "Tunai" | "Transfer";

/* ============================================================
 * Tagihan
 * ============================================================ */

export interface TagihanSimpanan {
  id_tagihan: number;
  /** Format `INV/{SP|SW}/{YYYY}/{MM}/{no_anggota}`. */
  no_tagihan: string;
  id_anggota: number;
  no_anggota: string;
  nama: string;
  jenis_simpanan: JenisTagihan;
  /** `YYYY-MM`; untuk Pokok berisi bulan `tanggal_masuk`. */
  periode: string;
  nominal: number;
  terbayar: number;
  /** Dihitung backend (`nominal - terbayar`); UI tidak menghitung ulang. */
  sisa: number;
  /** `YYYY-MM-DD`. */
  jatuh_tempo: string;
  status: StatusTagihan;
  tanggal_bayar_terakhir: string | null;
}

export interface RingkasanTagihanPengurus {
  /** `YYYY-MM` acuan "bulan ini" pada kartu ringkasan. */
  periode_berjalan: string;
  /** `SUM(sisa)` seluruh tagihan outstanding, semua periode. */
  total_tunggakan: number;
  jumlah_anggota_menunggak: number;
  jumlah_tagihan_jatuh_tempo: number;
  total_terbayar_bulan_ini: number;
}

/** Satu sel matriks buku arisan. Seluruh nilai `null` = belum ada tagihan. */
export interface SelMatriks {
  periode: string;
  id_tagihan: number | null;
  nominal: number | null;
  terbayar: number | null;
  sisa: number | null;
  jatuh_tempo: string | null;
  status: StatusTagihan | null;
}

export interface BarisMatriks {
  id_anggota: number;
  no_anggota: string;
  nama: string;
  /** Jumlah `sisa` dalam setahun penuh. */
  total_sisa: number;
  /** Tepat 12 entri, urut sesuai `MatriksTagihan.kolom`. */
  sel: SelMatriks[];
}

export interface MatriksTagihan {
  tahun: number;
  jenis_simpanan: JenisTagihan;
  /** 12 periode `YYYY-MM` pada tahun tersebut. */
  kolom: string[];
  baris: BarisMatriks[];
}

export interface HasilGenerateTagihan {
  sampai: string;
  dibuat: number;
  dilewati: number;
}

/* ============================================================
 * Transaksi
 * ============================================================ */

/** Alokasi yang dikirim klien: server yang menyelesaikan/membuat tagihan. */
export interface AlokasiRequest {
  periode: string;
  nominal: number;
}

/** Alokasi pada respons: sudah menunjuk tagihan nyata. */
export interface AlokasiPembayaran {
  id_tagihan: number;
  periode: string;
  nominal: number;
}

export interface TransaksiSimpanan {
  id_transaksi: number;
  /** Format `TRX/{SP|SW|SK}/{YYYY}/{MM}/{seq}`. */
  no_referensi: string;
  id_anggota: number;
  no_anggota: string;
  nama: string;
  jenis_simpanan: JenisSimpanan;
  nominal: number;
  tanggal_bayar: string;
  metode: MetodePembayaran;
  dicatat_oleh: string;
  catatan: string | null;
  /** Khusus Sukarela; `null` untuk Pokok/Wajib. */
  saldo_sebelum: number | null;
  saldo_sesudah: number | null;
  /** Kosong untuk Sukarela, dan boleh kosong pada respons daftar (S10). */
  alokasi: AlokasiPembayaran[];
}

export interface HasilCatatTransaksi {
  transaksi: TransaksiSimpanan;
  /** Bentuk tagihan terbaru setelah transaksi, untuk memperbarui state lokal. */
  tagihan_terdampak: TagihanSimpanan[];
  /** Terisi hanya untuk transaksi Sukarela. */
  saldo_sukarela: SaldoSukarela | null;
}

/* ============================================================
 * Konfigurasi nominal (effective-dated)
 * ============================================================ */

export interface NilaiKonfigurasiSimpanan {
  /** `0` = pengurus belum mengubah apa pun untuk jenis ini (bukan tagihan Rp0). */
  nominal_pokok: number;
  /** `0` = pengurus belum mengubah apa pun untuk jenis ini (bukan tagihan Rp0). */
  nominal_wajib: number;
  /** Tanggal jatuh tempo 1–28. */
  jatuh_tempo_hari: number;
}

/** Snapshot konfigurasi aktif yang dikirim S1/S2. */
export interface KonfigurasiSimpanan extends NilaiKonfigurasiSimpanan {
  id_koperasi: number;
  /** `null` hanya bila koperasi belum pernah mengatur nominal. */
  berlaku_mulai: string | null;
  diperbarui_oleh: string | null;
  diperbarui_pada: string | null;
}

/** Satu baris riwayat. Nilai metadata selalu terisi. */
export interface RiwayatKonfigurasi extends NilaiKonfigurasiSimpanan {
  id_konfigurasi: number;
  /** `YYYY-MM`; urut menaik pada respons S1. */
  berlaku_mulai: string;
  diperbarui_oleh: string;
  diperbarui_pada: string;
}

export interface KonfigurasiSimpananDetail extends KonfigurasiSimpanan {
  riwayat: RiwayatKonfigurasi[];
}

/** Satu tagihan yang menghalangi perubahan nominal (`terbayar > nominal_baru`). */
export interface KonflikTerbayar {
  id_anggota: number;
  no_anggota: string;
  /** `YYYY-MM`. */
  periode: string;
  jenis_simpanan: JenisTagihan;
  terbayar: number;
  nominal_baru: number;
}

/** Dampak perubahan nominal, dihitung tanpa menulis apa pun (S13). */
export interface DampakKonfigurasi {
  /** Awal berlakunya baris yang diubah. */
  periode_berlaku: string;
  /** Bulan terakhir yang dicakup baris ini; `null` bila baris terbaru. */
  periode_selesai: string | null;
  tagihan_dibuat: number;
  tagihan_dihitung_ulang: number;
  /** Tagihan lunas atau di luar jendela efektif — tidak disentuh. */
  tagihan_tetap: number;
  /** Tagihan yang membuat penyimpanan ditolak (`NOMINAL_DI_BAWAH_TERBAYAR`). */
  konflik_terbayar: number;
  anggota_terdampak: number;
  dapat_disimpan: boolean;
  /**
   * Rincian penghalang; **selalu ada** pada respons S13, tetapi tidak dikirim
   * pada `dampak` respons S2. Karena itu opsional di sini.
   */
  konflik?: KonflikTerbayar[];
}

export type HasilSimpanKonfigurasi = KonfigurasiSimpananDetail & {
  dampak: DampakKonfigurasi;
};

/** Override nominal satu periode (S3/S4). */
export interface NominalPeriode {
  periode: string;
  nominal_wajib: number;
  diubah_oleh: string;
  diubah_pada: string;
}

/* ============================================================
 * Sukarela & simpanan per anggota
 * ============================================================ */

export interface SaldoSukarela {
  id_anggota: number;
  no_anggota: string;
  nama: string;
  /** Tidak pernah negatif. Selama penarikan ditunda (Q4), nilainya = `total_setoran`. */
  saldo: number;
  total_setoran: number;
}

export interface AnggotaSimpananRingkas {
  id_anggota: number;
  no_anggota: string;
  nama: string;
  status_keanggotaan: string;
  tanggal_masuk: string;
}

/** Respons S8 — dipakai panel form transaksi dan detail anggota. */
export interface SimpananAnggota {
  anggota: AnggotaSimpananRingkas;
  /** `false` bila kedua nominal masih `0`; UI menampilkan "belum diatur". */
  konfigurasi_terisi: boolean;
  total_tunggakan: number;
  /** Hanya tagihan dengan `sisa > 0`, urut periode menaik. */
  tagihan_outstanding: TagihanSimpanan[];
  /**
   * Semua tagihan anggota, termasuk yang sudah `Lunas`, urut periode menurun.
   *
   * Ekstensi kontrak S8 yang diusulkan untuk dashboard anggota: tanpa ini
   * anggota tidak bisa melihat riwayat tagihan yang sudah dibayar. Bila
   * backend belum mengirimnya, UI jatuh ke `tagihan_outstanding`.
   */
  tagihan?: TagihanSimpanan[];
  /** `null` bila belum pernah bertransaksi sukarela. */
  saldo_sukarela: SaldoSukarela | null;
  /** 10 transaksi terbaru. */
  riwayat_transaksi: TransaksiSimpanan[];
}

/* ============================================================
 * Payload tulis
 * ============================================================ */

/** Body `PUT /simpanan/konfigurasi` dan `POST /simpanan/konfigurasi/pratinjau`. */
export interface UbahKonfigurasiPayload {
  nominal_pokok: number;
  nominal_wajib: number;
  jatuh_tempo_hari: number;
  /** `YYYY-MM`; `berlaku_mulai` yang sama memperbarui baris, bukan menduplikasi. */
  berlaku_mulai: string;
}

/** Body `PUT /simpanan/nominal-periode/:periode` (Q1 terjawab: satu nominal untuk semua anggota). */
export interface UbahNominalPeriodePayload {
  /** `0` menghapus override dan mengembalikan periode ke nilai riwayat. */
  nominal_wajib: number;
}

interface DasarCatatTransaksiPayload {
  id_anggota: number;
  /** Tidak boleh melewati hari ini (`Asia/Jakarta`). */
  tanggal_bayar: string;
  metode: MetodePembayaran;
  catatan?: string | null;
}

/**
 * Body `POST /simpanan/transaksi`.
 *
 * - `Wajib` — banyak periode sekaligus, boleh sebagian per periode.
 * - `Pokok` — tepat satu alokasi dan harus sebesar sisa penuh.
 * - `Sukarela` — tanpa alokasi; hanya setoran (penarikan ditunda, Q4).
 */
export type CatatTransaksiPayload =
  | (DasarCatatTransaksiPayload & {
      jenis_simpanan: "Wajib";
      alokasi: AlokasiRequest[];
    })
  | (DasarCatatTransaksiPayload & {
      jenis_simpanan: "Pokok";
      alokasi: [AlokasiRequest];
    })
  | (DasarCatatTransaksiPayload & {
      jenis_simpanan: "Sukarela";
      nominal: number;
    });

/* ============================================================
 * Filter daftar
 * ============================================================ */

export interface FilterTagihan {
  jenis?: JenisTagihan;
  periode?: string;
  status?: StatusTagihan;
  q?: string;
  urut?: "periode" | "nama" | "sisa" | "jatuh_tempo";
  order?: "asc" | "desc";
  page?: number;
  limit?: number;
}

export interface FilterTransaksi {
  jenis?: JenisSimpanan;
  id_anggota?: number;
  /** `YYYY-MM-DD`, inklusif. */
  dari?: string;
  sampai?: string;
  page?: number;
  limit?: number;
}

/* ============================================================
 * Tipe respons
 * ============================================================ */

export type SimpananApiResponse<T> =
  | (ApiSuccessResponse<T> & { data: T })
  | ApiErrorResponse;

/**
 * `meta` wajib menurut kontrak, tetapi ditandai opsional di tipe agar UI
 * tetap aman bila backend lama belum mengirimnya (pola `types/anggota.ts`).
 */
export type SimpananListApiResponse<T> =
  | (ApiSuccessResponse<T[]> & { data: T[]; meta?: MetaPagination })
  | ApiErrorResponse;

export type KonfigurasiApiResponse = SimpananApiResponse<KonfigurasiSimpananDetail>;
export type SimpanKonfigurasiApiResponse = SimpananApiResponse<HasilSimpanKonfigurasi>;
export type DampakKonfigurasiApiResponse = SimpananApiResponse<DampakKonfigurasi>;
export type NominalPeriodeListApiResponse = SimpananListApiResponse<NominalPeriode>;
export type NominalPeriodeApiResponse = SimpananApiResponse<NominalPeriode>;
export type TagihanListApiResponse = SimpananListApiResponse<TagihanSimpanan>;
export type RingkasanTagihanApiResponse = SimpananApiResponse<RingkasanTagihanPengurus>;
export type MatriksTagihanApiResponse =
  | (ApiSuccessResponse<MatriksTagihan> & {
      data: MatriksTagihan;
      meta?: MetaPagination;
    })
  | ApiErrorResponse;
export type SimpananAnggotaApiResponse = SimpananApiResponse<SimpananAnggota>;
export type CatatTransaksiApiResponse = SimpananApiResponse<HasilCatatTransaksi>;
export type TransaksiListApiResponse = SimpananListApiResponse<TransaksiSimpanan>;
export type TransaksiDetailApiResponse = SimpananApiResponse<TransaksiSimpanan>;
export type GenerateTagihanApiResponse = SimpananApiResponse<HasilGenerateTagihan>;

/* ============================================================
 * Helper murni
 * ============================================================ */

const POLA_PERIODE = /^\d{4}-(0[1-9]|1[0-2])$/;

export const adalahPeriodeValid = (periode: string): boolean =>
  POLA_PERIODE.test(periode);

/**
 * Nominal yang berlaku untuk sebuah periode.
 *
 * Aturan kontrak §A5: baris riwayat terakhir dengan `berlaku_mulai <= periode`.
 * `null` berarti periode itu tidak punya nominal — tidak ada tagihan yang
 * boleh dibuat (berbeda dari tagihan bernilai Rp0).
 */
export function nominalBerlaku(
  riwayat: readonly RiwayatKonfigurasi[],
  periode: string,
): RiwayatKonfigurasi | null {
  if (!adalahPeriodeValid(periode)) return null;

  let terpilih: RiwayatKonfigurasi | null = null;

  for (const baris of riwayat) {
    if (baris.berlaku_mulai > periode) continue;

    const lebihBaru =
      terpilih === null ||
      baris.berlaku_mulai > terpilih.berlaku_mulai ||
      // Pengaman bila backend mengirim dua baris untuk periode yang sama:
      // baris dengan id lebih besar dianggap yang terakhir ditulis.
      (baris.berlaku_mulai === terpilih.berlaku_mulai &&
        baris.id_konfigurasi > terpilih.id_konfigurasi);

    if (lebihBaru) terpilih = baris;
  }

  return terpilih;
}
