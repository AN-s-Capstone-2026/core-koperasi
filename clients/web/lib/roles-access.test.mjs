import assert from "node:assert/strict";
import test from "node:test";

import {
  berandaRoleUtama,
  memilikiRole,
  tujuanGuardDashboard,
  turunkanRoleDariUser,
} from "./roles.ts";

const roleNames = (user) => turunkanRoleDariUser(user).map((item) => item.role);

test("role akun mengikuti afiliasi nyata dan tidak saling bocor", () => {
  assert.deepEqual(roleNames({ is_anggota: true }), ["Anggota"]);
  assert.deepEqual(
    roleNames({ is_anggota: true, is_pengurus: true }),
    ["Anggota", "Pengurus"],
  );
  assert.deepEqual(
    roleNames({ is_anggota: true, is_pengawas: true }),
    ["Anggota", "Pengawas"],
  );
  assert.deepEqual(roleNames({ is_pengelola: true }), ["Pengelola"]);
});

test("guard role hanya mengizinkan dashboard yang dimiliki user", () => {
  const anggota = turunkanRoleDariUser({ is_anggota: true });
  const pengurus = turunkanRoleDariUser({
    is_anggota: true,
    is_pengurus: true,
  });
  const pengawas = turunkanRoleDariUser({
    is_anggota: true,
    is_pengawas: true,
  });
  const pengelola = turunkanRoleDariUser({ is_pengelola: true });

  assert.equal(memilikiRole(anggota, "Anggota"), true);
  assert.equal(memilikiRole(anggota, "Pengurus"), false);
  assert.equal(memilikiRole(pengurus, "Anggota"), true);
  assert.equal(memilikiRole(pengurus, "Pengurus"), true);
  assert.equal(memilikiRole(pengurus, "Pengawas"), false);
  assert.equal(memilikiRole(pengawas, "Anggota"), true);
  assert.equal(memilikiRole(pengawas, "Pengawas"), true);
  assert.equal(memilikiRole(pengawas, "Pengurus"), false);
  assert.equal(memilikiRole(pengelola, "Pengelola"), true);
  assert.equal(memilikiRole(pengelola, "Anggota"), false);
});

test("dashboard umum mengarah ke area role utama", () => {
  assert.equal(
    berandaRoleUtama(turunkanRoleDariUser({ is_anggota: true })),
    "/dashboard/anggota",
  );
  assert.equal(
    berandaRoleUtama(
      turunkanRoleDariUser({ is_anggota: true, is_pengurus: true }),
    ),
    "/dashboard/pengurus",
  );
  assert.equal(
    berandaRoleUtama(
      turunkanRoleDariUser({ is_anggota: true, is_pengawas: true }),
    ),
    "/dashboard/pengawas/rapat",
  );
  assert.equal(
    berandaRoleUtama(turunkanRoleDariUser({ is_pengelola: true })),
    "/dashboard/pengelola",
  );
});

test("guard tidak membuat loop pada dashboard role yang sah", () => {
  const pengawas = turunkanRoleDariUser({
    is_anggota: true,
    is_pengawas: true,
  });

  assert.equal(tujuanGuardDashboard(pengawas, "Pengawas"), null);
  assert.equal(
    tujuanGuardDashboard(pengawas, "Pengurus"),
    "/dashboard/pengawas/rapat",
  );
  assert.equal(
    tujuanGuardDashboard(pengawas, null, true),
    "/dashboard/pengawas/rapat",
  );
});
