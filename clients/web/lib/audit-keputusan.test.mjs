import test from "node:test";
import assert from "node:assert/strict";

import {
  filterRiwayatAnggota,
  formatLabelAksi,
  formatLabelEntitas,
  formatRingkasJson,
  terjemahkanErrorAuditKeputusan,
} from "./audit-keputusan-helpers.ts";

test("terjemahkanErrorAuditKeputusan menerjemahkan kode pemberhentian dan pencopotan", () => {
  assert.match(
    terjemahkanErrorAuditKeputusan("HAS_ACTIVE_JABATAN"),
    /jabatan aktif/i,
  );
  assert.match(
    terjemahkanErrorAuditKeputusan("CANNOT_REMOVE_SELF"),
    /sendiri/i,
  );
  assert.equal(
    terjemahkanErrorAuditKeputusan("CUSTOM_ERR", "Fallback server"),
    "Fallback server",
  );
});

test("formatLabelEntitas dan formatLabelAksi memetakan istilah sistem ke Bahasa Indonesia", () => {
  assert.equal(formatLabelEntitas("jabatan_anggota"), "Jabatan Pengurus");
  assert.equal(formatLabelEntitas("entitas_lain"), "entitas_lain");
  assert.equal(formatLabelAksi("copot"), "Keputusan Pencopotan");
  assert.equal(formatLabelAksi("UPDATE"), "Perubahan Data");
});

test("formatRingkasJson memformat JSON object maupun string dengan aman", () => {
  assert.equal(formatRingkasJson(null), "—");
  assert.equal(formatRingkasJson("null"), "—");
  assert.match(formatRingkasJson('{"status":"Aktif"}'), /"status": "Aktif"/);
  assert.match(formatRingkasJson({ status: "Keluar" }), /"status": "Keluar"/);
});

test("filterRiwayatAnggota menyaring tipe keputusan dan audit secara tepat", () => {
  const sample = [
    { tipe: "keputusan", aksi: "copot", timestamp: "2026-11-13T10:00:00Z" },
    { tipe: "audit", aksi: "UPDATE", timestamp: "2026-11-13T09:00:00Z" },
  ];

  assert.equal(filterRiwayatAnggota(sample, "semua").length, 2);
  assert.deepEqual(
    filterRiwayatAnggota(sample, "keputusan").map((i) => i.aksi),
    ["copot"],
  );
  assert.deepEqual(
    filterRiwayatAnggota(sample, "audit").map((i) => i.aksi),
    ["UPDATE"],
  );
});
