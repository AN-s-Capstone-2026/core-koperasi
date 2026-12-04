import test from "node:test";
import assert from "node:assert/strict";

import {
  adalahJenisAnggotaLuarBiasa,
  terjemahkanErrorPersetujuanPendaftaran,
  validasiPersetujuanPendaftaran,
} from "./pendaftaran-helpers.ts";

test("adalahJenisAnggotaLuarBiasa mencocokkan nama jenis Anggota Luar Biasa secara tepat", () => {
  assert.equal(adalahJenisAnggotaLuarBiasa("Anggota Luar Biasa"), true);
  assert.equal(adalahJenisAnggotaLuarBiasa(" Anggota Luar Biasa "), true);
  assert.equal(adalahJenisAnggotaLuarBiasa("Anggota Biasa"), false);
  assert.equal(adalahJenisAnggotaLuarBiasa(undefined), false);
});

test("validasiPersetujuanPendaftaran mewajibkan alasan untuk Anggota Luar Biasa dan menghilangkannya untuk jenis lain", () => {
  const kosong = validasiPersetujuanPendaftaran({
    idJenisAnggotaFinal: null,
    namaJenisFinal: "Anggota Biasa",
  });
  assert.equal(kosong.ok, false);

  const biasa = validasiPersetujuanPendaftaran({
    idJenisAnggotaFinal: 1,
    namaJenisFinal: "Anggota Biasa",
    alasanPengecualian: "Tidak boleh ikut terkirim",
  });
  assert.deepEqual(biasa, {
    ok: true,
    payload: {
      id_jenis_anggota_final: 1,
    },
  });

  const lbTanpaAlasan = validasiPersetujuanPendaftaran({
    idJenisAnggotaFinal: 2,
    namaJenisFinal: "Anggota Luar Biasa",
    alasanPengecualian: "   ",
  });
  assert.equal(lbTanpaAlasan.ok, false);

  const lbValid = validasiPersetujuanPendaftaran({
    idJenisAnggotaFinal: 2,
    namaJenisFinal: "Anggota Luar Biasa",
    alasanPengecualian: "  Pimpinan mitra wilayah binaan koperasi  ",
  });
  assert.deepEqual(lbValid, {
    ok: true,
    payload: {
      id_jenis_anggota_final: 2,
      alasan_pengecualian: "Pimpinan mitra wilayah binaan koperasi",
    },
  });

  const lbTerlaluPanjang = validasiPersetujuanPendaftaran({
    idJenisAnggotaFinal: 2,
    namaJenisFinal: "Anggota Luar Biasa",
    alasanPengecualian: "a".repeat(501),
  });
  assert.equal(lbTerlaluPanjang.ok, false);
});

test("terjemahkanErrorPersetujuanPendaftaran memetakan kode error kontrak terbaru", () => {
  assert.match(
    terjemahkanErrorPersetujuanPendaftaran("EXCEPTION_REASON_REQUIRED"),
    /Anggota Luar Biasa/,
  );
  assert.match(
    terjemahkanErrorPersetujuanPendaftaran("INVALID_JENIS_ANGGOTA_FINAL"),
    /tidak aktif/i,
  );
  assert.equal(
    terjemahkanErrorPersetujuanPendaftaran("UNKNOWN_ERR", "Fallback server"),
    "Fallback server",
  );
});
