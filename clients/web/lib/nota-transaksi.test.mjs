import assert from "node:assert/strict";
import test from "node:test";

import {
  bangunHtmlNotaPembelian,
  bangunHtmlNotaPenjualan,
  namaFileNota,
} from "./nota-transaksi.ts";

test("bangunHtmlNotaPembelian renders items, total, and escapes HTML", () => {
  const html = bangunHtmlNotaPembelian(
    {
      id_pembelian: 5,
      no_referensi: "BLI-202612-0005",
      unit: { id_unit_usaha: 2, nama_unit: "Toko <Utama>" },
      tanggal_pembelian: "2026-12-21",
      pemasok: { id_pemasok: 1, nama: "PT Grosir & Co" },
      nomor_faktur: "INV-01",
      total_pembelian: 120000,
      status: "Tercatat",
      items: [
        {
          id_detail: 1,
          barang: { id_barang: 10, kode_barang: "BRG-10", nama_barang: "Beras <script>alert(1)</script>" },
          jumlah: 2,
          harga_beli_per_unit: 60000,
          subtotal: 120000,
          harga_jual_baru: null,
        },
      ],
      baris_buku_kas: { id_baris: 99, debit: 0, kredit: 120000, saldo_setelah: 500000 },
      dicatat_oleh: { id_user: 3, nama: "Admin", peran: "Pengurus" },
      created_at: "2026-12-21T06:00:00Z",
    },
    { namaKoperasi: "Koperasi Maju" },
  );

  assert.match(html, /NOTA PEMBELIAN STOK/);
  assert.match(html, /BLI-202612-0005/);
  assert.match(html, /Koperasi Maju/);
  assert.match(html, /PT Grosir &amp; Co/);
  assert.match(html, /Toko &lt;Utama&gt;/);
  assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);
  assert.match(html, /@media print/);
  assert.equal(namaFileNota("nota-pembelian", "BLI/2026 12"), "nota-pembelian-BLI-2026-12.html");
});

test("bangunHtmlNotaPenjualan renders member customer and reversal note without HPP leak", () => {
  const html = bangunHtmlNotaPenjualan({
    id_penjualan: 9,
    no_referensi: "JUAL-202612-0009",
    unit: { id_unit_usaha: 2, nama_unit: "Toko Utama" },
    tanggal_penjualan: "2026-12-21",
    metode: "Tunai",
    pelanggan: { jenis: "Anggota", id_anggota: 7, no_anggota: "ANG-007", nama: "Sari" },
    referensi_eksternal: "POS-9",
    total_penjualan: 50000,
    total_hpp: 35000,
    laba: 15000,
    status: "Dibalik",
    items: [
      {
        id_detail: 1,
        barang: { id_barang: 1, kode_barang: "BRG-1", nama_barang: "Gula" },
        jumlah: 2,
        harga_jual_per_unit: 25000,
        subtotal: 50000,
        hpp_per_unit: 17500,
        total_hpp: 35000,
        laba: 15000,
      },
    ],
    baris_buku_kas: { id_baris: 100, debit: 50000, kredit: 0, saldo_setelah: 550000 },
    dicatat_oleh: { id_user: 4, nama: "Kasir", peran: "Pengelola" },
    pembalikan: {
      no_referensi: "BALIK-JUAL-202612-0001",
      alasan: "Salah input qty",
      dibalik_oleh: { id_user: 3, nama: "Ketua" },
      dibalik_pada: "2026-12-21T07:00:00Z",
    },
    created_at: "2026-12-21T06:30:00Z",
  });

  assert.match(html, /NOTA PENJUALAN/);
  assert.match(html, /Sari \(ANG-007\)/);
  assert.match(html, /BALIK-JUAL-202612-0001/);
  assert.match(html, /Salah input qty/);
  assert.doesNotMatch(html, /35\.000/);
  assert.doesNotMatch(html, /HPP/);
});
