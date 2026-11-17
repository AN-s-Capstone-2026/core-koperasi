export type JenisHakIstimewa = "delegasi" | "override" | "exception" | "system";

export interface PermissionCatalogItem {
  kode_permission: string;
  modul: string;
  aksi: string;
  deskripsi: string;
}

export interface HakAksesJabatanItem {
  id_koperasi: number;
  id_jabatan: number;
  nama_jabatan: string;
  kode_permission: string;
  modul: string;
  aksi: string;
  deskripsi: string;
  tanggal_ditetapkan: string;
}

export interface HakAksesPengelolaItem {
  id_karyawan: number;
  nip: string;
  nama: string;
  kode_permission: string;
  modul: string;
  aksi: string;
  deskripsi: string;
  tanggal_ditetapkan: string;
}

export interface HakUserIstimewaItem {
  id_hak: number;
  id_user: number;
  email: string | null;
  nama_lengkap: string;
  kode_permission: string;
  modul: string;
  aksi: string;
  deskripsi: string;
  tanggal_mulai: string;
  tanggal_selesai: string | null;
  jenis: JenisHakIstimewa;
  alasan: string;
  status: string;
  id_pemberi: number;
  email_pemberi: string | null;
  created_at: string;
}

export interface CreateHakUserIstimewaPayload {
  id_user: number;
  kode_permission: string;
  tanggal_mulai: string;
  tanggal_selesai: string | null;
  jenis: JenisHakIstimewa;
  alasan: string;
}

export interface PengelolaDropdownItem {
  id_karyawan: number;
  nip: string;
  nama: string;
  posisi_fungsional: string;
  status: string;
}

export interface AdminUserDropdownItem {
  id_user: number;
  email: string | null;
  username: string | null;
  nama_lengkap: string | null;
  status: string;
}

export interface HakAksesApiError {
  success: false;
  error?: {
    code?: string;
    message?: string;
  };
  message?: string;
}

export type HakAksesResult<T> =
  | { success: true; data: T; message?: string }
  | { success: false; status: number; code?: string; message: string };
