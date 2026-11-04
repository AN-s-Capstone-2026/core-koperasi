import type { ApiSuccessResponse, ApiErrorResponse } from "./auth";

export type DokumenJenis =
  | "KTP"
  | "KK"
  | "Pas_Foto"
  | "Surat_Kerja"
  | "Slip_Gaji"
  | "NPWP"
  | "Lainnya";

export type DokumenTujuan = "profil" | "pendaftaran" | "akses_layanan";

export type DokumenStatus = "Pending" | "Diterima" | "Ditolak";

export interface DokumenItem {
  id_dokumen: number;
  jenis: DokumenJenis;
  status: DokumenStatus;
  status_aktif: boolean;
  url_preview?: string;
  catatan_verifikasi?: string | null;
  tanggal_verifikasi?: string | null;
  created_at: string;
  nama_file?: string;
  ukuran_byte?: number;
  mime_type?: string;
}

export interface DokumenUploadPayload {
  file: File;
  jenis: DokumenJenis;
  tujuan: DokumenTujuan;
  idPendaftaran?: number;
}

export interface DokumenUploadResponseData {
  id_dokumen: number;
  jenis: DokumenJenis;
  status: DokumenStatus;
  url_preview: string;
}

export type DokumenListApiResponse =
  | (ApiSuccessResponse<DokumenItem[]> & { data: DokumenItem[] })
  | ApiErrorResponse;

export type DokumenUploadApiResponse =
  | (ApiSuccessResponse<DokumenUploadResponseData> & {
      data: DokumenUploadResponseData;
    })
  | ApiErrorResponse;

export type DokumenDetailApiResponse =
  | (ApiSuccessResponse<DokumenItem> & { data: DokumenItem })
  | ApiErrorResponse;

export type DokumenAksiApiResponse =
  | ApiSuccessResponse<undefined>
  | ApiErrorResponse;

