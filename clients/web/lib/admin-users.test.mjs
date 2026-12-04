import test from "node:test";
import assert from "node:assert/strict";

import {
  getStatusAkunMeta,
  terjemahkanErrorAdminUser,
  validasiUbahStatusUser,
} from "./admin-users-helpers.ts";

test("terjemahkanErrorAdminUser menerjemahkan kode backend dan fallback", () => {
  assert.match(
    terjemahkanErrorAdminUser("CANNOT_MODIFY_SELF"),
    /akun Anda sendiri/i,
  );
  assert.match(
    terjemahkanErrorAdminUser("USER_NOT_FOUND"),
    /tidak ditemukan/i,
  );
  assert.equal(
    terjemahkanErrorAdminUser("UNKNOWN_ERROR", "Pesan khusus server"),
    "Pesan khusus server",
  );
});

test("validasiUbahStatusUser menolak perubahan akun sendiri, status tidak valid, dan status sama", () => {
  assert.match(
    validasiUbahStatusUser({
      currentUserId: 10,
      targetUserId: 10,
      currentStatus: "Aktif",
      nextStatus: "Nonaktif",
    }) ?? "",
    /akun Anda sendiri/i,
  );

  assert.match(
    validasiUbahStatusUser({
      currentUserId: 1,
      targetUserId: 10,
      currentStatus: "Aktif",
      nextStatus: "Banned",
    }) ?? "",
    /Aktif, Nonaktif, Locked, atau Pending/i,
  );

  assert.match(
    validasiUbahStatusUser({
      currentUserId: 1,
      targetUserId: 10,
      currentStatus: "Aktif",
      nextStatus: "Aktif",
    }) ?? "",
    /sama dengan status saat ini/i,
  );

  assert.equal(
    validasiUbahStatusUser({
      currentUserId: 1,
      targetUserId: 10,
      currentStatus: "Aktif",
      nextStatus: "Locked",
    }),
    null,
  );
});

test("getStatusAkunMeta mengembalikan label dikenal dan fallback aman", () => {
  assert.equal(getStatusAkunMeta("Locked").label, "Terkunci (Locked)");
  assert.equal(getStatusAkunMeta("Aktif").label, "Aktif");
  assert.equal(getStatusAkunMeta("Custom").label, "Custom");
});
