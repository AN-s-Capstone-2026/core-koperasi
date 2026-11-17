import test from "node:test";
import assert from "node:assert/strict";

import {
  jabatanTersediaUntukStruktural,
  kelompokkanUnitKerjaByJenis,
  terjemahkanErrorOrganisasi,
  validasiFormJabatanAnggota,
  validasiFormJenisAnggota,
} from "./organisasi-helpers.ts";

test("jabatanTersediaUntukStruktural menyaring jabatan yang sudah ada di struktural", () => {
  const katalog = [
    { id_jabatan: 1, nama_jabatan: "Ketua", tingkat: 1, deskripsi: null },
    { id_jabatan: 2, nama_jabatan: "Sekretaris", tingkat: 2, deskripsi: null },
    { id_jabatan: 3, nama_jabatan: "Bendahara", tingkat: 3, deskripsi: null },
  ];
  const struktural = [
    { id_jabatan: 1, nama_jabatan: "Ketua", urutan: 1, status: "Aktif" },
  ];

  const tersedia = jabatanTersediaUntukStruktural(katalog, struktural);
  assert.deepEqual(
    tersedia.map((j) => j.id_jabatan),
    [2, 3],
  );
});

test("terjemahkanErrorOrganisasi menerjemahkan kode backend dan fallback", () => {
  assert.match(
    terjemahkanErrorOrganisasi("HAS_ACTIVE_MEMBERS"),
    /pengurus aktif/i,
  );
  assert.match(
    terjemahkanErrorOrganisasi("HAS_ACTIVE_ANGGOTA"),
    /anggota aktif/i,
  );
  assert.equal(
    terjemahkanErrorOrganisasi("LAINNYA", "Pesan khusus server"),
    "Pesan khusus server",
  );
});

test("validasiFormJabatanAnggota memeriksa field wajib dan rentang periode", () => {
  assert.match(
    validasiFormJabatanAnggota({
      id_anggota: null,
      id_jabatan: 1,
      periode_mulai: "2026-11-13",
      periode_selesai: "",
      no_sk: "SK-001",
      tanggal_sk: "2026-11-13",
    }) ?? "",
    /anggota/i,
  );

  assert.match(
    validasiFormJabatanAnggota({
      id_anggota: 4,
      id_jabatan: 1,
      periode_mulai: "2026-11-13",
      periode_selesai: "2026-10-01",
      no_sk: "SK-001",
      tanggal_sk: "2026-11-13",
    }) ?? "",
    /lebih awal/i,
  );

  assert.equal(
    validasiFormJabatanAnggota({
      id_anggota: 4,
      id_jabatan: 1,
      periode_mulai: "2026-11-13",
      periode_selesai: "",
      no_sk: "SK-001/2026",
      tanggal_sk: "2026-11-13",
    }),
    null,
  );
});

test("validasiFormJenisAnggota memvalidasi nama dan urutan minimal 1", () => {
  assert.match(
    validasiFormJenisAnggota({ nama_jenis: "   ", urutan: 1 }) ?? "",
    /wajib diisi/i,
  );
  assert.match(
    validasiFormJenisAnggota({ nama_jenis: "Anggota Kehormatan", urutan: 0 }) ?? "",
    /minimal bernilai 1/i,
  );
  assert.equal(
    validasiFormJenisAnggota({ nama_jenis: "Anggota Kehormatan", urutan: 2 }),
    null,
  );
});

test("kelompokkanUnitKerjaByJenis mengelompokkan dan mengurutkan unit kerja", () => {
  const grouped = kelompokkanUnitKerjaByJenis([
    { id_unit_kerja: 1, nama_unit: "Toko Sembako", jenis: "Operasional" },
    { id_unit_kerja: 2, nama_unit: "Akuntansi", jenis: "Administrasi" },
    { id_unit_kerja: 3, nama_unit: "Kasir Pusat", jenis: "Operasional" },
  ]);

  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].jenis, "Administrasi");
  assert.equal(grouped[1].jenis, "Operasional");
  assert.deepEqual(
    grouped[1].items.map((u) => u.nama_unit),
    ["Kasir Pusat", "Toko Sembako"],
  );
});
