import assert from "node:assert/strict";
import test from "node:test";

import { rencanakanOverrideTagihan } from "./override.mjs";

const tagihan = (overrides = {}) => ({
  id_tagihan: 1,
  id_anggota: 7,
  no_anggota: "A-007",
  periode: "2026-10",
  nominal: 100_000,
  terbayar: 100_000,
  jatuh_tempo: "2026-10-10",
  ...overrides,
});

test("rencanakanOverrideTagihan membuka kembali tagihan lunas saat nominal naik", () => {
  const hasil = rencanakanOverrideTagihan(
    [tagihan()],
    150_000,
    "2026-10-12",
  );

  assert.deepEqual(hasil.konflik, []);
  assert.deepEqual(hasil.perubahan, [
    {
      id_tagihan: 1,
      nominal: 150_000,
      jatuh_tempo: "2026-10-12",
    },
  ]);
});

test("rencanakanOverrideTagihan mempertahankan lunas saat nominal sama dengan terbayar", () => {
  const hasil = rencanakanOverrideTagihan(
    [tagihan()],
    100_000,
    "2026-10-12",
  );

  assert.equal(hasil.konflik.length, 0);
  assert.equal(hasil.perubahan[0].nominal, 100_000);
});

test("rencanakanOverrideTagihan menolak seluruh perubahan bila nominal di bawah terbayar", () => {
  const hasil = rencanakanOverrideTagihan(
    [tagihan(), tagihan({ id_tagihan: 2, id_anggota: 8, terbayar: 75_000 })],
    80_000,
    "2026-10-12",
  );

  assert.deepEqual(hasil.perubahan, []);
  assert.deepEqual(hasil.konflik, [
    {
      id_anggota: 7,
      no_anggota: "A-007",
      periode: "2026-10",
      terbayar: 100_000,
      nominal_baru: 80_000,
    },
  ]);
});
