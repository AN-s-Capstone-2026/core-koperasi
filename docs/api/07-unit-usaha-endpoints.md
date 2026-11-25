# Endpoint yang Dibutuhkan — Unit Usaha & Dana Koperasi

> Konsumen: `clients/web` → area Pengurus dan fitur transaksi pada area Pengelola
> Status: kontrak frontend + mock; route ini belum terdaftar pada backend Go.

## Ringkasan

| # | Method & Path | Status | Kegunaan |
|---|---|---|---|
| 1 | `GET /koperasi/:idKoperasi/unit-usaha` | Baru — wajib | Daftar unit usaha dengan filter dan pagination |
| 2 | `POST /koperasi/:idKoperasi/unit-usaha` | Baru — wajib | Tambah unit usaha |
| 3 | `GET /koperasi/:idKoperasi/unit-usaha/:idUnit` | Baru — wajib | Detail unit, Pengelola, dan ringkasan saldo |
| 4 | `PATCH /koperasi/:idKoperasi/unit-usaha/:idUnit` | Baru — wajib | Ubah profil atau status unit |
| 5 | `GET /koperasi/:idKoperasi/unit-usaha/:idUnit/ringkasan` | Baru — wajib | Ringkasan keuangan unit per periode |
| 5a | `GET /koperasi/:idKoperasi/jenis-unit-usaha` | Baru — wajib | Katalog jenis, label, deskripsi, dan preset modul untuk form unit |
| 6 | `GET /koperasi/:idKoperasi/pengelola` | Ubah — wajib | Daftar Pengelola untuk penugasan unit |
| 7 | `PATCH /koperasi/:idKoperasi/pengelola/:idPengelola` | Ubah — wajib | Tetapkan atau pindahkan unit Pengelola |
| 8 | `GET /me/pengelola` | Baru — wajib | Konteks unit dan permission Pengelola login |
| 9 | `GET /koperasi/:idKoperasi/unit-usaha/kategori-transaksi` | Baru — wajib | Opsi kategori pemasukan/pengeluaran |
| 10 | `GET /koperasi/:idKoperasi/unit-usaha/transaksi` | Baru — wajib | Riwayat transaksi lintas unit untuk Pengurus |
| 11 | `GET /koperasi/:idKoperasi/unit-usaha/:idUnit/transaksi` | Baru — wajib | Riwayat transaksi satu unit |
| 12 | `POST /koperasi/:idKoperasi/unit-usaha/:idUnit/transaksi` | Baru — wajib | Catat pemasukan atau pengeluaran |
| 13 | `GET /koperasi/:idKoperasi/unit-usaha/:idUnit/transaksi/:idTransaksi` | Baru — wajib | Detail transaksi dan pembalikan |
| 14 | `POST /koperasi/:idKoperasi/unit-usaha/:idUnit/transaksi/:idTransaksi/reversal` | Baru — wajib | Balikkan transaksi secara auditabel |
| 15 | `GET /koperasi/:idKoperasi/dana/ringkasan` | Baru — wajib | Total dana koperasi dan komponennya |

Semua endpoint memakai `middleware.AuthRequired`, isolasi tenant berdasarkan `idKoperasi`, serta format `response.OK` / `response.Fail`. Nilai uang berupa integer Rupiah.

## Permission

| Kode | Penggunaan |
|---|---|
| `unit_usaha.view` | Melihat unit dan ringkasan |
| `unit_usaha.manage` | Membuat, mengubah, menonaktifkan, dan menugaskan Pengelola |
| `unit_usaha.transaksi.view` | Melihat ledger unit |
| `unit_usaha.transaksi.create` | Mencatat transaksi |
| `unit_usaha.transaksi.reverse` | Membalikkan transaksi; normalnya Pengurus saja |
| `dana_koperasi.view` | Melihat total dana koperasi; Pengurus saja |

Pengurus tetap memiliki kewenangan seluruh unit. Pengelola hanya boleh mengakses `id_unit_usaha` yang ditetapkan kepadanya dan hanya aksi yang diizinkan. Backend wajib memvalidasi scope ini; parameter path bukan bukti kewenangan.

---

## A. Unit Usaha

### 1. `GET /koperasi/:idKoperasi/unit-usaha`

**Auth:** `unit_usaha.view`

**Query:** `?q=toko&jenis=TOKO_BARANG&status=Aktif&page=1&limit=20`

