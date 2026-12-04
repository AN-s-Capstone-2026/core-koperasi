import test from "node:test";
import assert from "node:assert/strict";

import {
  normalkanTipeFile,
  susunPayloadKonfigurasi,
  validasiKonfigurasi,
} from "./konfigurasi-pendaftaran.mjs";

test("normalkanTipeFile menghapus titik, spasi, duplikat, dan casing", () => {
  assert.deepEqual(normalkanTipeFile([" PDF ", ".jpg", "pdf", "Jpg"]), [
    "pdf",
    "jpg",
  ]);
  assert.deepEqual(normalkanTipeFile([]), []);
});

test("validasiKonfigurasi menolak status di luar Open/Closed", () => {
  assert.equal(
    validasiKonfigurasi({ status: "Buka", syarat_berkas: [] }),
    "Status harus Open atau Closed.",
  );
  assert.equal(validasiKonfigurasi({ status: "Open", syarat_berkas: [] }), null);
});

test("validasiKonfigurasi menolak berkas tanpa nama, tanpa tipe, atau ukuran tidak valid", () => {
  const dasar = {
    nama_berkas: "KTP",
    wajib: true,
    tipe_file: ["pdf"],
    max_size_kb: 2048,
    urutan: 1,
  };

  assert.match(
    validasiKonfigurasi({
      status: "Open",
      syarat_berkas: [{ ...dasar, nama_berkas: "   " }],
    }),
    /Nama berkas pada baris 1/,
  );
  assert.match(
    validasiKonfigurasi({
      status: "Open",
      syarat_berkas: [{ ...dasar, tipe_file: ["", "  "] }],
    }),
    /Tipe file pada baris 1/,
  );
  assert.match(
    validasiKonfigurasi({
      status: "Open",
      syarat_berkas: [{ ...dasar, max_size_kb: 0 }],
    }),
    /Ukuran maksimum pada baris 1/,
  );
  assert.match(
    validasiKonfigurasi({
      status: "Open",
      syarat_berkas: [{ ...dasar, max_size_kb: 1.5 }],
    }),
    /bilangan bulat/,
  );
  assert.equal(
    validasiKonfigurasi({ status: "Closed", syarat_berkas: [dasar] }),
    null,
  );
});

test("susunPayloadKonfigurasi menomori urutan 1..n dan mempertahankan id_syarat", () => {
  const payload = susunPayloadKonfigurasi({
    status: "Open",
    syarat_berkas: [
      {
        id_syarat: 7,
        nama_berkas: "  KTP  ",
        wajib: true,
        tipe_file: [".PDF"],
        max_size_kb: 2048,
        urutan: 99,
      },
      {
        nama_berkas: "Foto",
        wajib: false,
        tipe_file: ["jpg"],
        max_size_kb: 1024,
        urutan: 5,
      },
    ],
  });

  assert.equal(payload.status, "Open");
  assert.deepEqual(payload.syarat_berkas[0], {
    id_syarat: 7,
    nama_berkas: "KTP",
    wajib: true,
    tipe_file: ["pdf"],
    max_size_kb: 2048,
    urutan: 1,
  });
  // Baris baru tidak membawa id_syarat, sehingga server memperlakukannya
  // sebagai penambahan pada semantik full-replace.
  assert.deepEqual(payload.syarat_berkas[1], {
    nama_berkas: "Foto",
    wajib: false,
    tipe_file: ["jpg"],
    max_size_kb: 1024,
    urutan: 2,
  });
  assert.equal("id_syarat" in payload.syarat_berkas[1], false);
});
