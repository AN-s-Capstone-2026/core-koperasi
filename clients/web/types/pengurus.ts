import type { ApiSuccessResponse, ApiErrorResponse, MeResponseData } from "./auth";

/**
 * Status jabatan pengurus.
 *
 * Draft kontrak (plan.md §2) menyebut `"Aktif" | "Nonaktif"`, sedangkan enum
 * sebenarnya di DB (`jabatan_anggota.status`) adalah
 * `Aktif | Selesai | Dibatalkan`. Union di bawah menggabungkan keduanya agar
 * nilai apa pun yang dikirim backend tetap ter-render aman; penentuan badge
 * dilakukan secara defensif di UI (`status === "Aktif"` → emerald, selain itu
 * → slate).
 */
export type PengurusStatus = "Aktif" | "Nonaktif" | "Selesai" | "Dibatalkan";

/** Ringkasan koperasi yang menempel pada entri pengurus. */
export interface PengurusKoperasiRingkas {
  nama_koperasi: string;
}

/**
 * Satu entri jabatan pengurus. Karena satu user bisa menjadi pengurus di
 * banyak koperasi, data yang diharapkan berupa daftar (satu entri per jabatan
 * per koperasi) — bukan objek tunggal.
 */
export interface PengurusRingkas {
  jabatan: string;
  periode_mulai: string; // DATE (ISO) — mis. "2026-01-15"
  periode_selesai: string | null; // null = masih menjabat
  status: PengurusStatus;
  koperasi: PengurusKoperasiRingkas;
  /**
   * Wajib untuk fitur pengurus (konfigurasi & verifikasi pendaftaran) karena
   * seluruh endpoint di-scope per koperasi. Lihat
   * `docs/api/02-pengurus-endpoints.md` §1. Entri tanpa field ini tetap
   * dirender, tetapi tidak bisa membuka menu pendaftaran.
   */
  id_koperasi?: number;
  id_jabatan?: number;
}

export type PengurusData = PengurusRingkas[];

export type PengurusApiResponse =
  | (ApiSuccessResponse<PengurusData> & { data: PengurusData })
  | ApiErrorResponse;

/**
 * Bentuk user sesi yang dipakai halaman pengurus.
 *
 * `GET /me` saat ini belum mengembalikan `nama` (lihat
 * docs/api/02-pengurus-endpoints.md §4). Field nama ditambahkan sebagai
 * opsional di sini agar halaman bisa membacanya begitu backend menyediakannya,
 * tanpa perlu mengubah `types/auth.ts` yang sudah ada.
 */
export type PengurusSessionUser = MeResponseData & {
  nama?: string | null;
  nama_depan?: string | null;
  nama_belakang?: string | null;
  is_pengurus?: boolean;
};
