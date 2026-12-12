import type { ApiErrorResponse, ApiSuccessResponse } from "./auth";

export type ModeRat = "Luring" | "Daring" | "Hybrid";
export type StatusRat = "Terjadwal" | "Berlangsung" | "Selesai" | "Dibatalkan";
export type JenisDokumenRat = "LPJ" | "Rencana Anggaran" | "LHP";
export type PeranRat = "Pengurus" | "Pengawas";

export interface DokumenRat {
  id_dokumen: number;
  jenis: JenisDokumenRat;
  nama_file: string;
  mime: "application/pdf";
  ukuran: number;
  versi: number;
  diunggah_oleh: string;
  peran_pengunggah: PeranRat;
  diunggah_pada: string;
}

export interface RiwayatRat {
  id_riwayat: number;
  jenis: "Jadwal Dibuat" | "Jadwal Diubah" | "Status Diubah" | "Dokumen Diunggah";
  pesan: string;
  pelaku: string;
  dibuat_pada: string;
}

export interface Rat {
  id_rat: number;
  id_koperasi: number;
  tahun_buku: number;
  tanggal: string;
  waktu_mulai: string;
  mode: ModeRat;
  lokasi: string | null;
  tautan: string | null;
  agenda: string[];
  status: StatusRat;
  batas_upload_dokumen: string;
  dibuat_oleh: string;
  dibuat_pada: string;
  diperbarui_pada: string;
  dokumen: DokumenRat[];
  riwayat: RiwayatRat[];
}

export interface SimpanJadwalRatPayload {
  tahun_buku: number;
  tanggal: string;
  waktu_mulai: string;
  mode: ModeRat;
  lokasi?: string | null;
  tautan?: string | null;
  agenda: string[];
  batas_upload_dokumen: string;
  lanjut_meski_ada?: boolean;
}

export interface UbahRatPayload extends Partial<SimpanJadwalRatPayload> {
  status?: StatusRat;
}

/**
 * Payload unggah dokumen RAT (R5, `multipart/form-data`).
 *
 * Kontrak produksi hanya menerima `jenis` + `file`; peran pengunggah, MIME,
 * ukuran, dan nama file ditentukan server dari sesi dan isi berkas.
 */
export interface UnggahDokumenRatPayload {
  jenis: JenisDokumenRat;
  file: File;
}

/** Respons R6 `?format=json`: signed URL privat berumur pendek. */
export interface TautanDokumenRat {
  url: string;
  expires_in: number;
  mime: string;
  nama_file: string;
}

type Sukses<T> = ApiSuccessResponse<T> & { data: T };
export type DaftarRatApiResponse = Sukses<Rat[]> | ApiErrorResponse;
export type RatApiResponse = Sukses<Rat> | ApiErrorResponse;
export type TautanDokumenRatApiResponse =
  | Sukses<TautanDokumenRat>
  | ApiErrorResponse;