```json
{
  "success": true,
  "data": [
    {
      "id_unit_usaha": 4,
      "nama_unit": "Unit Toko",
      "jenis_utama": "TOKO_BARANG",
      "jenis_label": "Toko / Barang",
      "modul_aktif": ["BUKU_KAS", "TIM_PENGELOLA", "KATALOG_BARANG", "PEMBELIAN", "PENJUALAN", "INVENTARIS"],
      "deskripsi": "Penjualan kebutuhan anggota",
      "alamat": "Jl. Merdeka 10",
      "status": "Aktif",
      "saldo_saat_ini": 12500000,
      "jumlah_transaksi": 43,
      "pengelola": [
        {
          "id_pengelola": 7,
          "nip": "K-0007",
          "nama": "Siti Aminah",
          "posisi_fungsional": "Kepala Unit",
          "role_unit": "KEPALA_UNIT",
          "permissions_efektif": ["unit_usaha.view", "unit_usaha.transaksi.view"],
          "status": "Aktif"
        }
      ],
      "updated_at": "2026-11-08T09:00:00+07:00"
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 1 }
}
```

### 2. `POST /koperasi/:idKoperasi/unit-usaha`

**Auth:** `unit_usaha.manage`

```json
{
  "nama_unit": "Unit Toko",
  "jenis_utama": "TOKO_BARANG",
  "modul_aktif": ["BUKU_KAS", "TIM_PENGELOLA", "KATALOG_BARANG", "PEMBELIAN", "PENJUALAN", "INVENTARIS"],
  "deskripsi": "Penjualan kebutuhan anggota",
  "alamat": "Jl. Merdeka 10"
}
```

Membuat unit dengan `status: "Aktif"`. Nama unik per koperasi.

**Response:** `201`, bentuk data sama dengan detail unit.

**Error:** `VALIDATION_ERROR` 400, `UNIT_USAHA_EXISTS` 409.

### 3. `GET /koperasi/:idKoperasi/unit-usaha/:idUnit`

**Auth:** `unit_usaha.view`

Mengembalikan profil unit, seluruh Pengelola aktif beserta role/permission efektifnya, dan ringkasan periode berjalan. Pengelola hanya dapat meminta unit miliknya.

**Error:** `UNIT_USAHA_NOT_FOUND` 404, `FORBIDDEN` 403.

### 4. `PATCH /koperasi/:idKoperasi/unit-usaha/:idUnit`

**Auth:** `unit_usaha.manage`

```json
{
  "nama_unit": "Unit Toko Utama",
  "deskripsi": "Deskripsi baru",
  "status": "Nonaktif"
}
```

Partial update. Menonaktifkan unit tidak menghapus transaksi atau saldo historis. Unit nonaktif tidak dapat menerima transaksi baru.

**Error:** `UNIT_USAHA_NOT_FOUND` 404, `UNIT_USAHA_EXISTS` 409.

### 5. `GET /koperasi/:idKoperasi/unit-usaha/:idUnit/ringkasan`

**Auth:** `unit_usaha.view`

**Query:** `?dari=2026-11-01&sampai=2026-11-30`

```json
{
  "success": true,
  "data": {
    "id_unit_usaha": 4,
    "dari": "2026-11-01",
    "sampai": "2026-11-30",
    "saldo_awal": 10000000,
    "total_pemasukan": 4000000,
    "total_pengeluaran": 1500000,
    "saldo_akhir": 12500000,
    "jumlah_transaksi": 14
  }
}
```

Semua angka dihitung server; frontend tidak menghitung ulang saldo.

### 5a. `GET /koperasi/:idKoperasi/jenis-unit-usaha`

**Auth:** `unit_usaha.view`

Endpoint ini wajib karena form frontend mengambil pilihan jenis dan preset modul dari server, bukan meng-hardcode katalog.

```json
{
  "success": true,
  "data": [
    {
      "kode": "TOKO_BARANG",
      "nama": "Toko / Barang",
      "deskripsi": "Penjualan barang dan pengelolaan persediaan.",
      "modul_default": ["BUKU_KAS", "TIM_PENGELOLA", "KATALOG_BARANG", "PEMBELIAN", "PENJUALAN", "INVENTARIS"],
      "status": "Aktif"
    }
  ]
}
```

---

## B. Penugasan Pengelola

### 6. `GET /koperasi/:idKoperasi/pengelola`

**Auth:** `pengelola.view.all` atau `unit_usaha.manage`

Tambahkan dukungan query `status`, `id_unit_usaha`, `tanpa_unit`, `q`, `page`, dan `limit`. Respons ringkas menyertakan `id_unit_usaha` dan `nama_unit`.

### 7. `PATCH /koperasi/:idKoperasi/pengelola/:idPengelola`

**Auth:** `pengelola.manage` atau `unit_usaha.manage`

```json
{ "id_unit_usaha": 4, "id_template": "system:petugas-operasional" }
```

`id_unit_usaha: null` melepas penugasan. `id_template` opsional; bila dikirim, template harus berupa template sistem atau template milik koperasi yang sama. Perubahan unit atau template harus atomik dan diaudit. `role_unit` pada respons merupakan kode turunan dari template dan bukan input otoritatif. Satu Pengelola hanya memiliki satu unit aktif, sedangkan satu unit dapat memiliki banyak Pengelola.

