# Gap Analysis: Aktivitas Anggota pada Penjualan Toko

## Sudah tersedia

- Form membedakan pelanggan `Umum` dan `Anggota`.
- Pemilih anggota hanya menerima anggota aktif.
- Payload mengirim `jenis_pelanggan` dan `id_anggota` secara eksplisit.
- Konfirmasi dan pesan sukses menampilkan identitas anggota.
- Detail penjualan menyimpan snapshot nama/nomor anggota.
- Reversal mempertahankan transaksi asli serta snapshot pelanggan.
- Unit test `pelangganPenjualan()` mencakup umum, anggota aktif, kosong, dan tidak aktif.

## Gap yang ditutup

- Daftar penjualan sebelumnya tidak menampilkan jenis/identitas pelanggan. Kolom Pelanggan ditambahkan agar transaksi anggota dapat ditelusuri tanpa membuka setiap detail.
- Agregat SHU mock mengecualikan penjualan umum dan transaksi berstatus `Dibalik`.

## Tetap menjadi tanggung jawab backend

- Validasi anggota berada pada koperasi yang sama.
- Validasi status anggota pada tanggal transaksi historis.
- Agregasi resmi untuk informasi SHU.
