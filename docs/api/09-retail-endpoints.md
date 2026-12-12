# Endpoint yang Dibutuhkan — Swalayan, Stok, dan Buku Kas

> Konsumen: `clients/web` → area Pengelola Unit Swalayan, Pengurus, dan Pengawas
> Sumber: Flow 22 (Buku Kas Otomatis), Flow 23 (Pembelian Stok), Flow 24 (Audit Buku Kas), serta hasil meet
> Relasi: dokumen ini **menambah**, bukan mengganti, kontrak `07-unit-usaha-endpoints.md`
> Status: kontrak frontend + mock; route ini belum terdaftar pada backend Go.

## 1. Batasan dan Keputusan

- Backend Go dan migrasi database tidak termasuk pekerjaan frontend saat ini.
- Semua nominal berupa integer Rupiah dan semua kuantitas berupa integer positif.
- Saldo, subtotal, total, stok, HPP, laba, dan rekonsiliasi dihitung backend.
- Pembelian stok menggunakan saldo Buku Kas unit. Pembelian tidak memotong akun simpanan anggota secara langsung.
- Buku Kas bersifat append-only. Koreksi dilakukan dengan reversal, bukan edit atau hapus.
- `Idempotency-Key` wajib untuk pembelian, penjualan, dan reversal.
- Pengelola hanya boleh mengakses unit yang ditetapkan kepadanya. Backend harus memvalidasi scope; ID pada path bukan bukti kewenangan.
- Endpoint lama `/unit-kerja` dan seluruh kontrak pada `07-unit-usaha-endpoints.md` tetap kompatibel.

## 2. Ringkasan Endpoint

### A. Endpoint wajib — Flow 23 Pembelian Stok

| # | Method & Path | Status | Kegunaan |
|---|---|---|---|
| 1 | `GET /koperasi/:idKoperasi/unit-usaha/:idUnit/barang` | Baru — wajib | Cari barang dan lihat stok/harga aktif |
| 2 | `POST /koperasi/:idKoperasi/unit-usaha/:idUnit/barang` | Baru — wajib | Membuat barang saat belum ada |
| 3 | `GET /koperasi/:idKoperasi/unit-usaha/:idUnit/barang/:idBarang` | Baru — wajib | Detail barang, harga, dan stok |
| 4 | `PATCH /koperasi/:idKoperasi/unit-usaha/:idUnit/barang/:idBarang` | Baru — wajib | Ubah master barang atau harga jual aktif |
| 5 | `GET /koperasi/:idKoperasi/unit-usaha/:idUnit/pembelian` | Baru — wajib | Riwayat pembelian stok |
| 6 | `POST /koperasi/:idKoperasi/unit-usaha/:idUnit/pembelian` | Baru — wajib | Simpan pembelian beserta rincian item secara atomik |
| 7 | `GET /koperasi/:idKoperasi/unit-usaha/:idUnit/pembelian/:idPembelian` | Baru — wajib | Detail pemasok, faktur, item, dan efek Buku Kas |
| 8 | `POST /koperasi/:idKoperasi/unit-usaha/:idUnit/pembelian/:idPembelian/reversal` | Baru — wajib | Membalik pembelian, stok, dan Buku Kas secara auditabel |
| 9 | `GET /koperasi/:idKoperasi/unit-usaha/:idUnit/stok` | Baru — wajib | Daftar saldo stok per barang |
| 10 | `GET /koperasi/:idKoperasi/unit-usaha/:idUnit/stok/mutasi` | Baru — wajib | Ledger mutasi stok |

### B. Endpoint wajib — Flow 22/24 Buku Kas

