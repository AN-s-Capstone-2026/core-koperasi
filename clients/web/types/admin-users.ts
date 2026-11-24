export type StatusAkunUser = "Aktif" | "Nonaktif" | "Locked" | "Pending";

export interface AdminUserListItem {
  id_user: number;
  email: string | null;
  username: string | null;
  nama_lengkap: string | null;
  status: StatusAkunUser | string;
  email_terverifikasi: boolean;
  created_at: string;
}

export interface AdminUserDetail extends AdminUserListItem {
  id_individu: number | null;
  nik: string | null;
  kota: string | null;
  no_telepon: string[];
  jabatan: string[];
  updated_at: string;
}

export interface AdminUsersPaginationMeta {
  page: number;
  limit: number;
  total: number;
}

export interface FilterAdminUsers {
  status?: StatusAkunUser | "";
  search?: string;
  page?: number;
  limit?: number;
}

export type AdminUserResult<T> =
  | {
      success: true;
      data: T;
      meta?: AdminUsersPaginationMeta;
      message?: string;
    }
  | {
      success: false;
      status: number;
      code?: string;
      message: string;
    };
