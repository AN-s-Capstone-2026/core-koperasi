import type { ApiErrorResponse, ApiSuccessResponse, MeResponseData } from "./auth";
import type { ModulUnitUsahaKode, StatusUnitUsaha } from "./unit-usaha";

export const PERMISSION_CODES = [
  "unit_usaha.view", "unit_usaha.manage",
  "unit_usaha.transaksi.view", "unit_usaha.transaksi.create", "unit_usaha.transaksi.reverse",
  "unit_usaha.barang.view", "unit_usaha.barang.manage",
  "unit_usaha.pembelian.view", "unit_usaha.pembelian.create", "unit_usaha.pembelian.reverse",
  "unit_usaha.penjualan.view", "unit_usaha.penjualan.create", "unit_usaha.penjualan.reverse",
  "buku_kas.view", "buku_kas.export", "pemasok.manage",
] as const;

export type PermissionCode = (typeof PERMISSION_CODES)[number];
export type PermissionGroup = "Unit" | "Transaksi" | "Barang" | "Pembelian" | "Penjualan" | "Stok" | "Buku Kas" | "Pemasok";

export interface PermissionDefinition {
  code: PermissionCode;
  resource: string;
  action: string;
  label: string;
  description: string;
  group: PermissionGroup;
}

export interface AccessTemplate {
  id_template: string;
  id_koperasi: number | null;
  code: string;
  name: string;
  description: string | null;
  source: "SYSTEM" | "CUSTOM";
  is_editable: boolean;
  is_deletable: boolean;
  permissions: PermissionCode[];
  assigned_manager_count: number;
  created_at: string;
  updated_at: string;
}

export interface CreateAccessTemplateInput {
  name: string;
  description?: string | null;
  permissions: PermissionCode[];
  duplicate_from?: string;
}

export interface UpdateAccessTemplateInput {
  name?: string;
  description?: string | null;
  permissions?: PermissionCode[];
}

export interface ManagerContext {
  id_pengelola: number;
  id_koperasi: number;
  nama_koperasi?: string;
  status: "Aktif" | "Nonaktif" | "Cuti" | "Resign";
  unit_usaha: {
    id_unit_usaha: number;
    nama_unit: string;
    jenis_label: string;
    alamat: string | null;
    status: StatusUnitUsaha;
    modul_aktif: ModulUnitUsahaKode[];
  } | null;
  access_template: Pick<AccessTemplate, "id_template" | "code" | "name" | "source"> | null;
  permissions: PermissionCode[];
}

type DataResponse<T> = (ApiSuccessResponse<T> & { data: T }) | ApiErrorResponse;
export type PermissionCatalogApiResponse = DataResponse<PermissionDefinition[]>;
export type AccessTemplateListApiResponse = DataResponse<AccessTemplate[]>;
export type AccessTemplateApiResponse = DataResponse<AccessTemplate>;
export type ManagerContextApiResponse = DataResponse<ManagerContext>;

export type PengelolaSessionUser = MeResponseData;
