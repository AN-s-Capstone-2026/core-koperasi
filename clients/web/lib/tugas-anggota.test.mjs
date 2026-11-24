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

  assert.deepEqual(getTugasActionForPermission("simpanan.view"), {
    label: "Buka Simpanan & Tagihan",
    href: "/dashboard/anggota/tugas/simpanan",
    moduleId: "tugas-simpanan",
  });
  assert.deepEqual(getTugasActionForPermission("simpanan.record"), {
    label: "Buka Catat Setoran",
    href: "/dashboard/anggota/tugas/simpanan/transaksi",
    moduleId: "tugas-simpanan",
  });
  assert.deepEqual(getTugasActionForPermission("simpanan.config"), {
    label: "Buka Pengaturan Simpanan",
    href: "/dashboard/anggota/tugas/simpanan/pengaturan",
    moduleId: "tugas-simpanan",
  });
  assert.deepEqual(getTugasActionForPermission("user.view.all"), {
    label: "Buka Akun Pengguna",
    href: "/dashboard/anggota/tugas/pengguna",
    moduleId: "tugas-pengguna",
  });
  assert.deepEqual(getTugasActionForPermission("user.manage"), {
    label: "Buka Akun Pengguna",
    href: "/dashboard/anggota/tugas/pengguna",
    moduleId: "tugas-pengguna",
  });
});

test("findTugasModuleBySlug mengembalikan metadata modul yang valid", () => {
  const mod = findTugasModuleBySlug("audit-log");
  assert.equal(mod.id, "tugas-audit-log");
  assert.deepEqual(mod.requiredPermissions, [
    "audit_log.view",
    "anggota.view.all",
  ]);

  const simpananMod = findTugasModuleBySlug("simpanan");
  assert.equal(simpananMod.id, "tugas-simpanan");
  assert.deepEqual(simpananMod.requiredPermissions, [
    "simpanan.view",
    "simpanan.record",
    "simpanan.config",
  ]);

  const penggunaMod = findTugasModuleBySlug("pengguna");
  assert.equal(penggunaMod.id, "tugas-pengguna");
  assert.deepEqual(penggunaMod.requiredPermissions, [
    "user.view.all",
    "user.manage",
  ]);
});