| # | Method & Path | Status | Kegunaan |
|---|---|---|---|
| 11 | `GET /koperasi/:idKoperasi/buku-kas/ringkasan` | Baru — wajib | Saldo, total debit, dan total kredit |
| 12 | `GET /koperasi/:idKoperasi/buku-kas` | Baru — wajib | Ledger Buku Kas untuk Pengurus/Pengawas |
| 13 | `GET /koperasi/:idKoperasi/buku-kas/:idBaris` | Baru — wajib | Detail sumber transaksi satu baris Buku Kas |
| 13a | `GET /koperasi/:idKoperasi/buku-kas/pelaku` | Baru — wajib untuk filter UI | Opsi pelaku Buku Kas berupa ID internal dan nama; dapat difilter `id_unit_usaha` |

Pencatatan manual operasional tidak dilakukan melalui endpoint mutasi langsung Buku Kas. Pengurus memakai endpoint transaksi unit yang sudah didefinisikan pada dokumen 07: `POST /koperasi/:idKoperasi/unit-usaha/:idUnit/transaksi`. Transaksi tersebut menambahkan satu baris Buku Kas secara atomik. Kategori yang mengandung setoran/penarikan simpanan anggota **tidak boleh** disediakan pada form ini karena menjadi tanggung jawab modul Simpanan & Tagihan.

### C. Endpoint lanjutan — Penjualan Swalayan

Untuk penjualan anggota, request wajib memakai pasangan `jenis_pelanggan: "Anggota"` dan `id_anggota` aktif pada koperasi yang sama. Penjualan umum memakai `jenis_pelanggan: "Umum"` dan `id_anggota: null`; backend tidak boleh mengabaikan kombinasi yang bertentangan. Respons daftar/detail menyimpan snapshot `pelanggan.{jenis,id_anggota,no_anggota,nama}`. Filter daftar dapat menerima `jenis_pelanggan` dan `id_anggota`. Reversal mempertahankan snapshot pelanggan untuk audit, tetapi transaksi asal tidak masuk agregasi aktivitas anggota/SHU.

| # | Method & Path | Status | Kegunaan |
|---|---|---|---|
| 14 | `GET /koperasi/:idKoperasi/unit-usaha/:idUnit/penjualan` | Baru — wajib sebelum fitur penjualan | Riwayat penjualan |
| 15 | `POST /koperasi/:idKoperasi/unit-usaha/:idUnit/penjualan` | Baru — wajib sebelum fitur penjualan | Catat penjualan, kurangi stok, tambah Buku Kas |
| 16 | `GET /koperasi/:idKoperasi/unit-usaha/:idUnit/penjualan/:idPenjualan` | Baru — wajib sebelum fitur penjualan | Detail item, HPP, dan laba |
| 17 | `POST /koperasi/:idKoperasi/unit-usaha/:idUnit/penjualan/:idPenjualan/reversal` | Baru — wajib sebelum fitur penjualan | Balik penjualan, stok, dan Buku Kas |

### D. Endpoint opsional — Master Pemasok

| # | Method & Path | Status | Kegunaan |
|---|---|---|---|
| 18 | `GET /koperasi/:idKoperasi/pemasok` | Baru — opsional | Opsi pemasok tersimpan |
| 19 | `POST /koperasi/:idKoperasi/pemasok` | Baru — opsional | Membuat master pemasok |
| 20 | `PATCH /koperasi/:idKoperasi/pemasok/:idPemasok` | Baru — opsional | Ubah/nonaktifkan pemasok |

Flow 23 hanya mensyaratkan teks `pemasok (beli dari mana)`. Karena itu pembelian tetap menerima `nama_pemasok` tanpa mewajibkan master pemasok. `id_pemasok` menjadi referensi opsional. Respons daftar pemasok juga menyertakan `unit_usaha[]` (ID dan nama unit unik) yang dibentuk dari histori pembelian dengan `id_pemasok` tersebut; pembelian free-text tidak ditebak sebagai penggunaan master pemasok.

---

## 3. Permission

