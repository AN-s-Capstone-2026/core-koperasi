import assert from "node:assert/strict";
import test from "node:test";

import { filterMilikKoperasi, milikKoperasi } from "./tenant-scope.mjs";

const anggota = [
  { id_anggota: 2, id_koperasi: 1 },
  { id_anggota: 30, id_koperasi: 3 },
];

test("data tenant hanya terlihat pada koperasi pemiliknya", () => {
  assert.deepEqual(filterMilikKoperasi(anggota, 1), [anggota[0]]);
  assert.deepEqual(filterMilikKoperasi(anggota, 3), [anggota[1]]);
  assert.equal(milikKoperasi(anggota[0], 1), true);
  assert.equal(milikKoperasi(anggota[0], 3), false);
});
