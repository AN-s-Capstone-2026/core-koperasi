import type { ApiSuccessResponse, ApiErrorResponse } from "./auth";

/* ============================================================
 * Nilai valid (mengikuti docs/database/02-data-dictionary.typ)
 * ============================================================ */

export type StatusKeanggotaan = "Aktif" | "Tidak Aktif" | "Calon" | "Keluar";

export type StatusJabatanAnggota = "Aktif" | "Selesai" | "Dibatalkan";

export type JenisKelamin = "L" | "P";

export type StatusHidup = "Hidup" | "Meninggal";

/* ============================================================
 * Daftar anggota
 * ============================================================ */

export interface AnggotaRingkas {
  id_anggota: number;
  no_anggota: string;
  nama: string;
  /** Sudah ter-masking dari backend, mis. "3201**********12". */
  nik: string | null;
  nama_jenis: string;
  nama_unit: string | null;
  status_keanggotaan: StatusKeanggotaan;
  tanggal_masuk: string;
}

export interface MetaPagination {
  page: number;
  limit: number;
  total: number;
}

export type AnggotaListApiResponse =
  | (ApiSuccessResponse<AnggotaRingkas[]> & {
      data: AnggotaRingkas[];
      /** Wajib menurut kontrak; opsional di tipe agar UI tetap aman. */
      meta?: MetaPagination;
    })
  | ApiErrorResponse;

/* ============================================================
 * Detail anggota
 * ============================================================ */

/**
 * Data pribadi — **read-only** di area pengurus.
 *
 * `nik` dan `no_telepon` dikirim backend dalam bentuk ter-masking; frontend
 * tidak melakukan unmasking (lihat docs/api/02-pengurus-endpoints.md §e).
 */
export interface AnggotaIndividu {
  nama_depan: string;
  nama_belakang: string | null;
  nik: string | null;
  tempat_lahir: string;
  tanggal_lahir: string;
  jenis_kelamin: JenisKelamin;
  status_hidup: StatusHidup;
  kota: string;
  kecamatan: string;
  desa: string;
  rt_rw: string;
  no_telepon: string[];
}

export interface JabatanAnggota {
  /** Identitas baris untuk endpoint ubah/akhiri jabatan. */
  id_jabatan: number;
  nama_jabatan: string;
  periode_mulai: string;
  periode_selesai: string | null;
  no_sk: string;
  tanggal_sk: string;
  status: StatusJabatanAnggota;
}

/**
 * Berkas pendaftaran yang menempel pada anggota.
 *
 * Relasi antara `ANGGOTA` dan formulir pendaftaran asal ditentukan backend —
 * frontend hanya merender daftar ini apa adanya.
 */
export interface BerkasAnggota {
  id_berkas: number;
  nama_syarat: string;
  nama_file: string;
  /** Ukuran dalam byte. */
  ukuran: number;
  mime: string;
}

export interface AnggotaDetail {
  id_anggota: number;
  id_individu: number;
  no_anggota: string;
  tanggal_masuk: string;
  tanggal_keluar: string | null;
  status_keanggotaan: StatusKeanggotaan;
  id_jenis_anggota: number;
  nama_jenis: string;
  id_unit_kerja: number | null;
  nama_unit: string | null;
  /** `false` bila user tidak berwenang mengubah data anggota. */
  dapat_mengubah?: boolean;
  individu: AnggotaIndividu;
  jabatan: JabatanAnggota[];
  berkas: BerkasAnggota[];
}

export type AnggotaDetailApiResponse =
  | (ApiSuccessResponse<AnggotaDetail> & { data: AnggotaDetail })
  | ApiErrorResponse;

/* ============================================================
 * Opsi dropdown
 * ============================================================ */

export interface OpsiJenisAnggota {
  id_jenis_anggota: number;
  nama_jenis: string;
}

export interface OpsiUnitKerja {
  id_unit_kerja: number;
  nama_unit: string;
}

export interface OpsiJabatan {
  id_jabatan: number;
  nama_jabatan: string;
  tingkat?: number;
}

export type OpsiApiResponse<T> =
  | (ApiSuccessResponse<T[]> & { data: T[] })
  | ApiErrorResponse;

/* ============================================================
 * Payload tulis
 * ============================================================ */

/** Body `PATCH /koperasi/:id/anggota/:idAnggota` — hanya tabel ANGGOTA. */
export interface UbahKeanggotaanPayload {
  no_anggota: string;
  id_jenis_anggota: number;
  status_keanggotaan: StatusKeanggotaan;
  tanggal_masuk: string;
  tanggal_keluar: string | null;
  id_unit_kerja: number | null;
}

/** Body `POST /koperasi/:id/anggota/:idAnggota/jabatan`. */
export interface TambahJabatanPayload {
  id_jabatan: number;
  periode_mulai: string;
  periode_selesai: string | null;
  no_sk: string;
  tanggal_sk: string;
}

/** Body `PATCH /koperasi/:id/anggota/:idAnggota/jabatan/:idJabatan`. */
export interface UbahJabatanPayload {
  periode_mulai?: string;
  periode_selesai?: string | null;
  no_sk?: string;
  tanggal_sk?: string;
  status?: StatusJabatanAnggota;
}

/** Respons aksi yang mengembalikan detail anggota terbaru. */
export type AnggotaAksiApiResponse = AnggotaDetailApiResponse;