| Kode | Penggunaan |
|---|---|
| `unit_usaha.barang.view` | Melihat master barang dan stok |
| `unit_usaha.barang.manage` | Membuat/mengubah master barang dan harga jual |
| `unit_usaha.pembelian.view` | Melihat pembelian unit |
| `unit_usaha.pembelian.create` | Mencatat pembelian stok |
| `unit_usaha.pembelian.reverse` | Membalik pembelian; normalnya Pengurus |
| `unit_usaha.penjualan.view` | Melihat penjualan unit |
| `unit_usaha.penjualan.create` | Mencatat penjualan |
| `unit_usaha.penjualan.reverse` | Membalik penjualan; normalnya Pengurus |
| `buku_kas.view` | Melihat Buku Kas sesuai scope peran |
| `buku_kas.export` | Ekspor Buku Kas; Pengurus saja sesuai Flow 24 |
| `pemasok.manage` | Mengelola master pemasok opsional |

Aturan peran:

- **Pengurus:** lintas unit, dapat ekspor dan melakukan reversal bila memiliki permission.
- **Pengelola:** hanya unit yang ditetapkan; tidak boleh mengubah ID unit melalui request.
- **Pengawas:** Buku Kas read-only, tanpa ekspor, dan respons menyertakan metadata watermark.

---

## 4. Bentuk Data Utama

### 4.1 Barang

```json
{
  "id_barang": 31,
  "kode_barang": "BRG-IND-001",
  "nama_barang": "Indomie Goreng",
  "merek": "Indomie",
  "jenis": "Mi instan",
  "varian": "Goreng",
  "ukuran": "85 gram",
  "satuan": "bungkus",
  "harga_jual_aktif": 3500,
  "stok_saat_ini": 48,
  "status": "Aktif",
  "updated_at": "2026-11-12T20:00:00+07:00"
}
```

`merek`, `jenis`, `varian`, dan `ukuran` memenuhi kebutuhan tiga level produk dari meet tanpa memaksa klasifikasi yang belum disepakati. Semua field tersebut boleh `null`; identitas minimum adalah `kode_barang`, `nama_barang`, dan `satuan`.

### 4.2 Pembelian

```json
{
  "id_pembelian": 72,
  "no_referensi": "BELI/2026/11/0072",
  "unit": { "id_unit_usaha": 4, "nama_unit": "Unit Swalayan" },
  "tanggal_pembelian": "2026-11-12",
  "pemasok": { "id_pemasok": null, "nama": "Toko Grosir Makmur" },
  "nomor_faktur": "INV-442",
  "total_pembelian": 250000,
  "status": "Tercatat",
  "items": [
    {
      "id_detail": 101,
      "barang": {
        "id_barang": 31,
        "kode_barang": "BRG-IND-001",
        "nama_barang": "Indomie Goreng"
      },
      "jumlah": 50,
      "harga_beli_per_unit": 3000,
      "harga_jual_ditetapkan": 3500,
      "subtotal": 150000
    }
  ],
  "baris_buku_kas": {
    "id_baris": 511,
    "debit": 0,
    "kredit": 250000,
    "saldo_setelah": 9750000
  },
  "dicatat_oleh": { "id_user": 15, "nama": "Siti Aminah", "peran": "Pengelola" },
  "created_at": "2026-11-12T20:00:00+07:00"
}
```

### 4.3 Baris Buku Kas

```json
{
  "id_baris": 511,
  "tanggal": "2026-11-12",
  "keterangan": "Pembelian stok INV-442",
  "kategori": "Pembelian Stok Unit Usaha",
  "pelaku": { "id_user": 15, "nama": "Siti Aminah", "peran": "Pengelola" },
  "debit": 0,
  "kredit": 250000,
  "saldo_setelah": 9750000,
  "sumber": {
    "jenis": "Pembelian",
    "id_transaksi": 72,
    "no_referensi": "BELI/2026/11/0072"
  },
  "status": "Tercatat",
  "created_at": "2026-11-12T20:00:00+07:00"
}
```

