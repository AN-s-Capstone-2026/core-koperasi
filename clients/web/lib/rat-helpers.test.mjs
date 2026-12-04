import test from "node:test";
import assert from "node:assert/strict";

import {
  dapatUnggahLhp,
  kelompokkanVersiDokumen,
  pilihRatUtama,
  pilihIdKoperasiRat,
  statusRatEfektif,
  tautanHttpAman,
  validasiBerkasRat,
  versiTerbaru,
} from "./rat-helpers.mjs";

test("RAT lintas role memakai id koperasi autentikasi yang sama", () => {
  assert.equal(pilihIdKoperasiRat(1, 3), 1);
  assert.equal(pilihIdKoperasiRat(null, 3), 3);
  assert.equal(pilihIdKoperasiRat(undefined, null), null);
});

const rat = {
  status: "Terjadwal",
  tanggal: "2026-12-15",
  waktu_mulai: "09:00",
  batas_upload_dokumen: "2026-12-22T23:59:59+07:00",
};

test("validasiBerkasRat menerima PDF sampai 10 MB", () => {
  assert.equal(
    validasiBerkasRat({
      name: "laporan.pdf",
      type: "application/pdf",
      size: 10 * 1024 * 1024,
    }),
    null,
  );
});

test("validasiBerkasRat menolak tipe selain PDF dan ukuran di atas 10 MB", () => {
  assert.match(
    validasiBerkasRat({ name: "laporan.docx", type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", size: 1000 }),
    /PDF/,
  );
  assert.match(
    validasiBerkasRat({ name: "laporan.pdf", type: "application/pdf", size: 10 * 1024 * 1024 + 1 }),
    /10 MB/,
  );
});

test("statusRatEfektif menandai rapat berlangsung setelah waktu mulai pada hari rapat", () => {
  assert.equal(
    statusRatEfektif(rat, new Date("2026-12-15T09:30:00+07:00")),
    "Berlangsung",
  );
});

test("dapatUnggahLhp menutup unggahan setelah batas waktu atau RAT selesai", () => {
  assert.equal(
    dapatUnggahLhp(rat, new Date("2026-12-20T10:00:00+07:00")),
    true,
  );
  assert.equal(
    dapatUnggahLhp(rat, new Date("2026-12-23T00:00:00+07:00")),
    false,
  );
  assert.equal(
    dapatUnggahLhp({ ...rat, status: "Selesai" }, new Date("2026-12-20T10:00:00+07:00")),
    false,
  );
});

test("pilihRatUtama memprioritaskan RAT berlangsung sebelum jadwal tahun depan", () => {
  const utama = pilihRatUtama([
    { id_rat: 2, status: "Terjadwal", tanggal: "2027-02-15" },
    { id_rat: 1, status: "Berlangsung", tanggal: "2026-11-20" },
  ]);
  assert.equal(utama?.id_rat, 1);
});

test("pilihRatUtama memilih jadwal terdekat dan memakai RAT selesai sebagai fallback", () => {
  assert.equal(
    pilihRatUtama([
      { id_rat: 3, status: "Terjadwal", tanggal: "2027-08-01" },
      { id_rat: 2, status: "Terjadwal", tanggal: "2027-02-15" },
    ])?.id_rat,
    2,
  );
  assert.equal(
    pilihRatUtama([
      { id_rat: 1, status: "Selesai", tanggal: "2025-01-10" },
      { id_rat: 2, status: "Selesai", tanggal: "2026-01-10" },
    ])?.id_rat,
    2,
  );
});

test("tautanHttpAman hanya menerima URL http dan https", () => {
  assert.equal(tautanHttpAman("https://meet.example/rat"), "https://meet.example/rat");
  assert.equal(tautanHttpAman("javascript:alert(1)"), null);
  assert.equal(tautanHttpAman("data:text/html,boom"), null);
});

// Regresi: R2 `?semua_versi=true` sebelumnya tidak dipakai UI mana pun, sehingga
// versi dokumen lama tidak pernah terlihat walau backend menyimpannya.
test("kelompokkanVersiDokumen mempertahankan semua versi dan mengurutkan menurun", () => {
  const dokumen = [
    { id_dokumen: 1, jenis: "LPJ", versi: 1 },
    { id_dokumen: 2, jenis: "LPJ", versi: 3 },
    { id_dokumen: 3, jenis: "LHP", versi: 2 },
    { id_dokumen: 4, jenis: "LPJ", versi: 2 },
    { id_dokumen: 5, jenis: "LHP", versi: 1 },
  ];

  const hasil = kelompokkanVersiDokumen(dokumen);
  assert.deepEqual(
    hasil.get("LPJ").map((item) => item.versi),
    [3, 2, 1],
  );
  assert.deepEqual(
    hasil.get("LHP").map((item) => item.versi),
    [2, 1],
  );

  // Setiap versi tetap terwakili; tidak ada yang dibuang seperti perilaku lama.
  const total = [...hasil.values()].reduce((n, versi) => n + versi.length, 0);
  assert.equal(total, dokumen.length);

  assert.equal(versiTerbaru(dokumen, "LPJ").id_dokumen, 2);
  assert.equal(versiTerbaru(dokumen, "Rencana Anggaran"), null);
  assert.deepEqual([...kelompokkanVersiDokumen(null).keys()], []);
});
