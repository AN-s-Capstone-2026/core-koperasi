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

export interface NormalizedStokBarang {
  id_barang: number;
  id_unit_usaha: number;
  kode_barang: string;
  nama_barang: string;
  kategori: string | null;
  merek: string | null;
  jenis: string | null;
  varian: string | null;
  ukuran: string | null;
  satuan: string;
  harga_jual_aktif: number | null;
  stok_saat_ini: number;
  status: "Aktif" | "Nonaktif";
  created_at: string;
  updated_at: string;
}

interface RawStokBarangRef {
  id_barang?: unknown;
  kode_barang?: unknown;
  nama_barang?: unknown;
}

interface RawStokRow {
  id_barang?: unknown;
  id_unit_usaha?: unknown;
  kode_barang?: unknown;
  nama_barang?: unknown;
  kategori?: unknown;
  merek?: unknown;
  jenis?: unknown;
  varian?: unknown;
  ukuran?: unknown;
  satuan?: unknown;
  harga_jual_aktif?: unknown;
  stok_saat_ini?: unknown;
  status?: unknown;
  created_at?: unknown;
  updated_at?: unknown;
  barang?: RawStokBarangRef | null;
}

/**
 * Menormalkan payload `GET /koperasi/:id/unit-usaha/:idUnit/stok`.
 * Backend mengembalikan `RetailStokRow` dengan objek bersarang `barang`,
 * sementara `StokTable` mengharapkan daftar datar `Barang`.
 */
export function normalisasiBarisStok(
  raw: unknown,
  fallbackUnitId = 0,
): NormalizedStokBarang[] {
  if (!Array.isArray(raw)) return [];

  const result: NormalizedStokBarang[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as RawStokRow;
    const ref = row.barang && typeof row.barang === "object" ? row.barang : null;

    const idBarang = Number(ref?.id_barang ?? row.id_barang);
    if (!Number.isInteger(idBarang) || idBarang <= 0) continue;

    const hargaRaw = row.harga_jual_aktif;
    const hargaJualAktif =
      hargaRaw === null || hargaRaw === undefined ? null : Number(hargaRaw);
    const stokSaatIni = Number(row.stok_saat_ini ?? 0);

    result.push({
      id_barang: idBarang,
      id_unit_usaha: Number(row.id_unit_usaha ?? fallbackUnitId) || fallbackUnitId,
      kode_barang: String(ref?.kode_barang ?? row.kode_barang ?? "").trim(),
      nama_barang: String(ref?.nama_barang ?? row.nama_barang ?? "").trim(),
      kategori: typeof row.kategori === "string" ? row.kategori : null,
      merek: typeof row.merek === "string" ? row.merek : null,
      jenis: typeof row.jenis === "string" ? row.jenis : null,
      varian: typeof row.varian === "string" ? row.varian : null,
      ukuran: typeof row.ukuran === "string" ? row.ukuran : null,
      satuan: String(row.satuan ?? "").trim(),
      harga_jual_aktif: Number.isFinite(hargaJualAktif) ? hargaJualAktif : null,
      stok_saat_ini: Number.isFinite(stokSaatIni) ? stokSaatIni : 0,
      status: row.status === "Nonaktif" ? "Nonaktif" : "Aktif",
      created_at: typeof row.created_at === "string" ? row.created_at : "",
      updated_at: typeof row.updated_at === "string" ? row.updated_at : "",
    });
  }
  return result;
}
