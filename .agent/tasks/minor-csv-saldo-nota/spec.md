# Spec: Perbaikan CSV Lengkap, Validasi Modal > Pengeluaran, dan Nota Transaksi Jual Beli

## Ringkasan
Menyelesaikan 3 fitur minor lintas backend dan frontend:
1. Memperbaiki format & kelengkapan ekspor CSV (Buku Kas dan SHU) agar menampilkan seluruh data sesuai filter aktif.
2. Menambahkan validasi saldo/modal ≥ pengeluaran pada transaksi operasional unit (Buku Kas) di backend dan frontend, serta menonaktifkan tombol konfirmasi pembelian jika saldo tidak mencukupi.
3. Menambahkan fitur nota transaksi jual beli (pembelian & penjualan) yang dapat dicetak (`window.print`) dan disimpan (unduh file HTML siap cetak/simpan PDF).

## Acceptance Criteria

- **AC1 (CSV Buku Kas Lengkap):** `clients/web/lib/buku-kas-csv.ts` menyediakan `buatCsvBukuKas(rows)` dengan 11 kolom (`Tanggal`, `Referensi`, `Sumber Jenis`, `Kategori`, `Keterangan`, `Pelaku`, `Peran Pelaku`, `Debit`, `Kredit`, `Saldo Setelah`, `Status`), RFC 4180 escaping, dan perlindungan formula injection (`=`, `+`, `-`, `@`). `BukuKasWorkspace.tsx` mengambil seluruh halaman (`limit: 100` hingga `meta.total`) dengan UTF-8 BOM (`\uFEFF`) dan menampilkan status proses/error.
- **AC2 (CSV SHU Tidak Crash):** `ShuRingkasan` di `services/api/internal/models/shu.go` menserialisasi `periode` sebagai objek bersarang (`json:"periode"`), selaras dengan `clients/web/types/shu.ts` dan `clients/web/lib/shu-csv.ts`.
- **AC3 (Validasi Modal ≥ Pengeluaran Backend):** `UnitUsahaService.persistTransaksiTx` memeriksa `saldo >= in.Nominal` (menggunakan `repo.SaldoUnit` di dalam row lock `LockUnit`) untuk transaksi baru (`requireActive == true`) berjenis `Pengeluaran`, mengembalikan `ErrUnitUsahaSaldoTidakCukup` yang dipetakan `unit_usaha_handler.go` ke HTTP `409 SALDO_BUKU_KAS_TIDAK_CUKUP`. Transaksi pembalikan tetap dikecualikan agar koreksi audit selalu berjalan.
- **AC4 (Validasi Modal ≥ Pengeluaran Frontend):** `CatatKasDialog.tsx` dan `pengelola/transaksi/page.tsx` menampilkan saldo unit saat ini dan menolak pengiriman `Pengeluaran` bila nominal melebihi saldo (dengan pesan error inline di dalam dialog). `PembelianConfirmation.tsx` menonaktifkan tombol konfirmasi bila `balance < total`.
- **AC5 (Nota Transaksi Jual Beli — Simpan & Cetak):** `clients/web/lib/nota-transaksi.ts` menyediakan `bangunHtmlNotaPembelian`, `bangunHtmlNotaPenjualan`, `cetakNotaHtml`, dan `unduhNotaHtml` dengan HTML escaping aman terhadap XSS dan styling cetak hitam-putih (`@media print`). Tombol **Cetak Nota** dan **Simpan Nota** tersedia pada detail pembelian (`PembelianDetailDialog.tsx`), hasil simpan pembelian (`PembelianForm.tsx`), hasil simpan penjualan (`PenjualanForm.tsx`), detail penjualan Pengurus (`pengurus/unit-usaha/[id]/penjualan/page.tsx`), detail penjualan Pengawas (`PenjualanPengawas.tsx`), dan halaman penjualan Pengelola (`pengelola/penjualan/page.tsx`).
