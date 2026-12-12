import assert from "node:assert/strict";
import test from "node:test";

import {
  aksesTransaksiUnit,
  aksesUnitUsaha,
  buatQueryUnitUsaha,
  jenisUnitBolehDibuat,
  rekonsiliasiDanaCocok,
} from "./unit-usaha-helpers.ts";

test("buatQueryUnitUsaha omits empty values and encodes search text", () => {
  assert.equal(
    buatQueryUnitUsaha({ q: " toko baru ", status: "", page: 2, limit: 20 }),
    "?q=toko%20baru&page=2&limit=20",
  );
});

test("aksesTransaksiUnit confines pengelola to assigned unit and permissions", () => {
  const access = aksesTransaksiUnit({
    mode: "pengelola",
    requestedUnitId: 5,
    assignedUnitId: 5,
    permissions: ["unit_usaha.transaksi.view", "unit_usaha.transaksi.create"],
  });

  assert.deepEqual(access, {
    mode: "pengelola",
    unitId: 5,
    canView: true,
    canCreate: true,
    canReverse: false,
  });

  assert.equal(
    aksesTransaksiUnit({
      mode: "pengelola",
      requestedUnitId: 4,
      assignedUnitId: 5,
      permissions: ["unit_usaha.transaksi.view"],
    }).canView,
    false,
  );
});

test("hanya unit Toko / Barang yang boleh dibuat Pengurus", () => {
  assert.equal(jenisUnitBolehDibuat("TOKO_BARANG"), true);
  for (const kode of [
    "SIMPAN_PINJAM",
    "PEMASARAN",
    "PRODUKSI_PENGOLAHAN",
    "JASA",
  ]) {
    assert.equal(jenisUnitBolehDibuat(kode), false);
  }
});

test("Pengawas mendapat akses baca penuh tanpa satupun aksi tulis", () => {
  const pengawas = aksesUnitUsaha({ mode: "pengawas", permissions: [] });

  assert.deepEqual(pengawas, {
    mode: "pengawas",
    canView: true,
    canCreate: false,
    canUpdate: false,
    canAssignPengelola: false,
    canReverse: false,
  });

  const pengurus = aksesUnitUsaha({ mode: "pengurus", permissions: [] });
  assert.equal(pengurus.canView, true);
  assert.equal(pengurus.canCreate, true);
  assert.equal(pengurus.canReverse, true);

  const pengelola = aksesUnitUsaha({
    mode: "pengelola",
    permissions: ["unit_usaha.transaksi.view"],
  });
  assert.equal(pengelola.canView, true);
  assert.equal(pengelola.canCreate, false);
  assert.equal(pengelola.canUpdate, false);
});

test("rekonsiliasiDanaCocok checks the server headline without replacing it", () => {
  assert.equal(
    rekonsiliasiDanaCocok({
      total_dana_koperasi: 65_000_000,
      total_simpanan_anggota: { total: 50_000_000 },
      dana_operasional_unit_usaha: { total: 20_000_000 },
      eliminasi_internal: 5_000_000,
    }),
    true,
  );
});
