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

export interface UnggahDokumenRatPayload {
  jenis: JenisDokumenRat;
  nama_file: string;
  mime: "application/pdf";
  ukuran: number;
  peran_pengunggah: PeranRat;
}

type Sukses<T> = ApiSuccessResponse<T> & { data: T };
export type DaftarRatApiResponse = Sukses<Rat[]> | ApiErrorResponse;
export type RatApiResponse = Sukses<Rat> | ApiErrorResponse;