Nilai `sumber.jenis` adalah discriminated union: `Simpanan`, `Penarikan`, `Pembelian`, `Penjualan`, atau `Pembalikan`.

---

## 5. Detail Endpoint Pembelian Stok

### 5.1 `GET /koperasi/:idKoperasi/unit-usaha/:idUnit/barang`

**Auth:** `unit_usaha.barang.view`

**Query:** `?q=indomie&status=Aktif&stok=tersedia&page=1&limit=20`

Mengembalikan daftar `Barang` dengan pagination. `q` mencari kode dan nama. Filter `stok` menerima `tersedia`, `habis`, atau `menipis`. Ambang `menipis` harus berasal dari konfigurasi backend, bukan dihitung frontend.

### 5.2 `POST /koperasi/:idKoperasi/unit-usaha/:idUnit/barang`

**Auth:** `unit_usaha.barang.manage`

```json
{
  "kode_barang": "BRG-IND-001",
  "nama_barang": "Indomie Goreng",
  "merek": "Indomie",
  "jenis": "Mi instan",
  "varian": "Goreng",
  "ukuran": "85 gram",
  "satuan": "bungkus",
  "harga_jual_aktif": 3500
}
```

Barang baru selalu memiliki `stok_saat_ini: 0`. Stok tidak boleh disetel melalui endpoint master barang.

**Response:** `201`.
**Error:** `BARANG_EXISTS` 409 untuk kode yang sama pada unit tersebut.

### 5.3 `GET /koperasi/:idKoperasi/unit-usaha/:idUnit/barang/:idBarang`

**Auth:** `unit_usaha.barang.view`

Mengembalikan master barang, stok saat ini, harga jual aktif, dan waktu mutasi terakhir.

### 5.4 `PATCH /koperasi/:idKoperasi/unit-usaha/:idUnit/barang/:idBarang`

**Auth:** `unit_usaha.barang.manage`

Partial update. Tidak menerima field stok. Penonaktifan tidak menghapus histori pembelian, penjualan, atau mutasi.

### 5.5 `GET /koperasi/:idKoperasi/unit-usaha/:idUnit/pembelian`

**Auth:** `unit_usaha.pembelian.view`

**Query:** `?dari=2026-11-01&sampai=2026-11-30&id_pemasok=2&q=INV-442&status=Tercatat&page=1&limit=20`

Mencari nomor referensi, nomor faktur, atau nama pemasok. Respons list menyertakan total dan jumlah item, tetapi rincian item lengkap hanya ada pada endpoint detail.

### 5.6 `POST /koperasi/:idKoperasi/unit-usaha/:idUnit/pembelian`

**Auth:** `unit_usaha.pembelian.create`
**Header wajib:** `Idempotency-Key: <intent-key>`

```json
{
  "tanggal_pembelian": "2026-11-12",
  "id_pemasok": null,
  "nama_pemasok": "Toko Grosir Makmur",
  "nomor_faktur": "INV-442",
  "items": [
    {
      "id_barang": 31,
      "jumlah": 50,
      "harga_beli_per_unit": 3000,
      "harga_jual_baru": 3500
    },
    {
      "id_barang": 32,
      "jumlah": 20,
      "harga_beli_per_unit": 5000,
      "harga_jual_baru": null
    }
  ]
}
```

Backend wajib menjalankan satu transaksi atomik:

1. validasi unit aktif dan scope Pengelola;
2. validasi minimal satu item, barang aktif, jumlah/harga beli integer positif;
3. hitung setiap `subtotal = jumlah × harga_beli_per_unit` dan `total_pembelian`;
4. kunci dan periksa saldo Buku Kas unit;
5. simpan header dan rincian pembelian;
6. tambah stok setiap barang dan buat mutasi `Pembelian`;
7. bila `harga_jual_baru` tidak `null`, perbarui harga jual aktif dan simpan histori harga;
8. buat baris Buku Kas `debit = 0`, `kredit = total_pembelian`;
9. buat audit log;
10. commit seluruh perubahan atau rollback seluruhnya.

