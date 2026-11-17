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

/** Jabatan aktif yang ringkas — cukup untuk badge daftar anggota. */
export interface JabatanAktifRingkas {
  id_jabatan: number;
  nama_jabatan: string;
  /** Terisi pada respons #21: tanggal jabatan diakhiri otomatis. */
  periode_selesai?: string | null;
}export interface AnggotaRingkas {
  id_anggota: number;
  no_anggota: string;
  nama: string;
  /** Sudah ter-masking dari backend, mis. "3201**********12". */
  nik: string | null;
  nama_jenis: string;
  nama_unit: string | null;
  status_keanggotaan: StatusKeanggotaan;
  tanggal_masuk: string;
  /**
   * `true` bila anggota memegang jabatan aktif **non-pengawas**.
   *
   * Opsional karena kontrak #9 versi lama belum mengirimnya: UI hanya
   * menampilkan badge bila backend benar-benar menyatakan `true`, bukan
   * menebak dari jabatan di halaman detail.
   */
  status_pengurus?: boolean;
  /** Jabatan aktif non-pengawas; tidak ada pengawas di daftar ini. */
  jabatan_aktif?: JabatanAktifRingkas[];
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
  tempat_lahir: string | null;
  tanggal_lahir: string | null;
  jenis_kelamin: JenisKelamin | string | null;
  status_hidup: StatusHidup | string;
  kota: string | null;
  kecamatan: string | null;
  desa: string | null;
  rt_rw: string | null;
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

/** Dokumen pendaftaran pada respons `GET /anggota/:id` dari backend Go. */
export interface AnggotaDokumen {
  id_dokumen: number;
  jenis: string;
  nama_file: string;
  ukuran_byte: number;
  mime_type: string;
  status: string;
  url_preview: string;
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
  /**
   * Formulir pendaftaran asal anggota — belum dikirim kontrak endpoint #10.
   * Bila backend menyertakannya, halaman detail memakainya langsung untuk
   * mengambil identitas mentah; bila tidak, relasi dicari lewat pencocokan.
   */
  id_pendaftaran?: number | null;
  /** `false` bila user tidak berwenang mengubah data anggota. */
  dapat_mengubah?: boolean;
  status_ratifikasi?: string | null;
  individu: AnggotaIndividu;
  jabatan: JabatanAnggota[];
  /** Backend mengembalikan `dokumen[]`; `berkas[]` dipertahankan opsional untuk kompatibilitas. */
  dokumen?: AnggotaDokumen[];
  berkas?: BerkasAnggota[];
  /**
   * Peran anggota — lihat `docs/api/05` §D.
   *
   * Berbeda dari `jabatan`: peran maksimal satu per anggota, sedangkan jabatan
   * bisa banyak. `null`/tidak dikirim = anggota belum memegang peran apa pun,
   * dan pada kasus itu UI tidak menampilkan dropdown peran sebagai terisi.
   */
  peran?: PeranAnggota | null;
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

/* ============================================================
 * Peran anggota (docs/api/05 §D)
 * ============================================================ */

/**
 * Peran anggota — berbeda dari `JabatanAnggota`.
 *
 * Peran maksimal satu per anggota dan menentukan hak akses; jabatan adalah
 * sebutan fungsional di dalam peran `Pengurus` dan bisa banyak periode.
 */
export interface PeranAnggota {
  id_peran: number;
  nama_peran: string;
  /** `YYYY-MM-DD`. */
  periode_mulai: string;
  /** `null` selama peran masih dipegang. */
  periode_selesai: string | null;
  status: string;
  no_sk?: string | null;
  tanggal_sk?: string | null;
}

export interface OpsiPeran {
  id_peran: number;
  nama_peran: string;
  urutan?: number;
}

export type OpsiPeranApiResponse =
  | (ApiSuccessResponse<OpsiPeran[]> & { data: OpsiPeran[] })
  | ApiErrorResponse;

/** Body `PUT /koperasi/:id/anggota/:idAnggota/peran`. */
export interface GantiPeranPayload {
  /** `null` = lepas peran tanpa pengganti. */
  id_peran: number | null;
  periode_mulai: string;
  no_sk?: string;
  tanggal_sk?: string;
  catatan?: string | null;
}

/** Hasil pergantian peran; `berubah: false` = peran sudah sama, tidak ada efek. */
export interface HasilGantiPeran {
  berubah: boolean;
  anggota: {
    id_anggota: number;
    peran: PeranAnggota | null;
    /** Jabatan yang ditutup otomatis sebagai efek pergantian peran. */
    jabatan_diakhiri: JabatanAktifRingkas[];
  };
}

export type GantiPeranApiResponse =
  | (ApiSuccessResponse<HasilGantiPeran> & { data: HasilGantiPeran })
  | ApiErrorResponse;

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
