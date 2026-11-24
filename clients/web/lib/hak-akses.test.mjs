import test from "node:test";
import assert from "node:assert/strict";

import {
  adalahPermissionSimpanan,
  kelompokkanPermissionByModul,
  namaModulIndonesia,
  PERMISSION_LABEL_INDONESIA,
  terjemahkanErrorHakAkses,
  validasiFormUserIstimewa,
} from "./hak-akses-helpers.ts";

test("kelompokkanPermissionByModul mengelompokkan dan mengurutkan permission per modul", () => {
  const input = [
    { kode_permission: "simpanan.view", modul: "simpanan", aksi: "view", deskripsi: "" },
    { kode_permission: "anggota.update", modul: "anggota", aksi: "update", deskripsi: "" },
    { kode_permission: "anggota.create", modul: "anggota", aksi: "create", deskripsi: "" },
    { kode_permission: "simpanan.config", modul: "simpanan", aksi: "config", deskripsi: "" },
    { kode_permission: "simpanan.record", modul: "simpanan", aksi: "record", deskripsi: "" },
  ];

  const grouped = kelompokkanPermissionByModul(input);
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].modul, "anggota");
  assert.equal(grouped[0].label, "Keanggotaan");
  assert.deepEqual(
    grouped[0].items.map((i) => i.kode_permission),
    ["anggota.create", "anggota.update"],
  );
  assert.equal(grouped[1].modul, "simpanan");
  assert.deepEqual(
    grouped[1].items.map((i) => i.kode_permission),
    ["simpanan.config", "simpanan.record", "simpanan.view"],
  );
});

test("PERMISSION_LABEL_INDONESIA dan adalahPermissionSimpanan sinkron dengan katalog simpanan", () => {
  assert.ok(PERMISSION_LABEL_INDONESIA["simpanan.view"]);
  assert.ok(PERMISSION_LABEL_INDONESIA["simpanan.record"]);
  assert.ok(PERMISSION_LABEL_INDONESIA["simpanan.config"]);
  assert.equal(adalahPermissionSimpanan("simpanan.view"), true);
  assert.equal(adalahPermissionSimpanan("simpanan.record"), true);
  assert.equal(adalahPermissionSimpanan("simpanan.config"), true);
  assert.equal(adalahPermissionSimpanan("anggota.view.all"), false);
});

test("namaModulIndonesia memformat modul dikenal dan tidak dikenal", () => {
  assert.equal(namaModulIndonesia("hak_akses"), "Manajemen Hak Akses (RBAC)");
  assert.equal(namaModulIndonesia("audit"), "Audit Log & Keputusan");
  assert.equal(namaModulIndonesia("custom_module"), "Custom Module");
});

test("terjemahkanErrorHakAkses menerjemahkan kode backend dan fallback", () => {
  assert.match(
    terjemahkanErrorHakAkses("STRUKTURAL_NOT_ACTIVE"),
    /struktural.*Aktif/i,
  );
  assert.match(
    terjemahkanErrorHakAkses("ALASAN_TOO_SHORT"),
    /10 karakter/i,
  );
  assert.equal(
    terjemahkanErrorHakAkses("UNKNOWN_CODE", "Pesan server"),
    "Pesan server",
  );
});

test("validasiFormUserIstimewa memvalidasi tanggal, jenis system, dan panjang alasan", () => {
  assert.match(
    validasiFormUserIstimewa({
      id_user: null,
      kode_permission: "simpanan.record",
      jenis: "delegasi",
      tanggal_mulai: "2026-11-13",
      tanggal_selesai: "2026-11-20",
      alasan: "Delegasi sementara selama rapat tahunan",
    }) ?? "",
    /Pilih pengguna/i,
  );

  assert.match(
    validasiFormUserIstimewa({
      id_user: 5,
      kode_permission: "simpanan.record",
      jenis: "delegasi",
      tanggal_mulai: "2026-11-13",
      tanggal_selesai: "",
      alasan: "Delegasi sementara selama rapat tahunan",
    }) ?? "",
    /Tanggal selesai wajib/i,
  );

  assert.match(
    validasiFormUserIstimewa({
      id_user: 5,
      kode_permission: "simpanan.config",
      jenis: "override",
      tanggal_mulai: "2026-11-13",
      tanggal_selesai: "2026-11-10",
      alasan: "Override mendesak untuk tutup buku",
    }) ?? "",
    /lebih awal/i,
  );

  assert.match(
    validasiFormUserIstimewa({
      id_user: 5,
      kode_permission: "simpanan.config",
      jenis: "delegasi",
      tanggal_mulai: "2026-11-13",
      tanggal_selesai: "2026-11-20",
      alasan: "pendek",
    }) ?? "",
    /minimal 10 karakter/i,
  );

  // Jenis "system" boleh tanpa tanggal_selesai
  assert.equal(
    validasiFormUserIstimewa({
      id_user: 1,
      kode_permission: "hak_akses.manage",
      jenis: "system",
      tanggal_mulai: "2026-11-13",
      tanggal_selesai: "",
      alasan: "Hak akses administrator sistem inti koperasi",
    }),
    null,
  );
});
