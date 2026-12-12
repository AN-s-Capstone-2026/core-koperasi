import type { ApiSuccessResponse, ApiErrorResponse } from "./auth";

/* ============================================================
 * Konfigurasi Pendaftaran (Legacy / Pengurus)
 * ============================================================ */

export type KonfigurasiStatus = "Open" | "Closed";

export interface SyaratBerkas {
  id_syarat?: number;
  nama_berkas: string;
  wajib: boolean;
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
 * Formulir Pendaftaran (Legacy / Pengurus)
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
  ukuran: number;
  mime: string;
}

export interface PendaftaranDetail {
  id_pendaftaran: number;
  nama_pendaftar: string;
  email: string | null;
  nik: string | null;
  no_telepon: string | null;
  tempat_lahir: string | null;
  tanggal_lahir: string | null;
  jenis_kelamin: "L" | "P" | null;
  alamat: string | null;
  tanggal_ajuan: string;
  status: PendaftaranStatus;
  catatan: string | null;
  tanggal_verifikasi: string | null;
  berkas: BerkasPendaftaran[];
}

export type PendaftaranDetailApiResponse =
  | (ApiSuccessResponse<PendaftaranDetail> & { data: PendaftaranDetail })
  | ApiErrorResponse;

export type PendaftaranAksiApiResponse =
  | ApiSuccessResponse<undefined>
  | ApiErrorResponse;

/* ============================================================
 * Pendaftaran Anggota & Jenis Anggota (Alur Backend Fase 8)
 * Digunakan oleh Pengguna Umum (/dashboard/pendaftaran)
 * ============================================================ */

export interface JenisAnggota {
  id_jenis_anggota: number;
  nama_jenis: string;
  deskripsi: string;
  urutan: number;
  status: "Aktif" | "Nonaktif";
}

export type JenisAnggotaApiResponse =
  | (ApiSuccessResponse<JenisAnggota[]> & { data: JenisAnggota[] })
  | ApiErrorResponse;

export type StatusPendaftaranAnggota =
  | "Draft"
  | "Submitted"
  | "In_Review"
  | "Revision"
  | "Approved"
  | "Rejected";

export interface PendaftaranAnggotaItem {
  id_pendaftaran: number;
  no_pendaftaran: string;
  nama_pendaftar: string;
  email: string | null;
  id_jenis_anggota: number;
  nama_jenis: string;
  tanggal_submit: string | null;
  status: StatusPendaftaranAnggota;
}

export interface PendaftaranAnggotaDetailDokumen {
  id_dokumen: number;
  jenis: string;
  nama_file: string;
  ukuran_byte: number;
  mime_type: string;
  status: string;
  url_preview: string;
}

/**
 * Berkas formulir dalam bentuk kontrak #7 (`berkas[]`).
 *
 * `ukuran` dalam byte dan `mime` adalah tipe MIME tersimpan; tidak ada field
 * status verifikasi di sini — status per dokumen ada pada `dokumen[]`.
 */
export interface PendaftaranAnggotaBerkas {
  id_berkas: number;
  id_syarat: number | null;
  nama_syarat: string | null;
  nama_file: string;
  ukuran: number;
  mime: string;
}

export interface PendaftaranAnggotaDetail {
  id_pendaftaran: number;
  no_pendaftaran: string;
  status: StatusPendaftaranAnggota;
  id_jenis_anggota: number;
  nama_jenis: string;
  nama_pendaftar: string;
  email: string | null;
  nik: string;
  tempat_lahir: string | null;
  tanggal_lahir: string | null;
  jenis_kelamin: string | null;
  kota: string | null;
  kecamatan: string | null;
  desa: string | null;
  rt_rw: string | null;
  no_telepon: string | null;
  /** Waktu pengajuan formulir (kontrak #7). */
  tanggal_ajuan: string | null;
  tanggal_submit: string | null;
  tanggal_verifikasi: string | null;
  /** Alasan penolakan (kontrak #7); sama nilainya dengan `catatan_pengurus`. */
  catatan: string | null;
  catatan_pengurus: string | null;
  diverifikasi_oleh: number | null;
  /** Berkas menurut kontrak #7. */
  berkas: PendaftaranAnggotaBerkas[];
  /** Dokumen formulir lengkap dengan status verifikasi (aditif). */
  dokumen: PendaftaranAnggotaDetailDokumen[];
}

export interface PendaftaranAnggotaPaginationMeta {
  page: number;
  limit: number;
  total: number;
}

export type PendaftaranAnggotaListApiResponse =
  | (ApiSuccessResponse<PendaftaranAnggotaItem[]> & {
      data: PendaftaranAnggotaItem[];
      meta?: PendaftaranAnggotaPaginationMeta;
    })
  | ApiErrorResponse;

export type PendaftaranAnggotaDetailApiResponse =
  | (ApiSuccessResponse<PendaftaranAnggotaDetail> & {
      data: PendaftaranAnggotaDetail;
    })
  | ApiErrorResponse;

export interface DraftPendaftaranData {
  id_pendaftaran: number;
  no_pendaftaran: string;
  status: StatusPendaftaranAnggota;
  id_jenis_anggota: number;
}

export type PendaftaranAnggotaCreateApiResponse =
  | (ApiSuccessResponse<DraftPendaftaranData> & { data: DraftPendaftaranData })
  | ApiErrorResponse;
