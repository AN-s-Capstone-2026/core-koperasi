export interface JabatanKatalogItem {
  id_jabatan: number;
  nama_jabatan: string;
  tingkat: number;
  deskripsi: string | null;
}

export interface StrukturalOrganisasiItem {
  id_jabatan: number;
  nama_jabatan: string;
  urutan: number | null;
  status: "Aktif" | "Nonaktif" | string;
}

export interface CreateStrukturalPayload {
  id_jabatan: number;
  urutan?: number | null;
}

export interface UpdateStrukturalPayload {
  urutan?: number | null;
  status?: "Aktif" | "Nonaktif";
}

export interface JabatanAnggotaRecord {
  id_anggota: number;
  id_jabatan: number;
  nama_jabatan: string;
  nama_lengkap: string;
  periode_mulai: string;
  periode_selesai: string | null;
  no_sk: string;
  status: "Aktif" | "Selesai" | "Dibatalkan" | string;
  status_ratifikasi: string | null;
}

export interface CreateJabatanAnggotaPayload {
  id_anggota: number;
  id_jabatan: number;
  periode_mulai: string;
  periode_selesai: string | null;
  no_sk: string;
  tanggal_sk: string;
}

export interface UpdateJabatanAnggotaPayload {
  periode_mulai?: string;
  periode_selesai?: string | null;
  no_sk?: string;
  tanggal_sk?: string;
  status?: "Aktif" | "Selesai" | "Dibatalkan";
}

export interface AnggotaDropdownItem {
  id_anggota: number;
  no_anggota: string;
  nama: string;
  nik: string;
  nama_jenis: string;
  nama_unit: string | null;
  status_keanggotaan: string;
}

export interface JenisAnggotaItem {
  id_jenis_anggota: number;
  nama_jenis: string;
  deskripsi: string | null;
  urutan: number;
  status: "Aktif" | "Nonaktif" | string;
}

export interface JenisAnggotaDetailItem extends JenisAnggotaItem {
  jumlah_anggota: number;
}

export interface CreateJenisAnggotaPayload {
  nama_jenis: string;
  deskripsi: string | null;
  urutan: number;
}

export interface UpdateJenisAnggotaPayload {
  nama_jenis?: string;
  deskripsi?: string | null;
  urutan?: number;
  status?: "Aktif" | "Nonaktif";
}

export interface UnitKerjaItem {
  id_unit_kerja: number;
  nama_unit: string;
  jenis: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
}

export type OrganisasiResult<T> =
  | { success: true; data: T; meta?: PaginationMeta; message?: string }
  | { success: false; status: number; code?: string; message: string };