**Error:** `PENGELOLA_NOT_FOUND` 404, `PENGELOLA_NONAKTIF` 409, `UNIT_USAHA_NOT_FOUND` 404, `UNIT_USAHA_NONAKTIF` 409.

### 8. `GET /me/pengelola`

**Auth:** authenticated Pengelola

```json
{
  "success": true,
  "data": {
    "id_pengelola": 7,
    "id_koperasi": 3,
    "status": "Aktif",
    "unit_usaha": { "id_unit_usaha": 4, "nama_unit": "Unit Toko" },
    "permissions": [
      "unit_usaha.view",
      "unit_usaha.transaksi.view",
      "unit_usaha.transaksi.create"
    ]
  }
}
```

Endpoint ini menjadi kontrak integrasi untuk workspace Pengelola yang dibuat terpisah.

---

## C. Transaksi Unit Usaha

### 9. `GET /koperasi/:idKoperasi/unit-usaha/kategori-transaksi`

**Auth:** `unit_usaha.transaksi.view`

**Query:** `?jenis=Pemasukan`

```json
{
  "success": true,
  "data": [
    { "id_kategori": 1, "kode": "PENJUALAN", "nama": "Penjualan", "jenis": "Pemasukan" }
  ]
}
```

Kategori berasal dari backend agar tidak di-hardcode frontend.

### 10. `GET /koperasi/:idKoperasi/unit-usaha/transaksi`

**Auth:** Pengurus + `unit_usaha.transaksi.view`

**Query:** `?id_unit_usaha=4&jenis=Pemasukan&id_kategori=1&dari=2026-11-01&sampai=2026-11-30&q=INV&page=1&limit=20`

Mengembalikan ledger lintas unit. Endpoint ini tidak tersedia bagi Pengelola biasa.

### 11. `GET /koperasi/:idKoperasi/unit-usaha/:idUnit/transaksi`

**Auth:** `unit_usaha.transaksi.view`

Query sama dengan #10 tanpa `id_unit_usaha`. Pengelola hanya boleh membuka unit yang ditetapkan kepadanya.

```json
{
  "success": true,
  "data": [
    {
      "id_transaksi": 91,
      "no_referensi": "UUT/2026/11/0091",
      "unit": { "id_unit_usaha": 4, "nama_unit": "Unit Toko" },
      "jenis": "Pemasukan",
      "kategori": { "id_kategori": 1, "nama": "Penjualan" },
      "nominal": 750000,
      "tanggal_transaksi": "2026-11-08",
      "metode": "Transfer",
      "referensi_eksternal": "INV-442",
      "deskripsi": "Penjualan mingguan",
      "status": "Tercatat",
      "dicatat_oleh": { "id_user": 15, "nama": "Siti Aminah", "peran": "Pengelola" },
      "created_at": "2026-11-08T09:00:00+07:00"
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 1 }
}
```

### 12. `POST /koperasi/:idKoperasi/unit-usaha/:idUnit/transaksi`

**Auth:** `unit_usaha.transaksi.create`

**Header wajib:** `Idempotency-Key: <intent-key>`

```json
{
  "jenis": "Pengeluaran",
  "id_kategori": 5,
  "nominal": 250000,
  "tanggal_transaksi": "2026-11-08",
  "metode": "Transfer",
  "referensi_eksternal": "BILL-018",
  "deskripsi": "Pembelian stok"
}
```

Nominal harus integer positif. Unit harus aktif. Klaim idempotency harus atomik dan menyimpan hash payload. Key sama + payload sama me-replay respons; payload berbeda menghasilkan `422 IDEMPOTENCY_KEY_REUSED`; request pertama masih berjalan menghasilkan `409 REQUEST_IN_PROGRESS`.

### 13. `GET /koperasi/:idKoperasi/unit-usaha/:idUnit/transaksi/:idTransaksi`

**Auth:** `unit_usaha.transaksi.view`

Mengembalikan detail lengkap. Bila dibalik, sertakan `pembalikan` berisi referensi, alasan, aktor, dan waktu.

### 14. `POST /koperasi/:idKoperasi/unit-usaha/:idUnit/transaksi/:idTransaksi/reversal`

**Auth:** `unit_usaha.transaksi.reverse` (Pengurus)

**Header wajib:** `Idempotency-Key`

```json
{ "alasan": "Nominal transaksi salah" }
```

Tidak menghapus atau mengubah nominal transaksi asli. Buat catatan pembalikan tertaut dan tandai transaksi asli `Dibalik`. Pembalikan kedua ditolak.

**Error:** `TRANSAKSI_NOT_FOUND` 404, `TRANSAKSI_ALREADY_REVERSED` 409.

---

## D. Dana Koperasi

