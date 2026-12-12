import assert from "node:assert/strict";
import test from "node:test";
import {
  catatPendaftaranMenunggu,
  perluBannerPenerimaan,
  tutupBannerPenerimaan,
} from "./banner-penerimaan.mjs";

function storage() {
  const entries = new Map();
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
    removeItem: (key) => entries.delete(key),
  };
}

test("anggota lama tanpa status menunggu sebelumnya tidak melihat banner", () => {
  assert.equal(perluBannerPenerimaan(storage(), 42), false);
});

test("persetujuan pertama setelah status menunggu menampilkan banner satu kali", () => {
  const local = storage();
  catatPendaftaranMenunggu(local, [{ id_pendaftaran: 42, status: "In_Review" }]);
  assert.equal(perluBannerPenerimaan(local, 42), true);
  tutupBannerPenerimaan(local, 42);
  assert.equal(perluBannerPenerimaan(local, 42), false);
});

test("pendaftaran sudah Approved saat pertama diamati bukan anggota baru", () => {
  const local = storage();
  catatPendaftaranMenunggu(local, [{ id_pendaftaran: 42, status: "Approved" }]);
  assert.equal(perluBannerPenerimaan(local, 42), false);
});

test("penanda status antar pendaftaran tidak tertukar", () => {
  const local = storage();
  catatPendaftaranMenunggu(local, [{ id_pendaftaran: 10, status: "Submitted" }]);
  assert.equal(perluBannerPenerimaan(local, 11), false);
});
