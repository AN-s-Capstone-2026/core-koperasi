import assert from "node:assert/strict";
import test from "node:test";

import {
  ADMINISTRASI_UNIT_PERMISSIONS,
  PETUGAS_OPERASIONAL_PERMISSIONS,
  buildPengelolaNavigation,
  diffPermissions,
  hasPermission,
  validateTemplateInput,
} from "./pengelola-access-helpers.ts";

test("hasPermission matches an exact permission and fails closed", () => {
  assert.equal(hasPermission(["unit.sale.view"], "unit.sale.view"), true);
  assert.equal(hasPermission(["unit.sale.view"], "unit.sale.create"), false);
  assert.equal(hasPermission(["unit.sale.view", "future.unknown"], "future.unknown"), false);
});

test("system templates expose the approved capabilities", () => {
  assert.equal(PETUGAS_OPERASIONAL_PERMISSIONS.includes("unit.sale.create"), true);
  assert.equal(PETUGAS_OPERASIONAL_PERMISSIONS.includes("supplier.update"), false);
  assert.equal(ADMINISTRASI_UNIT_PERMISSIONS.includes("supplier.update"), true);
  assert.equal(ADMINISTRASI_UNIT_PERMISSIONS.includes("unit.sale.create"), false);
  assert.equal(ADMINISTRASI_UNIT_PERMISSIONS.some((code) => code.endsWith(".reverse")), false);
});

test("diffPermissions reports deterministic changes", () => {
  assert.deepEqual(
    diffPermissions(["unit.view", "unit.sale.view"], ["unit.view", "unit.sale.create"]),
    {
      added: ["unit.sale.create"],
      removed: ["unit.sale.view"],
      unchanged: ["unit.view"],
    },
  );
});

test("validateTemplateInput rejects invalid templates", () => {
  assert.deepEqual(validateTemplateInput({ name: " ", permissions: [] }), {
    name: "Nama template minimal 3 karakter.",
    permissions: "Pilih minimal satu hak akses.",
  });
  assert.equal(
    validateTemplateInput({ name: "Kasir khusus", permissions: ["unit.view", "unit.view"] }).permissions,
    "Hak akses tidak boleh duplikat.",
  );
});

test("navigation requires both permission and active module", () => {
  const items = buildPengelolaNavigation(
    ["unit.view", "unit.item.view", "unit.sale.view"],
    ["KATALOG_BARANG"],
  );
  assert.deepEqual(items.map((item) => item.id), ["dashboard", "barang"]);
});
