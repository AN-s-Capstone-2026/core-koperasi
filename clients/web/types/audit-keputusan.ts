export interface AuditLogItem {
  id_log: number;
  id_user: number | null;
  email: string | null;
  aksi: string;
  entitas: string;
  id_entitas: string | null;
  status: string;
  ip_address: string | null;
  keterangan: string | null;
  timestamp: string;
}

export interface AuditLogDetailItem extends AuditLogItem {
  data_lama: unknown;
  data_baru: unknown;
  user_agent: string | null;
}

export interface AnggotaHistoryItem {
  tipe: "audit" | "keputusan" | string;
  aksi: string;
  timestamp: string;
  data_lama?: unknown;
  data_baru?: unknown;
  keterangan?: string | null;
}

export interface PendaftaranRiwayatItem {
  id_log: number;
  id_user: number | null;
  aksi: string;
  data_lama?: unknown;
  data_baru?: unknown;
  status: string;
  keterangan: string | null;
  timestamp: string;
}

export interface AuditLogFilterParams {
  id_user?: number;
  entitas?: string;
  aksi?: string;
  tanggal_dari?: string;
  tanggal_sampai?: string;
  page?: number;
  limit?: number;
}

export interface AuditPaginationMeta {
  page: number;
  limit: number;
  total: number;
}

export type AuditKeputusanResult<T> =
  | { success: true; data: T; meta?: AuditPaginationMeta; message?: string }
  | { success: false; status: number; code?: string; message: string };
