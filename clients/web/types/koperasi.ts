import type { ApiSuccessResponse, ApiErrorResponse } from "./auth";

export interface KoperasiPengurus {
  jabatan: string;
  nama: string;
  periode: string;
}

export interface KoperasiPengawas {
  jabatan: string;
  nama: string;
  periode: string;
}

export interface DataKeanggotaanKoperasi {
  keanggotaan: {
    no_anggota: string;
    tanggal_masuk: string;
    status_keanggotaan: "Aktif" | "Calon" | "Tidak Aktif";
    jenis_anggota: string;
    unit_kerja: string;
  };
  koperasi: {
    id_koperasi: number;
    nama_koperasi: string;
    bentuk: "Primer" | "Sekunder";
    nomor_induk_koperasi: string;
    no_badan_hukum: string;
    tanggal_pendirian: string;
    status: "Aktif" | "Tidak Aktif";
    npwp: string;
    alamat_lengkap: string;
    email: string;
    nomor_telpon: string;
    total_anggota: number;
    total_unit_cabang: number;
  };
  pengurus: KoperasiPengurus[];
  pengawas: KoperasiPengawas[];
}

// Data koperasi publik dari GET /koperasi
export interface KoperasiPublicData {
  id_koperasi: number;
  nama_koperasi: string;
  bentuk: string;
  jenis: string;
  nomor_induk_koperasi: string;
  no_badan_hukum: string;
  tanggal_pendirian: string;
  kota?: string | null;
  kecamatan?: string | null;
  desa?: string | null;
  rt_rw?: string | null;
  nomor_telpon: string;
  email: string;
  status: string;
  koordinat_x?: number | null;
  koordinat_y?: number | null;
}

/** Payload untuk PATCH /koperasi (field non-sensitif yang diizinkan). */
export interface UpdateKoperasiPayload {
  nama_koperasi?: string;
  jenis?: string;
  kota?: string;
  kecamatan?: string;
  desa?: string;
  rt_rw?: string;
  nomor_telpon?: string;
  email?: string;
  koordinat_x?: number;
  koordinat_y?: number;
}

export type KoperasiApiResponse =
  | (ApiSuccessResponse<KoperasiPublicData> & { data: KoperasiPublicData })
  | ApiErrorResponse;

// Data keanggotaan user sendiri dari GET /me/anggota (T-944)
export interface MeAnggotaData {
  id_anggota: number;
  no_anggota: string;
  nama_jenis: string;
  tanggal_masuk: string;
  status_keanggotaan: string;
  status_ratifikasi?: string | null;
  unit_kerja?: string | null;
}

export type MeAnggotaApiResponse =
  | (ApiSuccessResponse<MeAnggotaData | null> & { data?: MeAnggotaData | null })
  | ApiErrorResponse;

// Item jabatan anggota publik dari GET /jabatan-anggota
export interface JabatanAnggotaItem {
  id_anggota: number;
  id_jabatan: number;
  nama_jabatan: string;
  nama_lengkap: string;
  periode_mulai: string;
  periode_selesai?: string | null;
  no_sk?: string;
  status: string;
  status_ratifikasi?: string | null;
}

export type JabatanAnggotaApiResponse =
  | (ApiSuccessResponse<{
      data: JabatanAnggotaItem[];
      meta?: { page: number; limit: number; total: number };
    }> & {
      data: {
        data: JabatanAnggotaItem[];
        meta?: { page: number; limit: number; total: number };
      };
    })
  | ApiErrorResponse;

// Struktur organisasi dari GET /struktural
export interface StrukturalItem {
  id_jabatan: number;
  nama_jabatan: string;
  urutan?: number | null;
  status: string;
}

export type StrukturalApiResponse =
  | (ApiSuccessResponse<StrukturalItem[]> & { data: StrukturalItem[] })
  | ApiErrorResponse;