Frontend tidak mengirim subtotal maupun total otoritatif. Nilai tampilan sebelum konfirmasi hanya pratinjau.

**Response:** `201`, bentuk lengkap `Pembelian`.
**Error:**

- `SALDO_BUKU_KAS_TIDAK_CUKUP` 409, dengan detail `saldo_saat_ini`, `total_pembelian`, dan `kekurangan`;
- `BARANG_NOT_FOUND` 404;
- `BARANG_NONAKTIF` 409;
- `UNIT_USAHA_NONAKTIF` 409;
- `DUPLICATE_INVOICE` 409 bila kebijakan faktur unik diaktifkan;
- `MISSING_IDEMPOTENCY_KEY` 400;
- `IDEMPOTENCY_KEY_REUSED` 422;
- `REQUEST_IN_PROGRESS` 409.

Jika saldo tidak cukup, versi pertama **menolak tanpa menyimpan apa pun**. Alur persetujuan Pengurus pada Flow 23 diperlakukan sebagai pengembangan terpisah agar status transaksi setengah jadi tidak tercampur dengan pembelian tercatat.

### 5.7 `GET /koperasi/:idKoperasi/unit-usaha/:idUnit/pembelian/:idPembelian`

**Auth:** `unit_usaha.pembelian.view`

Mengembalikan pembelian, rincian item, pemasok, baris Buku Kas, aktor, audit ringkas, serta data reversal bila ada.

### 5.8 `POST /koperasi/:idKoperasi/unit-usaha/:idUnit/pembelian/:idPembelian/reversal`

**Auth:** `unit_usaha.pembelian.reverse`
**Header wajib:** `Idempotency-Key`

```json
{ "alasan": "Nomor faktur dan jumlah barang salah" }
```

Backend membuat reversal atomik tanpa mengubah atau menghapus pembelian asli:

- status pembelian asli menjadi `Dibalik`;
- stok berkurang sesuai item pembelian;
- mutasi stok `Pembalikan Pembelian` dibuat;
- Buku Kas mendapat baris pembalik: `debit = total_pembelian`, `kredit = 0`;
- relasi ke transaksi asli dan audit log disimpan.

Reversal ditolak dengan `STOK_TIDAK_CUKUP_UNTUK_REVERSAL` 409 bila stok barang sudah terjual atau berkurang sehingga tidak cukup. Backend tidak boleh membuat stok negatif.

### 5.9 `GET /koperasi/:idKoperasi/unit-usaha/:idUnit/stok`

**Auth:** `unit_usaha.barang.view`

**Query:** `?q=indomie&status=tersedia&page=1&limit=20`

Mengembalikan per barang: identitas, satuan, `stok_saat_ini`, harga jual aktif, nilai persediaan server-calculated, dan waktu mutasi terakhir.

### 5.10 `GET /koperasi/:idKoperasi/unit-usaha/:idUnit/stok/mutasi`

**Auth:** `unit_usaha.barang.view`

**Query:** `?id_barang=31&jenis=Pembelian&dari=2026-11-01&sampai=2026-11-30&page=1&limit=20`

```json
{
  "id_mutasi": 901,
  "barang": { "id_barang": 31, "kode_barang": "BRG-IND-001", "nama_barang": "Indomie Goreng" },
  "jenis": "Pembelian",
  "jumlah_masuk": 50,
  "jumlah_keluar": 0,
  "stok_setelah": 48,
  "sumber": { "jenis": "Pembelian", "id_transaksi": 72, "no_referensi": "BELI/2026/11/0072" },
  "created_at": "2026-11-12T20:00:00+07:00"
}
```

Mutasi tidak dapat dibuat, diedit, atau dihapus langsung oleh frontend.

---

## 6. Detail Endpoint Buku Kas

### 6.1 `GET /koperasi/:idKoperasi/buku-kas/ringkasan`

