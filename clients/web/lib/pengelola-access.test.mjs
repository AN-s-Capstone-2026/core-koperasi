import assert from "node:assert/strict";
import test from "node:test";

import {
  ADMINISTRASI_UNIT_PERMISSIONS,
  PETUGAS_OPERASIONAL_PERMISSIONS,
  buildPengelolaNavigation,
  diffPermissions,
  hasPermission,
  normalisasiKatalogPermissionPengelola,
  validateTemplateInput,
} from "./pengelola-access-helpers.ts";

test("hasPermission matches an exact permission and fails closed", () => {
  assert.equal(hasPermission(["unit_usaha.penjualan.view"], "unit_usaha.penjualan.view"), true);
  assert.equal(hasPermission(["unit_usaha.penjualan.view"], "unit_usaha.penjualan.create"), false);
  assert.equal(hasPermission(["unit_usaha.penjualan.view", "future.unknown"], "future.unknown"), false);
});

test("system templates expose the approved capabilities", () => {
  // Preset mengikuti seed scripts/10-unit-usaha-retail.sql.
  assert.equal(PETUGAS_OPERASIONAL_PERMISSIONS.includes("buku_kas.view"), true);
  assert.equal(PETUGAS_OPERASIONAL_PERMISSIONS.includes("pemasok.manage"), false);
  assert.equal(ADMINISTRASI_UNIT_PERMISSIONS.includes("pemasok.manage"), true);
  assert.equal(ADMINISTRASI_UNIT_PERMISSIONS.includes("unit_usaha.transaksi.create"), false);
  assert.equal(
    ADMINISTRASI_UNIT_PERMISSIONS.some((code) => code.endsWith(".reverse")),
    false,
  );
});

test("permission codes match the backend catalog", async () => {
  const { PERMISSION_CODES } = await import("./pengelola-access-helpers.ts");
  for (const code of PERMISSION_CODES) {
    assert.match(code, /^(unit_usaha\.|buku_kas\.|pemasok\.)/, `kode ${code} tidak ada di katalog backend`);
  }
  assert.equal(PERMISSION_CODES.includes("unit.view"), false);
  assert.equal(PERMISSION_CODES.includes("supplier.view"), false);
});

test("navigation requires both permission and active module", () => {
  const items = buildPengelolaNavigation(
    ["unit_usaha.view", "unit_usaha.barang.view", "unit_usaha.penjualan.view"],
    ["KATALOG_BARANG"],
  );
  assert.deepEqual(items.map((item) => item.id), ["dashboard", "barang"]);
});

test("diffPermissions reports deterministic changes", () => {
  assert.deepEqual(
    diffPermissions(
      ["unit_usaha.view", "unit_usaha.penjualan.view"],
      ["unit_usaha.view", "unit_usaha.penjualan.create"],
    ),
    {
      added: ["unit_usaha.penjualan.create"],
      removed: ["unit_usaha.penjualan.view"],
      unchanged: ["unit_usaha.view"],
    },
  );
});

test("validateTemplateInput rejects invalid templates", () => {
  assert.deepEqual(validateTemplateInput({ name: " ", permissions: [] }), {
    name: "Nama template minimal 3 karakter.",
    permissions: "Pilih minimal satu hak akses.",
  });
  assert.equal(
    validateTemplateInput({ name: "Kasir khusus", permissions: ["unit_usaha.view", "unit_usaha.view"] }).permissions,
    "Hak akses tidak boleh duplikat.",
  );
});

test("normalisasiKatalogPermissionPengelola flattens grouped backend modules", () => {
  const groupedPayload = [
    {
      modul: "unit_usaha",
      label: "Unit Usaha",
      permissions: [
        {
          code: "unit_usaha.view",
          modul: "unit_usaha",
          aksi: "view",
          resource: "unit_usaha",
          action: "view",
          label: "Lihat Unit Usaha",
          group: "Unit",
          description: "Melihat ringkasan unit",
        },
        {
          code: "unit_usaha.manage",
          modul: "unit_usaha",
          aksi: "manage",
          label: "Kelola Unit Usaha",
        },
      ],
    },
    {
      modul: "buku_kas",
      label: "Buku Kas",
      permissions: [
        {
          code: "buku_kas.view",
          modul: "buku_kas",
          aksi: "view",
          label: "Lihat Buku Kas",
          group: "Buku Kas",
        },
        {
          code: "buku_kas.view",
          modul: "buku_kas",
          aksi: "view",
          label: "Duplikat harus diabaikan",
        },
      ],
    },
  ];

  const normalized = normalisasiKatalogPermissionPengelola(groupedPayload);
  assert.deepEqual(
    normalized.map((item) => ({ code: item.code, group: item.group, label: item.label })),
    [
      { code: "unit_usaha.view", group: "Unit", label: "Lihat Unit Usaha" },
      { code: "unit_usaha.manage", group: "Unit Usaha", label: "Kelola Unit Usaha" },
      { code: "buku_kas.view", group: "Buku Kas", label: "Lihat Buku Kas" },
    ],
  );
});

test("normalisasiKatalogPermissionPengelola preserves already-flat arrays and ignores invalid entries", () => {
  const flatPayload = [
    { code: "pemasok.manage", label: "Kelola Pemasok", group: "Pemasok", resource: "pemasok", action: "manage", description: "" },
    { label: "Tanpa kode" },
    { code: "unknown.code", label: "Tidak dikenal" },
  ];

  const normalized = normalisasiKatalogPermissionPengelola(flatPayload);
  assert.deepEqual(normalized.map((item) => item.code), ["pemasok.manage"]);
  assert.deepEqual(normalisasiKatalogPermissionPengelola(null), []);
});
