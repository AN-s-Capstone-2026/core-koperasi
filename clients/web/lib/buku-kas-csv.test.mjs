import assert from "node:assert/strict";
import test from "node:test";

import { BUKU_KAS_CSV_HEADERS, buatCsvBukuKas } from "./buku-kas-csv.ts";

test("buatCsvBukuKas exports all required columns and escapes formulas and quotes", () => {
  const csv = buatCsvBukuKas([
    {
      id_baris: 1,
      tanggal: "2026-12-21",
      keterangan: '=SUM(A1:A2), "stok beras"',
      kategori: "Pembelian Stok Unit Usaha",
      pelaku: { id_user: 2, nama: "Budi", peran: "Pengurus" },
      debit: 0,
      kredit: 150000,
      saldo_setelah: 850000,
      sumber: { jenis: "Pembelian", id_transaksi: 10, no_referensi: "BLI-202612-0010" },
      status: "Tercatat",
      created_at: "2026-12-21T03:00:00Z",
    },
    {
      id_baris: 2,
      tanggal: "2026-12-21",
      keterangan: "Penjualan harian",
      kategori: "Penjualan",
      pelaku: { id_user: 3, nama: "Sari", peran: "Pengelola" },
      debit: 200000,
      kredit: 0,
      saldo_setelah: 1050000,
      sumber: { jenis: "Penjualan", id_transaksi: 20, no_referensi: "JUAL-202612-0020" },
      status: "Tercatat",
      created_at: "2026-12-21T04:00:00Z",
    },
  ]);

  const lines = csv.split("\r\n");
  assert.equal(lines.length, 3);
  assert.equal(lines[0], BUKU_KAS_CSV_HEADERS.join(","));
  assert.match(lines[1], /"'=SUM\(A1:A2\), ""stok beras"""/);
  assert.match(lines[1], /BLI-202612-0010,Pembelian,Pembelian Stok Unit Usaha/);
  assert.match(lines[1], /Budi,Pengurus,0,150000,850000,Tercatat/);
  assert.match(lines[2], /JUAL-202612-0020,Penjualan,Penjualan,Penjualan harian,Sari,Pengelola,200000,0,1050000,Tercatat/);
});
