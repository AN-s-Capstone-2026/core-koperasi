import test from "node:test";
import assert from "node:assert/strict";

import {
  bangunPayloadGenerateTagihan,
  ringkasanHasilGenerateTagihan,
  validasiGenerateTagihan,
} from "./simpanan/generate.ts";

test("validasiGenerateTagihan memeriksa format YYYY-MM, batas bulan berjalan, dan jenis", () => {
  assert.match(
    validasiGenerateTagihan({
      sampai: "2026-13",
      jenis: "",
      batasBulanBerjalan: "2026-11",
    }) ?? "",
    /YYYY-MM/i,
  );

  assert.match(
    validasiGenerateTagihan({
      sampai: "2026-12",
      jenis: "Wajib",
      batasBulanBerjalan: "2026-11",
    }) ?? "",
    /melebihi bulan berjalan/i,
  );

  assert.equal(
    validasiGenerateTagihan({
      sampai: "2026-11",
      jenis: "",
      batasBulanBerjalan: "2026-11",
    }),
    null,
  );
  assert.equal(
    validasiGenerateTagihan({
      sampai: "2026-10",
      jenis: "Pokok",
      batasBulanBerjalan: "2026-11",
    }),
    null,
  );
});

test("bangunPayloadGenerateTagihan menyertakan jenis_simpanan hanya bila dipilih", () => {
  assert.deepEqual(bangunPayloadGenerateTagihan("2026-11", ""), {
    sampai: "2026-11",
  });
  assert.deepEqual(bangunPayloadGenerateTagihan("2026-11", "Wajib"), {
    sampai: "2026-11",
    jenis_simpanan: "Wajib",
  });
});

test("ringkasanHasilGenerateTagihan memformat jumlah dibuat dan dilewati", () => {
  assert.equal(
    ringkasanHasilGenerateTagihan({
      sampai: "2026-11",
      dibuat: 12,
      dilewati: 4,
    }),
    "Berhasil membuat 12 tagihan baru s.d. November 2026 (4 tagihan yang sudah ada dilewati).",
  );
  assert.equal(
    ringkasanHasilGenerateTagihan({
      sampai: "2026-11",
      dibuat: 0,
      dilewati: 8,
    }),
    "Tidak ada tagihan baru s.d. November 2026 (8 tagihan yang sudah ada dilewati).",
  );
});