**Auth:** `buku_kas.view`

**Query:** `?id_unit_usaha=4&dari=2026-11-01&sampai=2026-11-30&as_of=2026-11-12`

```json
{
  "success": true,
  "data": {
    "as_of": "2026-11-12T23:59:59+07:00",
    "saldo_awal": 9000000,
    "total_debit": 1500000,
    "total_kredit": 750000,
    "saldo_sekarang": 9750000,
    "versi_perhitungan": "buku-kas-v1"
  }
}
```

Semua angka dihitung backend. Pengelola hanya boleh meminta unit miliknya.

### 6.2 `GET /koperasi/:idKoperasi/buku-kas`

**Auth:** `buku_kas.view`

**Query:** `?id_unit_usaha=4&dari=2026-11-01&sampai=2026-11-30&kategori=Pembelian%20Stok%20Unit%20Usaha&sisi=Kredit&id_pelaku=15&q=INV-442&page=1&limit=20`

Mengikuti Flow 24: tabel memuat tanggal, keterangan, kategori, pelaku, debit, kredit, dan saldo. Urutan wajib deterministik: `tanggal ASC`, lalu `created_at ASC`, lalu `id_baris ASC`.

Respons Pengawas menyertakan:

```json
{
  "access": {
    "read_only": true,
    "can_export": false,
    "watermark": "PENGAWAS — HANYA BACA"
  }
}
```

Endpoint ekspor tidak ditambahkan sampai format file disepakati. Permission `buku_kas.export` tetap dicantumkan agar kontrak akses tidak perlu diubah nanti.

### 6.3 `GET /koperasi/:idKoperasi/buku-kas/:idBaris`

**Auth:** `buku_kas.view`

Mengembalikan `BarisBukuKas` dan satu objek detail berdasarkan `sumber.jenis`:

- `Simpanan` → detail transaksi simpanan + referensi kwitansi;
- `Pembelian` → pemasok + rincian barang;
- `Penjualan` → rincian barang + HPP/laba;
- `Pembalikan` → transaksi asal, alasan, aktor, dan waktu reversal.

Cabang `Pembalikan` ditambahkan untuk menutup gap antara Flow 22 dan Flow 24.

Tidak tersedia endpoint `POST`, `PATCH`, atau `DELETE` langsung ke Buku Kas. Baris hanya dibuat oleh transaksi sumber.

Untuk transaksi operasional manual, sumber baris adalah `Transaksi Unit`. Setoran simpanan tetap bersumber dari `Simpanan` dan hanya dibuat oleh modul Simpanan & Tagihan.

---

## 7. Endpoint Penjualan (Tahap Setelah Pembelian Stok)

Kontrak penjualan mengikuti pola pembelian:

- `GET .../penjualan` — filter tanggal, status, dan pencarian referensi;
- `POST .../penjualan` — item berisi `id_barang`, `jumlah`, dan `harga_jual_per_unit`;
- `GET .../penjualan/:idPenjualan` — detail item, total, HPP, laba, dan Buku Kas;
- `POST .../penjualan/:idPenjualan/reversal` — tambah stok dan buat baris kas pembalik.

Contoh create:

```json
{
  "tanggal_penjualan": "2026-11-12",
  "metode": "Tunai",
  "referensi_eksternal": null,
  "items": [
    { "id_barang": 31, "jumlah": 2, "harga_jual_per_unit": 3500 }
  ]
}
```

Efek atomik:

1. validasi dan kunci stok;
2. kurangi stok tanpa mengizinkan nilai negatif;
3. simpan penjualan dan detail;
4. hitung HPP memakai metode yang ditetapkan backend;
5. hitung laba `total_penjualan − total_hpp`;
6. buat Buku Kas `debit = total_penjualan`, `kredit = 0`;
7. simpan audit log.

