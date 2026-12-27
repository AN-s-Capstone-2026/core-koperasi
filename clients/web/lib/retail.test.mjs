import assert from "node:assert/strict";
import test from "node:test";

import {
  aksesRetail,
  buatQueryBarang,
  hitungPratinjauPenjualan,
  hitungPratinjauPembelian,
  normalisasiBarisStok,
  pelangganPenjualan,
  normalisasiKunciFaktur,
} from "./retail-helpers.ts";

test("hitungPratinjauPenjualan returns line totals, quantity, and grand total", () => {
  assert.deepEqual(
    hitungPratinjauPenjualan([
      { jumlah: 2, harga_jual_per_unit: 3_500 },
      { jumlah: 3, harga_jual_per_unit: 5_000 },
    ]),
    { subtotals: [7_000, 15_000], totalJumlah: 5, total: 22_000 },
  );
});

test("pelangganPenjualan requires an active member only for member sales", () => {
  assert.deepEqual(pelangganPenjualan("Umum", null), {
    jenis_pelanggan: "Umum",
    id_anggota: null,
  });
  assert.deepEqual(
    pelangganPenjualan("Anggota", { id_anggota: 7, status_keanggotaan: "Aktif" }),
    { jenis_pelanggan: "Anggota", id_anggota: 7 },
  );
  assert.throws(
    () => pelangganPenjualan("Anggota", null),
    /Pilih anggota aktif/,
  );
  assert.throws(
    () => pelangganPenjualan("Anggota", { id_anggota: 8, status_keanggotaan: "Keluar" }),
    /Pilih anggota aktif/,
  );
});

test("buatQueryBarang trims and encodes filters while omitting empty values", () => {
  assert.equal(
    buatQueryBarang({
      q: "  mi instan  ",
      status: "Aktif",
      stok: "",
      page: 2,
      limit: 20,
    }),
    "?q=mi%20instan&status=Aktif&page=2&limit=20",
  );
});

test("normalisasiKunciFaktur is stable across casing and whitespace", () => {
  assert.equal(
    normalisasiKunciFaktur({
      idKoperasi: 1,
      idUnit: 4,
      namaPemasok: "  Toko   Grosir Makmur ",
      nomorFaktur: " inv-442 ",
    }),
    "1:4:nama:toko grosir makmur:INV-442",
  );

  assert.equal(
    normalisasiKunciFaktur({
      idKoperasi: 1,
      idUnit: 4,
      idPemasok: 9,
      namaPemasok: "Nama yang dapat berubah",
      nomorFaktur: "INV-442",
    }),
    "1:4:id:9:INV-442",
  );

  assert.equal(
    normalisasiKunciFaktur({
      idKoperasi: 1,
      idUnit: 4,
      namaPemasok: "Toko Grosir Makmur",
      nomorFaktur: "   ",
    }),
    null,
  );
});

test("hitungPratinjauPembelian returns integer item subtotals and total", () => {
  assert.deepEqual(
    hitungPratinjauPembelian([
      { jumlah: 50, harga_beli_per_unit: 3_000 },
      { jumlah: 20, harga_beli_per_unit: 5_000 },
    ]),
    {
      subtotals: [150_000, 100_000],
      total: 250_000,
    },
  );
});

test("hitungPratinjauPembelian rejects fractional, non-positive, and unsafe values", () => {
  assert.throws(
    () =>
      hitungPratinjauPembelian([
        { jumlah: 1.5, harga_beli_per_unit: 3_000 },
      ]),
    /integer positif/,
  );
  assert.throws(
    () =>
      hitungPratinjauPembelian([
        { jumlah: 1, harga_beli_per_unit: 0 },
      ]),
    /integer positif/,
  );
  assert.throws(
    () =>
      hitungPratinjauPembelian([
        { jumlah: Number.MAX_SAFE_INTEGER, harga_beli_per_unit: 2 },
      ]),
    /batas aman/,
  );
});

test("aksesRetail confines Pengelola to the assigned unit and delegated permissions", () => {
  assert.deepEqual(
    aksesRetail({
      mode: "pengelola",
      requestedUnitId: 4,
      assignedUnitId: 4,
      permissions: [
        "unit_usaha.barang.view",
        "unit_usaha.pembelian.create",
        "unit_usaha.penjualan.create",
      ],
    }),
    {
      mode: "pengelola",
      unitId: 4,
      canView: true,
      canManageCatalog: false,
      canPurchase: true,
      canSell: true,
      canReverse: false,
      canExportCashbook: false,
    },
  );

  assert.equal(
    aksesRetail({
      mode: "pengelola",
      requestedUnitId: 5,
      assignedUnitId: 4,
      permissions: ["unit_usaha.barang.view"],
    }).canView,
    false,
  );
});

test("aksesRetail keeps Pengawas read-only without cashbook export", () => {
  assert.deepEqual(
    aksesRetail({
      mode: "pengawas",
      requestedUnitId: null,
      permissions: ["buku_kas.view", "buku_kas.export"],
    }),
    {
      mode: "pengawas",
      unitId: null,
      canView: true,
      canManageCatalog: false,
      canPurchase: false,
      canSell: false,
      canReverse: false,
      canExportCashbook: false,
    },
  );
});

test("normalisasiBarisStok flattens nested RetailStokRow payloads and preserves flat rows", () => {
  const rows = normalisasiBarisStok(
    [
      {
        barang: { id_barang: 12, kode_barang: "BRG-012", nama_barang: "Beras 5kg" },
        satuan: "karung",
        stok_saat_ini: 25,
        harga_jual_aktif: 68_000,
        status: "Tersedia",
      },
      {
        id_barang: 15,
        kode_barang: "BRG-015",
        nama_barang: "Minyak 1L",
        satuan: "botol",
        stok_saat_ini: 0,
        harga_jual_aktif: null,
        status: "Nonaktif",
      },
      { satuan: "pcs" },
    ],
    4,
  );
  assert.deepEqual(
    rows.map((r) => ({ id_barang: r.id_barang, kode_barang: r.kode_barang, nama_barang: r.nama_barang, stok_saat_ini: r.stok_saat_ini })),
    [
      { id_barang: 12, kode_barang: "BRG-012", nama_barang: "Beras 5kg", stok_saat_ini: 25 },
      { id_barang: 15, kode_barang: "BRG-015", nama_barang: "Minyak 1L", stok_saat_ini: 0 },
    ],
  );
});
