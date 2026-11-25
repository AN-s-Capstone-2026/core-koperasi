import test from "node:test";
import assert from "node:assert/strict";

import {
  dapatUnggahLhp,
  pilihRatUtama,
  pilihIdKoperasiRat,
  statusRatEfektif,
  tautanHttpAman,
  validasiBerkasRat,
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
