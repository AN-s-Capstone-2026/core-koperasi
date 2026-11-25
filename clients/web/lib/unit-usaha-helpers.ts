export interface UnitTransactionAccessValue {
  mode: "pengurus" | "pengelola";
  unitId: number | null;
  canView: boolean;
  canCreate: boolean;
  canReverse: boolean;
}

/**
 * Jenis unit usaha yang sudah didukung penuh oleh modul operasional.
 * Unit lain tetap dapat dibaca (data historis) tetapi tidak boleh dibuat
 * atau diubah dari dashboard Pengurus sampai modulnya tersedia.
 */
export const JENIS_UNIT_DIDUKUNG = ["TOKO_BARANG"] as const;

export type JenisUnitDidukung = (typeof JENIS_UNIT_DIDUKUNG)[number];

export const LABEL_JENIS_UNIT: Readonly<Record<string, string>> = {
  TOKO_BARANG: "Toko / Barang",
  SIMPAN_PINJAM: "Simpan Pinjam",
  PEMASARAN: "Pemasaran",
  PRODUKSI_PENGOLAHAN: "Produksi & Pengolahan",
  JASA: "Jasa",
};

export function labelJenisUnit(kode: string): string {
  return LABEL_JENIS_UNIT[kode] ?? kode;
}

export function jenisUnitBolehDibuat(kode: string): boolean {
  return (JENIS_UNIT_DIDUKUNG as readonly string[]).includes(kode);
}

export interface UnitUsahaAccessValue {
  mode: "pengurus" | "pengelola" | "pengawas";
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canAssignPengelola: boolean;
  canReverse: boolean;
}

/**
 * Kontrak akses modul Unit Usaha per peran.
 *
 * Pengawas selalu memperoleh akses baca penuh atas seluruh unit dan ledger,
 * tanpa satu pun kemampuan tulis. Pengurus memegang kendali operasional.
 * Pengelola hanya membaca unit yang ditugaskan lewat halaman Pengelola.
 */
export function aksesUnitUsaha(input: {
  mode: "pengurus" | "pengelola" | "pengawas";
  permissions: readonly string[];
}): UnitUsahaAccessValue {
  if (input.mode === "pengurus") {
    return {
      mode: input.mode,
      canView: true,
      canCreate: true,
      canUpdate: true,
      canAssignPengelola: true,
      canReverse: true,
    };
  }

  if (input.mode === "pengawas") {
    return {
      mode: input.mode,
      canView: true,
      canCreate: false,
      canUpdate: false,
      canAssignPengelola: false,
      canReverse: false,
    };
  }

  const has = (permission: string) => input.permissions.includes(permission);

  return {
    mode: input.mode,
    canView: has("unit_usaha.transaksi.view") || has("buku_kas.view"),
    canCreate: false,
    canUpdate: false,
    canAssignPengelola: false,
    canReverse: false,
  };
}

export interface UnitUsahaQueryInput {
  q?: string;
  jenis?: string;
  status?: string;
  page?: number;
  limit?: number;
}

function queryString(
  params: Record<string, string | number | undefined>,
): string {
  const entries = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== "")
    .map(
      ([key, value]) =>
        `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`,
    );
  return entries.length ? `?${entries.join("&")}` : "";
}

export function buatQueryUnitUsaha(filter: UnitUsahaQueryInput): string {
  return queryString({
    q: filter.q?.trim() || undefined,
    jenis: filter.jenis,
    status: filter.status,
    page: filter.page,
    limit: filter.limit,
  });
}

export function aksesTransaksiUnit(input: {
  mode: "pengurus" | "pengelola";
  requestedUnitId: number | null;
  assignedUnitId?: number | null;
  permissions: readonly string[];
}): UnitTransactionAccessValue {
  const inScope =
    input.mode === "pengurus" ||
    (input.requestedUnitId !== null &&
      input.requestedUnitId === input.assignedUnitId);
  const has = (permission: string) =>
    input.mode === "pengurus" || input.permissions.includes(permission);

  return {
    mode: input.mode,
    unitId: inScope ? input.requestedUnitId : null,
    canView: inScope && has("unit_usaha.transaksi.view"),
    canCreate: inScope && has("unit_usaha.transaksi.create"),
    canReverse: input.mode === "pengurus" && has("unit_usaha.transaksi.reverse"),
  };
}

export function rekonsiliasiDanaCocok(input: {
  total_dana_koperasi: number;
  total_simpanan_anggota: { total: number };
  dana_operasional_unit_usaha: { total: number };
  eliminasi_internal: number;
}): boolean {
  return (
    input.total_dana_koperasi ===
    input.total_simpanan_anggota.total +
      input.dana_operasional_unit_usaha.total -
      input.eliminasi_internal
  );
}
