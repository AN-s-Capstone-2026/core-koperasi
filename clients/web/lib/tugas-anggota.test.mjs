import test from "node:test";
import assert from "node:assert/strict";

import {
  findTugasModuleBySlug,
  getTugasActionForPermission,
  getTugasNavItemsForPermissions,
  getUnlockedTugasModules,
  hasAnyPermission,
} from "./tugas-anggota.ts";

test("hasAnyPermission mengembalikan false saat permission kosong atau tidak cocok", () => {
  assert.equal(hasAnyPermission(undefined, ["pendaftaran.review"]), false);
  assert.equal(hasAnyPermission([], ["pendaftaran.review"]), false);
  assert.equal(hasAnyPermission(["audit_log.view"], ["pendaftaran.review"]), false);
  assert.equal(hasAnyPermission(["pendaftaran.review"], ["pendaftaran.review"]), true);
});

test("getTugasNavItemsForPermissions hanya memunculkan menu sesuai permission aktif", () => {
  assert.deepEqual(getTugasNavItemsForPermissions([]), []);

  const delegasiPendaftaran = getTugasNavItemsForPermissions(["pendaftaran.review"]);
  assert.deepEqual(
    delegasiPendaftaran.map((item) => item.href),
    ["/dashboard/anggota/tugas/pendaftaran"],
  );

  const pengawasAudit = getTugasNavItemsForPermissions([
    "audit_log.view",
    "anggota.view.all",
  ]);
  assert.deepEqual(
    pengawasAudit.map((item) => item.id),
    ["tugas-anggota", "tugas-audit-log"],
  );
});

test("getUnlockedTugasModules dan getTugasActionForPermission memetakan modul dengan tepat", () => {
  const modules = getUnlockedTugasModules(["hak_akses.view", "koperasi.update"]);
  assert.deepEqual(
    modules.map((m) => m.slug),
    ["hak-akses", "koperasi"],
  );

  const action = getTugasActionForPermission("dokumen.verify");
  assert.deepEqual(action, {
    label: "Buka Verifikasi Dokumen",
    href: "/dashboard/anggota/tugas/dokumen",
    moduleId: "tugas-dokumen",
  });

  assert.equal(getTugasActionForPermission("pengelola.manage"), null);
});

test("findTugasModuleBySlug mengembalikan metadata modul yang valid", () => {
  const mod = findTugasModuleBySlug("audit-log");
  assert.equal(mod.id, "tugas-audit-log");
  assert.deepEqual(mod.requiredPermissions, [
    "audit_log.view",
    "anggota.view.all",
  ]);
});

test("delegasi simpanan dan manajemen pengguna membuka modul yang tepat tanpa bocor ke permission lain", () => {
  assert.deepEqual(
    getUnlockedTugasModules(["simpanan.record"]).map((m) => m.slug),
    ["simpanan"],
  );
  assert.deepEqual(
    getUnlockedTugasModules(["user.view.all"]).map((m) => m.slug),
    ["pengguna"],
  );
  assert.equal(
    getTugasActionForPermission("simpanan.config")?.href,
    "/dashboard/anggota/tugas/simpanan",
  );
  assert.equal(
    getTugasActionForPermission("user.manage")?.href,
    "/dashboard/anggota/tugas/pengguna",
  );
});

test("delegasi anggota.update, shu.view, dan rat membuka modul tugas yang tepat", () => {
  assert.deepEqual(
    getUnlockedTugasModules(["anggota.update"]).map((m) => m.slug),
    ["anggota"],
  );
  assert.deepEqual(
    getUnlockedTugasModules(["shu.view"]).map((m) => m.slug),
    ["shu"],
  );
  assert.deepEqual(
    getUnlockedTugasModules(["rat.document.manage"]).map((m) => m.slug),
    ["rat"],
  );
  assert.equal(
    getTugasActionForPermission("shu.view")?.href,
    "/dashboard/anggota/tugas/shu",
  );
  assert.equal(
    getTugasActionForPermission("rat.manage")?.href,
    "/dashboard/anggota/tugas/rat",
  );
});
