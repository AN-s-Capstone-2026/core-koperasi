import test from "node:test";
import assert from "node:assert/strict";

import {
  getCakupanPermissionInfo,
  kelompokkanPermissionByModul,
  namaModulIndonesia,
  terjemahkanErrorHakAkses,
  validasiFormUserIstimewa,
} from "./hak-akses-helpers.ts";

test("kelompokkanPermissionByModul mengelompokkan dan mengurutkan permission per modul", () => {
  const input = [
    { kode_permission: "simpanan.view", modul: "simpanan", aksi: "view", deskripsi: "" },
    { kode_permission: "anggota.update", modul: "anggota", aksi: "update", deskripsi: "" },
    { kode_permission: "anggota.create", modul: "anggota", aksi: "create", deskripsi: "" },
    { kode_permission: "simpanan.approve", modul: "simpanan", aksi: "approve", deskripsi: "" },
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
    ["simpanan.approve", "simpanan.view"],
  );
});

test("namaModulIndonesia memformat modul dikenal dan tidak dikenal", () => {
  assert.equal(namaModulIndonesia("hak_akses"), "Manajemen Hak Akses (RBAC)");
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
      kode_permission: "simpanan.approve",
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
      kode_permission: "simpanan.approve",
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
      kode_permission: "simpanan.approve",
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
      kode_permission: "simpanan.approve",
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

test("getCakupanPermissionInfo membedakan izin Tugas Anggota, Pengelola Unit, Pengurus, dan Pengawas", () => {
  const shu = getCakupanPermissionInfo("shu.view");
  assert.equal(shu.cakupan, "anggota-tugas");
  assert.equal(shu.shortLabel, "Tugas Anggota");

  const anggotaView = getCakupanPermissionInfo("anggota.view.all");
  assert.equal(anggotaView.cakupan, "anggota-tugas");
  assert.match(anggotaView.catatan ?? "", /anggota\.update/);

  const barang = getCakupanPermissionInfo("unit_usaha.barang.manage");
  assert.equal(barang.cakupan, "pengelola-unit");
  assert.match(barang.catatan ?? "", /Dashboard Pengelola/);

  const unitManage = getCakupanPermissionInfo("unit_usaha.manage");
  assert.equal(unitManage.cakupan, "pengurus-only");

  const lhp = getCakupanPermissionInfo("rat.lhp.upload");
  assert.equal(lhp.cakupan, "pengawas-only");
});
