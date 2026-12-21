// Kode permission mengikuti katalog backend (`permission` di scripts/09 dan
// seed template di scripts/10): `unit_usaha.*`, `buku_kas.*`, `pemasok.manage`.
// Daftar lama `unit.*`/`supplier.*` tidak pernah dikenal backend sehingga
// navigation/guard pengelola selalu gagal ketika menerima payload nyata.
export const PERMISSION_CODES = [
  "unit_usaha.view", "unit_usaha.manage",
  "unit_usaha.transaksi.view", "unit_usaha.transaksi.create", "unit_usaha.transaksi.reverse",
  "unit_usaha.barang.view", "unit_usaha.barang.manage",
  "unit_usaha.pembelian.view", "unit_usaha.pembelian.create", "unit_usaha.pembelian.reverse",
  "unit_usaha.penjualan.view", "unit_usaha.penjualan.create", "unit_usaha.penjualan.reverse",
  "buku_kas.view", "buku_kas.export", "pemasok.manage",
] as const;
export type PermissionCode = (typeof PERMISSION_CODES)[number];

// Preset mengikuti seed `system:petugas-operasional` dan
// `system:administrasi-unit` pada scripts/10-unit-usaha-retail.sql.
export const PETUGAS_OPERASIONAL_PERMISSIONS: PermissionCode[] = [
  "unit_usaha.view", "unit_usaha.transaksi.view", "unit_usaha.transaksi.create", "buku_kas.view",
];

export const ADMINISTRASI_UNIT_PERMISSIONS: PermissionCode[] = [
  "unit_usaha.view", "unit_usaha.barang.view", "unit_usaha.barang.manage",
  "unit_usaha.pembelian.view", "pemasok.manage",
];

const KNOWN = new Set<string>(PERMISSION_CODES);

export function isPermissionCode(value: string): value is PermissionCode {
  return KNOWN.has(value);
}

export interface NormalizedPermissionDefinition {
  code: PermissionCode;
  resource: string;
  action: string;
  label: string;
  description: string;
  group: string;
}

interface RawPermissionItem {
  code?: unknown;
  modul?: unknown;
  aksi?: unknown;
  resource?: unknown;
  action?: unknown;
  label?: unknown;
  group?: unknown;
  description?: unknown;
}

interface RawPermissionModule {
  modul?: unknown;
  label?: unknown;
  permissions?: unknown;
}

function asNonEmptyString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Menormalkan payload `GET /permissions/pengelola` ke daftar datar `PermissionDefinition[]`.
 * Backend mengembalikan katalog terkelompok per modul (`AccessPermissionModule[]`),
 * sementara komponen form template mengharapkan daftar datar ber-`code` unik.
 */
export function normalisasiKatalogPermissionPengelola(
  raw: unknown,
): NormalizedPermissionDefinition[] {
  if (!Array.isArray(raw)) return [];

  const seen = new Set<string>();
  const result: NormalizedPermissionDefinition[] = [];

  const pushItem = (
    item: RawPermissionItem,
    fallbackModule = "",
    fallbackGroup = "",
  ) => {
    const code = asNonEmptyString(item.code);
    if (!code || !isPermissionCode(code) || seen.has(code)) return;
    seen.add(code);

    const resource =
      asNonEmptyString(item.resource) ||
      asNonEmptyString(item.modul) ||
      fallbackModule;
    const action = asNonEmptyString(item.action) || asNonEmptyString(item.aksi);
    const label = asNonEmptyString(item.label) || code;
    const description = asNonEmptyString(item.description);
    const group =
      asNonEmptyString(item.group) ||
      fallbackGroup ||
      fallbackModule ||
      "Lainnya";

    result.push({ code, resource, action, label, description, group });
  };

  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const mod = entry as RawPermissionModule;
    if (Array.isArray(mod.permissions)) {
      const modName = asNonEmptyString(mod.modul);
      const modLabel = asNonEmptyString(mod.label) || modName;
      for (const perm of mod.permissions) {
        if (perm && typeof perm === "object") {
          pushItem(perm as RawPermissionItem, modName, modLabel);
        }
      }
      continue;
    }
    pushItem(entry as RawPermissionItem);
  }

  return result;
}

export function hasPermission(permissions: readonly string[], required: string): boolean {
  return isPermissionCode(required) && permissions.includes(required);
}

export function diffPermissions(current: readonly PermissionCode[], next: readonly PermissionCode[]) {
  const before = new Set(current);
  const after = new Set(next);
  return {
    added: next.filter((code) => !before.has(code)),
    removed: current.filter((code) => !after.has(code)),
    unchanged: current.filter((code) => after.has(code)),
  };
}

export function validateTemplateInput(input: { name: string; permissions: readonly PermissionCode[] }) {
  const errors: { name?: string; permissions?: string } = {};
  const name = input.name.trim();
  if (name.length < 3) errors.name = "Nama template minimal 3 karakter.";
  else if (name.length > 80) errors.name = "Nama template maksimal 80 karakter.";
  if (input.permissions.length === 0) errors.permissions = "Pilih minimal satu hak akses.";
  else if (new Set(input.permissions).size !== input.permissions.length) errors.permissions = "Hak akses tidak boleh duplikat.";
  else if (input.permissions.some((code) => !isPermissionCode(code))) errors.permissions = "Terdapat hak akses yang tidak dikenal.";
  return errors;
}

export interface PengelolaNavItem {
  id: string;
  label: string;
  href: string;
  permission: PermissionCode;
  module: string | null;
}

export const PENGELOLA_NAV: PengelolaNavItem[] = [
  { id: "dashboard", label: "Unit Saya", href: "/dashboard/pengelola", permission: "unit_usaha.view", module: null },
  { id: "transaksi", label: "Transaksi Unit", href: "/dashboard/pengelola/transaksi", permission: "unit_usaha.transaksi.view", module: "BUKU_KAS" },
  { id: "barang", label: "Barang", href: "/dashboard/pengelola/barang", permission: "unit_usaha.barang.view", module: "KATALOG_BARANG" },
  { id: "pembelian", label: "Pembelian", href: "/dashboard/pengelola/pembelian", permission: "unit_usaha.pembelian.view", module: "PEMBELIAN" },
  { id: "penjualan", label: "Penjualan", href: "/dashboard/pengelola/penjualan", permission: "unit_usaha.penjualan.view", module: "PENJUALAN" },
  { id: "stok", label: "Stok", href: "/dashboard/pengelola/stok", permission: "unit_usaha.barang.view", module: "INVENTARIS" },
  { id: "buku-kas", label: "Buku Kas", href: "/dashboard/pengelola/buku-kas", permission: "buku_kas.view", module: "BUKU_KAS" },
  { id: "pemasok", label: "Pemasok", href: "/dashboard/pengelola/pemasok", permission: "pemasok.manage", module: "PEMBELIAN" },
];

export function buildPengelolaNavigation(permissions: readonly string[], modules: readonly string[]) {
  return PENGELOLA_NAV.filter((item) => hasPermission(permissions, item.permission))
    .filter((item) => item.module === null || modules.includes(item.module));
}
