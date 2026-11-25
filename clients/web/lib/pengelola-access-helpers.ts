export const PERMISSION_CODES = [
  "unit.view", "unit.transaction.view", "unit.transaction.create", "unit.transaction.reverse",
  "unit.item.view", "unit.item.create", "unit.item.update", "unit.purchase.view",
  "unit.purchase.create", "unit.purchase.reverse", "unit.sale.view", "unit.sale.create",
  "unit.sale.reverse", "unit.stock.view", "unit.cashbook.view", "unit.cashbook.export",
  "supplier.view", "supplier.create", "supplier.update",
] as const;
export type PermissionCode = (typeof PERMISSION_CODES)[number];

export const PETUGAS_OPERASIONAL_PERMISSIONS: PermissionCode[] = [
  "unit.view", "unit.transaction.view", "unit.transaction.create", "unit.item.view",
  "unit.purchase.view", "unit.purchase.create", "unit.sale.view", "unit.sale.create",
  "unit.stock.view", "unit.cashbook.view",
];

export const ADMINISTRASI_UNIT_PERMISSIONS: PermissionCode[] = [
  "unit.view", "unit.transaction.view", "unit.item.view", "unit.item.create", "unit.item.update",
  "unit.purchase.view", "unit.purchase.create", "unit.sale.view", "unit.stock.view",
  "unit.cashbook.view", "supplier.view", "supplier.create", "supplier.update",
];

const KNOWN = new Set<string>(PERMISSION_CODES);

export function isPermissionCode(value: string): value is PermissionCode {
  return KNOWN.has(value);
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
  { id: "dashboard", label: "Unit Saya", href: "/dashboard/pengelola", permission: "unit.view", module: null },
  { id: "transaksi", label: "Transaksi Unit", href: "/dashboard/pengelola/transaksi", permission: "unit.transaction.view", module: "BUKU_KAS" },
  { id: "barang", label: "Barang", href: "/dashboard/pengelola/barang", permission: "unit.item.view", module: "KATALOG_BARANG" },
  { id: "pembelian", label: "Pembelian", href: "/dashboard/pengelola/pembelian", permission: "unit.purchase.view", module: "PEMBELIAN" },
  { id: "penjualan", label: "Penjualan", href: "/dashboard/pengelola/penjualan", permission: "unit.sale.view", module: "PENJUALAN" },
  { id: "stok", label: "Stok", href: "/dashboard/pengelola/stok", permission: "unit.stock.view", module: "INVENTARIS" },
  { id: "buku-kas", label: "Buku Kas", href: "/dashboard/pengelola/buku-kas", permission: "unit.cashbook.view", module: "BUKU_KAS" },
  { id: "pemasok", label: "Pemasok", href: "/dashboard/pengelola/pemasok", permission: "supplier.view", module: "PEMBELIAN" },
];

export function buildPengelolaNavigation(permissions: readonly string[], modules: readonly string[]) {
  return PENGELOLA_NAV.filter((item) => hasPermission(permissions, item.permission))
    .filter((item) => item.module === null || modules.includes(item.module));
}
