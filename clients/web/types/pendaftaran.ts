import type { ApiSuccessResponse, ApiErrorResponse } from "./auth";

/* ============================================================
 * Konfigurasi Pendaftaran
 *
 * Menu "Pengaturan Pendaftaran" sudah dihapus: pengurus tidak dapat mengubah
 * syarat pendaftaran, sehingga UI tidak lagi memanggil endpoint konfigurasi.
 * Tipe di bawah dipertahankan karena `lib/pendaftaran.ts` masih mengekspos
 * fungsi klien untuk endpoint tersebut.
 * ============================================================ */

export type KonfigurasiStatus = "Open" | "Closed";

export interface SyaratBerkas {
  /** Kosong saat baris baru (belum tersimpan di server). */
  id_syarat?: number;
  nama_berkas: string;
  wajib: boolean;
  /** Ekstensi lowercase tanpa titik, mis. ["pdf", "jpg"]. */
  tipe_file: string[];
  max_size_kb: number;
  urutan: number;
}

export interface KonfigurasiPendaftaran {
  status: KonfigurasiStatus;
  syarat_berkas: SyaratBerkas[];
}

export type KonfigurasiApiResponse =
  | (ApiSuccessResponse<KonfigurasiPendaftaran> & {
      data: KonfigurasiPendaftaran;
    })
  | ApiErrorResponse;

/* ============================================================
 * Formulir Pendaftaran
 * ============================================================ */

export type PendaftaranStatus = "Ditinjau" | "Disetujui" | "Ditolak";

export interface PendaftaranRingkas {
  id_pendaftaran: number;
  nama_pendaftar: string;
  email: string | null;
  tanggal_ajuan: string;
  status: PendaftaranStatus;
}

export type PendaftaranListData = PendaftaranRingkas[];

export type PendaftaranListApiResponse =
  | (ApiSuccessResponse<PendaftaranListData> & { data: PendaftaranListData })
  | ApiErrorResponse;

export interface BerkasPendaftaran {
  id_berkas: number;
  id_syarat: number;
  nama_syarat: string;
  nama_file: string;
  /** Ukuran dalam byte. */
  ukuran: number;
  mime: string;
}

export interface PendaftaranDetail {
  id_pendaftaran: number;
  nama_pendaftar: string;
  email: string | null;
  /**
   * Data pribadi calon anggota. Untuk kebutuhan verifikasi, backend mengirim
   * nilai **mentah tanpa masking** (NIK, telepon, tempat/tanggal lahir,
   * jenis kelamin, alamat, dan nama).
   */
  nik: string | null;
  no_telepon: string | null;
  tempat_lahir: string | null;
  tanggal_lahir: string | null;
  jenis_kelamin: "L" | "P" | null;
  alamat: string | null;
  tanggal_ajuan: string;
  status: PendaftaranStatus;
  /** Alasan penolakan, null bila belum/tidak ditolak. */
  catatan: string | null;
  tanggal_verifikasi: string | null;
  berkas: BerkasPendaftaran[];
}

export type PendaftaranDetailApiResponse =
  | (ApiSuccessResponse<PendaftaranDetail> & { data: PendaftaranDetail })
  | ApiErrorResponse;

/** Respons aksi tanpa data (setujui / tolak / ubah status). */
export type PendaftaranAksiApiResponse =
  | ApiSuccessResponse<undefined>
  | ApiErrorResponse;
