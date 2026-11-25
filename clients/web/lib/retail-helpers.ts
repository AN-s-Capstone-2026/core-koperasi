export interface BarangQueryInput {
  q?: string;
  status?: string;
  stok?: string;
  page?: number;
  limit?: number;
}

export interface RetailAccessValue {
  mode: "pengurus" | "pengelola" | "pengawas";
  unitId: number | null;
  canView: boolean;
  canManageCatalog: boolean;
  canPurchase: boolean;
  canSell: boolean;
  canReverse: boolean;
  canExportCashbook: boolean;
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

  return entries.length > 0 ? `?${entries.join("&")}` : "";
}

export function buatQueryBarang(filter: BarangQueryInput): string {
  return queryString({
    q: filter.q?.trim() || undefined,
    status: filter.status,
    stok: filter.stok,
    page: filter.page,
    limit: filter.limit,
  });
}

function normalizeSpaces(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function normalisasiKunciFaktur(input: {
  idKoperasi: number;
  idUnit: number;
  idPemasok?: number | null;
  namaPemasok?: string | null;
  nomorFaktur?: string | null;
}): string | null {
  const invoice = normalizeSpaces(input.nomorFaktur ?? "").toUpperCase();
  if (!invoice) return null;

  const supplier =
    input.idPemasok !== null && input.idPemasok !== undefined
      ? `id:${input.idPemasok}`
      : `nama:${normalizeSpaces(input.namaPemasok ?? "").toLocaleLowerCase("id-ID")}`;

  return `${input.idKoperasi}:${input.idUnit}:${supplier}:${invoice}`;
}

export function hitungPratinjauPembelian(
  items: ReadonlyArray<{
    jumlah: number;
    harga_beli_per_unit: number;
  }>,
): { subtotals: number[]; total: number } {
  const subtotals = items.map(({ jumlah, harga_beli_per_unit }) => {
    if (
      !Number.isSafeInteger(jumlah) ||
      jumlah <= 0 ||
      !Number.isSafeInteger(harga_beli_per_unit) ||
      harga_beli_per_unit <= 0
    ) {
      throw new RangeError("Jumlah dan harga beli harus integer positif.");
    }

    const subtotal = jumlah * harga_beli_per_unit;
    if (!Number.isSafeInteger(subtotal)) {
      throw new RangeError("Subtotal melewati batas aman integer JavaScript.");
    }
    return subtotal;
  });

  const total = subtotals.reduce((sum, subtotal) => {
    const next = sum + subtotal;
    if (!Number.isSafeInteger(next)) {
      throw new RangeError("Total melewati batas aman integer JavaScript.");
    }
    return next;
  }, 0);

  return { subtotals, total };
}

export function hitungPratinjauPenjualan(
  items: ReadonlyArray<{ jumlah: number; harga_jual_per_unit: number }>,
): { subtotals: number[]; totalJumlah: number; total: number } {
  const subtotals = items.map(({ jumlah, harga_jual_per_unit }) => {
    if (!Number.isSafeInteger(jumlah) || jumlah <= 0 || !Number.isSafeInteger(harga_jual_per_unit) || harga_jual_per_unit <= 0) {
      throw new RangeError("Jumlah dan harga jual harus integer positif.");
    }
    const subtotal = jumlah * harga_jual_per_unit;
    if (!Number.isSafeInteger(subtotal)) throw new RangeError("Subtotal melewati batas aman integer JavaScript.");
    return subtotal;
  });
  const totalJumlah = items.reduce((sum, item) => sum + item.jumlah, 0);
  const total = subtotals.reduce((sum, subtotal) => sum + subtotal, 0);
  if (!Number.isSafeInteger(totalJumlah) || !Number.isSafeInteger(total)) throw new RangeError("Total melewati batas aman integer JavaScript.");
  return { subtotals, totalJumlah, total };
}

export function pelangganPenjualan(
  jenis: "Anggota" | "Umum",
  anggota: { id_anggota: number; status_keanggotaan: string } | null,
): { jenis_pelanggan: "Anggota" | "Umum"; id_anggota: number | null } {
  if (jenis === "Anggota" && (!anggota || anggota.status_keanggotaan !== "Aktif")) {
    throw new Error("Pilih anggota aktif sebelum meninjau penjualan.");
  }
  return { jenis_pelanggan: jenis, id_anggota: jenis === "Anggota" ? anggota!.id_anggota : null };
}

export function aksesRetail(input: {
  mode: "pengurus" | "pengelola" | "pengawas";
  requestedUnitId: number | null;
  assignedUnitId?: number | null;
  permissions: readonly string[];
}): RetailAccessValue {
  const inScope =
    input.mode !== "pengelola" ||
    (input.requestedUnitId !== null &&
      input.requestedUnitId === input.assignedUnitId);
  const has = (permission: string) =>
    input.mode === "pengurus" || input.permissions.includes(permission);

  if (input.mode === "pengawas") {
    return {
      mode: input.mode,
      unitId: input.requestedUnitId,
      canView: has("buku_kas.view"),
      canManageCatalog: false,
      canPurchase: false,
      canSell: false,
      canReverse: false,
      canExportCashbook: false,
    };
  }

  const canView =
    inScope &&
    (has("unit_usaha.barang.view") ||
      has("unit_usaha.pembelian.view") ||
      has("unit_usaha.penjualan.view") ||
      has("buku_kas.view"));

  return {
    mode: input.mode,
    unitId: inScope ? input.requestedUnitId : null,
    canView,
    canManageCatalog: inScope && has("unit_usaha.barang.manage"),
    canPurchase: inScope && has("unit_usaha.pembelian.create"),
    canSell: inScope && has("unit_usaha.penjualan.create"),
    canReverse:
      input.mode === "pengurus" &&
      (has("unit_usaha.pembelian.reverse") ||
        has("unit_usaha.penjualan.reverse")),
    canExportCashbook:
      input.mode === "pengurus" && has("buku_kas.export"),
  };
}