### 15. `GET /koperasi/:idKoperasi/dana/ringkasan`

**Auth:** `dana_koperasi.view` (Pengurus)

**Query:** `?as_of=2026-11-08`

```json
{
  "success": true,
  "data": {
    "as_of": "2026-11-08T23:59:59+07:00",
    "mata_uang": "IDR",
    "total_dana_koperasi": 65000000,
    "total_simpanan_anggota": {
      "total": 50000000,
      "pokok": 10000000,
      "wajib": 30000000,
      "sukarela": 10000000
    },
    "dana_operasional_unit_usaha": {
      "total": 20000000,
      "per_unit": [
        { "id_unit_usaha": 4, "nama_unit": "Unit Toko", "saldo": 12500000 },
        { "id_unit_usaha": 5, "nama_unit": "Unit Jasa", "saldo": 7500000 }
      ]
    },
    "eliminasi_internal": 5000000,
    "versi_perhitungan": "dana-koperasi-v1"
  }
}
```

Rekonsiliasi: `65.000.000 = 50.000.000 + 20.000.000 - 5.000.000`. Backend mengirim headline otoritatif; frontend hanya menampilkan hasil dan komponennya.

---

## E. Format Error

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Anda tidak berwenang mengakses unit usaha ini.",
    "details": null
  }
}
```

Kode utama: `VALIDATION_ERROR`, `UNIT_USAHA_NOT_FOUND`, `UNIT_USAHA_EXISTS`, `UNIT_USAHA_NONAKTIF`, `PENGELOLA_NOT_FOUND`, `PENGELOLA_NONAKTIF`, `TRANSAKSI_NOT_FOUND`, `TRANSAKSI_ALREADY_REVERSED`, `MISSING_IDEMPOTENCY_KEY`, `IDEMPOTENCY_KEY_REUSED`, `REQUEST_IN_PROGRESS`, `UNAUTHORIZED`, dan `FORBIDDEN`.

## F. Kompatibilitas

### Revisi kontrak frontend: jenis, modul, dan tim pengelola

- `unit_kerja` dan `unit_usaha` merepresentasikan entity yang sama. `id_unit_usaha` pada kontrak ini dipetakan ke `unit_kerja.id_unit_kerja`; backend tidak membuat record bisnis kedua.
- `jenis` string bebas digantikan oleh `jenis_utama` berkode stabil: `TOKO_BARANG`, `SIMPAN_PINJAM`, `PEMASARAN`, `PRODUKSI_PENGOLAHAN`, atau `JASA`.
- `modul_aktif` terpisah dari `jenis_utama`. Jenis menyediakan preset awal, sedangkan modul aktif menentukan capability dan menu yang tersedia.
- `GET /koperasi/:idKoperasi/jenis-unit-usaha` adalah endpoint wajib (#5a) untuk katalog jenis, label, deskripsi, status, dan `modul_default`.
- Field `pengelola` pada daftar/detail unit berbentuk array. Satu unit dapat memiliki banyak Pengelola; satu Pengelola tetap memiliki maksimal satu unit aktif.
- Penugasan menerima `id_template`; response unit mengembalikan `role_unit` turunan, `access_template`, dan `permissions_efektif` per Pengelola. Versi awal memprioritaskan template daripada override permission individual.
- `layanan` adalah katalog layanan milik unit dan `akses_layanan` adalah status eligibility/keikutsertaan anggota. Keduanya bukan jenis unit, modul aktif, atau transaksi aktual.
- Frontend menampilkan menu berdasarkan `modul_aktif`, bukan perbandingan nama jenis. Backend tetap wajib menegakkan permission dan scope unit.

`GET /unit-kerja` dan `GET /koperasi/:idKoperasi/unit-kerja` tetap read-only dan hanya mengembalikan unit aktif untuk dropdown modul Anggota. Endpoint manajemen baru tidak mengubah field atau filter kontrak lama.

## G. Checklist Backend

- [ ] Tambahkan permission baru dan seed penetapannya untuk Pengurus/Pengelola.
- [ ] Terapkan isolasi `idKoperasi` pada seluruh query.
- [ ] Validasi unit Pengelola dari server, bukan dari pilihan frontend.
- [ ] Pastikan satu Pengelola hanya memiliki satu unit aktif.
- [ ] Gunakan integer untuk seluruh nominal.
- [ ] Klaim idempotency secara atomik dan bandingkan hash payload.
- [ ] Simpan pembalikan sebagai catatan baru; jangan hapus transaksi asli.
- [ ] Hitung saldo, ringkasan unit, dan total dana di backend.
- [ ] Sertakan eliminasi internal agar simpanan tidak dihitung ganda.
- [ ] Catat audit untuk CRUD unit, penugasan, transaksi, dan pembalikan.
- [ ] Pertahankan kontrak `/unit-kerja` yang sudah dipakai frontend.