Metode HPP yang disepakati untuk kontrak ini adalah **rata-rata tertimbang bergerak**. HPP per unit ditangkap saat penjualan dicatat sehingga pembelian berikutnya tidak mengubah HPP atau laba historis. Frontend tidak menghitung laba dari harga beli terakhir.

---

## 8. Format Respons dan Error

Semua endpoint mengikuti envelope yang sudah dipakai project:

```json
{
  "success": false,
  "error": {
    "code": "SALDO_BUKU_KAS_TIDAK_CUKUP",
    "message": "Saldo Buku Kas unit tidak cukup untuk pembelian ini.",
    "details": {
      "saldo_saat_ini": 100000,
      "total_pembelian": 250000,
      "kekurangan": 150000
    }
  }
}
```

Kode utama:

- `VALIDATION_ERROR`
- `UNIT_USAHA_NOT_FOUND`, `UNIT_USAHA_NONAKTIF`
- `BARANG_NOT_FOUND`, `BARANG_EXISTS`, `BARANG_NONAKTIF`
- `PEMBELIAN_NOT_FOUND`, `PEMBELIAN_ALREADY_REVERSED`
- `PENJUALAN_NOT_FOUND`, `PENJUALAN_ALREADY_REVERSED`
- `SALDO_BUKU_KAS_TIDAK_CUKUP`
- `STOK_TIDAK_CUKUP`, `STOK_TIDAK_CUKUP_UNTUK_REVERSAL`
- `DUPLICATE_INVOICE`
- `MISSING_IDEMPOTENCY_KEY`, `IDEMPOTENCY_KEY_REUSED`, `REQUEST_IN_PROGRESS`
- `UNAUTHORIZED`, `FORBIDDEN`

Idempotency mengikuti kontrak `07-unit-usaha-endpoints.md`: key diklaim atomik, disimpan bersama hash payload, payload identik me-replay respons, payload berbeda ditolak `422`, dan request yang masih berjalan menghasilkan `409`.

---

## 9. Checklist Handoff Backend

- [ ] Tambahkan permission retail dan Buku Kas, lalu seed sesuai peran.
- [ ] Terapkan tenant isolation `idKoperasi` pada seluruh query.
- [ ] Validasi unit Pengelola dari server, bukan dari ID kiriman frontend.
- [ ] Simpan uang sebagai integer Rupiah dan jumlah barang sebagai integer positif.
- [ ] Buat pembelian, detail, stok, mutasi, Buku Kas, dan audit dalam satu transaksi database.
- [ ] Kunci saldo kas/stok pada operasi yang berpotensi race.
- [ ] Jangan menerima subtotal, total, saldo, HPP, atau laba sebagai nilai otoritatif dari frontend.
- [ ] Larang stok negatif dan mutasi stok langsung dari frontend.
- [ ] Gunakan reversal; jangan edit/hapus transaksi atau Buku Kas yang sudah tercatat.
- [ ] Hormati `Idempotency-Key` secara atomik dan simpan hash payload.
- [ ] Sediakan urutan Buku Kas yang deterministik.
- [ ] Pertahankan kontrak `/unit-kerja` dan seluruh endpoint pada dokumen 07.
- [ ] Catat audit untuk master barang, perubahan harga, pembelian, penjualan, dan reversal.

## 10. Keputusan yang Masih Perlu Konfirmasi

1. Apakah nomor faktur wajib unik per koperasi, per unit, per pemasok, atau boleh duplikat?
2. Jika saldo Buku Kas tidak cukup, apakah selalu ditolak atau dibuat pengajuan persetujuan Pengurus?
3. ~~Metode HPP penjualan~~ — diputuskan: rata-rata tertimbang bergerak.
4. Apakah harga jual boleh berbeda saat transaksi dari `harga_jual_aktif`?
5. Apakah Pengawas benar-benar tidak boleh ekspor seperti Flow 24?
6. Apakah master pemasok diperlukan pada MVP, atau teks `nama_pemasok` sudah cukup?
