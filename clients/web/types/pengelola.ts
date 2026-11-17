import type { AnggotaDetailApiResponse, MetaPagination } from "./anggota";
import type { ApiErrorResponse, ApiSuccessResponse } from "./auth";

/**
 * Tipe untuk fitur Pengelola dan "tambah anggota / pengelola" di dashboard
 * pengurus.
 *
 * Sumber: `openapi.yaml` (`/pengelola`) dan data dictionary (tabel PENGELOLA).
 * Field bertanda USULAN belum ada di spesifikasi backend dan harus
 * disepakati dengan tim backend (lihat docs/api/07-usulan-pengelola.md).
 */

export type StatusPengelola = "Aktif" | "Nonaktif" | "Cuti" | "Resign";

/** Nilai valid `PENGELOLA.Posisi_Fungsional` menurut data dictionary. */
export const POSISI_FUNGSIONAL = [
  "Staf",
  "Supervisor",
  "Manajer",
  "Direktur",
] as const;

export interface PengelolaRingkas {
  id_karyawan: number;
  nip: string;
  nama: string;
  posisi_fungsional: string;
  id_unit_kerja: number | null;
  nama_unit: string | null;
  status: StatusPengelola;
  tanggal_masuk_kerja: string;
  /** USULAN: dipakai untuk membuat data anggota dari pengelola. */
  id_individu: number;
  /** USULAN: terisi bila individu ini juga anggota aktif koperasi. */
  id_anggota: number | null;
}

export type PengelolaListApiResponse =
  | (ApiSuccessResponse<PengelolaRingkas[]> & {
      data: PengelolaRingkas[];
      meta?: MetaPagination;
    })
  | ApiErrorResponse;

/** Body `POST /pengelola` — sama dengan `CreatePengelolaRequest` di openapi. */
export interface TambahPengelolaPayload {
  id_individu: number;
  nip: string;
  posisi_fungsional: string;
  id_unit_kerja: number | null;
  tanggal_masuk_kerja: string;
}

export type TambahPengelolaApiResponse =
  | (ApiSuccessResponse<PengelolaRingkas> & { data: PengelolaRingkas })
  | ApiErrorResponse;

/** USULAN: membuat data anggota dari individu yang sudah ada. */
export interface TambahAnggotaPayload {
  id_individu: number;
  id_jenis_anggota: number;
  id_unit_kerja: number | null;
  tanggal_masuk: string;
}

export type TambahAnggotaApiResponse = AnggotaDetailApiResponse;

/** Orang yang dipilih pengurus pada dialog (sudah punya `id_individu`). */
export interface OrangTerpilih {
  id_individu: number;
  nama: string;
}
