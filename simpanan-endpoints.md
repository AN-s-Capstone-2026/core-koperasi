# Spesifikasi Endpoint API — Simpanan & Tagihan

> **Konsumen:**
> - `clients/web` → `/dashboard/pengurus/simpanan` (Area Pengurus)
> - `clients/web` → `/dashboard/anggota/tagihan-simpanan` (Area Anggota)
>
> **Dokumen ini menyatukan:** `06-simpanan-endpoints.md`, `06-simpanan-perubahan-endpoint.md`, dan kebutuhan spesifik halaman **Tagihan & Simpanan (Dashboard Anggota)**.
> Seluruh keputusan desain (`Q1`–`Q4`) sudah final dan ditulis seragam di bawah ini.

---

## 1. Ringkasan Endpoint

### 1.1 Endpoint Baru Modul Simpanan (`S1`–`S13`)

| # | Method & Path | Status | Konsumen Utama | Kegunaan |
|---|---|---|---|---|
| **S1** | `GET /koperasi/:idKoperasi/simpanan/konfigurasi` | Wajib | Pengurus | Snapshot konfigurasi aktif + riwayat *effective-dated* |
| **S2** | `PUT /koperasi/:idKoperasi/simpanan/konfigurasi` | Wajib | Pengurus | Simpan/ubah nominal untuk satu `berlaku_mulai` (upsert) |
| **S3** | `GET /koperasi/:idKoperasi/simpanan/nominal-periode` | Wajib | Pengurus | Daftar override nominal per periode |
| **S4** | `PUT /koperasi/:idKoperasi/simpanan/nominal-periode/:periode` | Wajib | Pengurus | Override nominal satu periode untuk semua anggota koperasi |
| **S5** | `GET /koperasi/:idKoperasi/simpanan/tagihan` | Wajib | Pengurus | Daftar tagihan lintas anggota + `meta` pagination |
| **S6** | `GET /koperasi/:idKoperasi/simpanan/tagihan/ringkasan` | Wajib | Pengurus | Kartu ringkasan halaman Tagihan |
| **S7** | `GET /koperasi/:idKoperasi/simpanan/tagihan/matriks` | Wajib | Pengurus | Matriks "buku arisan" anggota × 12 bulan |
| **S8** | `GET /koperasi/:idKoperasi/anggota/:idAnggota/simpanan` | Wajib | **Anggota** & Pengurus | Tagihan (outstanding & lunas), saldo sukarela, dan 10 transaksi terbaru |
| **S9** | `POST /koperasi/:idKoperasi/simpanan/transaksi` | Wajib | Pengurus | Catat setoran pokok/wajib/sukarela + alokasi (idempoten) |
| **S10** | `GET /koperasi/:idKoperasi/simpanan/transaksi` | Wajib | **Anggota** & Pengurus | Riwayat transaksi lengkap + `meta` pagination |
| **S11** | `GET /koperasi/:idKoperasi/simpanan/transaksi/:idTransaksi` | Wajib | Pengurus | Detail transaksi + alokasi (bukti pembayaran) |
| **S12** | `POST /koperasi/:idKoperasi/simpanan/tagihan/generate` | Opsional | Pengurus | Generator tagihan manual (pengganti cron) |
| **S13** | `POST /koperasi/:idKoperasi/simpanan/konfigurasi/pratinjau` | Wajib | Pengurus | Hitung dampak perubahan nominal tanpa menulis data |

### 1.2 Endpoint Existing yang Terkait (Non-Breaking)

| Referensi | Method & Path | Perubahan |
|---|---|---|
| **#9** | `GET /koperasi/:idKoperasi/anggota` | Tambah 2 field opsional: `status_pengurus` & `jabatan_aktif` |
| **#14** | `GET /koperasi/:idKoperasi/jabatan` | Pastikan jabatan pengawas tersaring atau kirim field opsional `kategori` (`"Pengurus" \| "Pengawas"`) |
| **#15** | `POST /koperasi/:idKoperasi/anggota/:idAnggota/jabatan` | Tidak berubah (tolak duplikasi jabatan aktif dengan `409 JABATAN_AKTIF_DUPLICATE`) |
| **#16** | `PATCH /koperasi/:idKoperasi/anggota/:idAnggota/jabatan/:idJabatan` | Tidak berubah (PATCH berulang idempoten: `200` atau `409 INVALID_STATUS_TRANSITION`) |

> **Catatan Konvensi Path:** Seluruh endpoint di atas memakai prefix `/koperasi/:idKoperasi/...`. Pastikan backend dan frontend sepakat mengenai penggunaan prefix ini (pada sebagian route existing di `routes.go`, backend saat ini belum memakai prefix `/koperasi/:idKoperasi`).

---

## 2. Keputusan Desain & Ruang Lingkup (`Q1`–`Q4`)

| # | Topik | Keputusan Final | Dampak ke Kontrak |
|---|---|---|---|
| **Q1** | Cakupan override nominal per periode | **Satu nominal untuk semua anggota koperasi** pada periode tersebut | `S4` tanpa `id_anggota`; tabel `NOMINAL_SIMPANAN_PERIODE` ber-`PK(id_koperasi, periode)` |
| **Q2** | Rentang tagihan saat nominal pertama kali diisi (dari `0`) | **Mengikuti `berlaku_mulai`**; default bulan berjalan, pengurus boleh memilih bulan lampau (backfill) | Rentang generator (`S5`/`S12`): `max(bulan(tanggal_masuk), berlaku_mulai baris pertama)` → bulan berjalan |
| **Q3** | Dampak perubahan nominal ke tagihan lama | **Dihitung ulang** untuk tagihan **belum lunas** di jendela efektif; ditolak jika nominal baru `< terbayar`. Tagihan `Lunas` tidak disentuh | Perilaku `S2`/`S13` + error `409 NOMINAL_DI_BAWAH_TERBAYAR` |
| **Q4** | Penarikan simpanan sukarela | **Ditunda — di luar lingkup** | `S9` hanya menerima setoran (tanpa field `arah`); `arah: "Setor"` ditoleransi/diabaikan; `arah: "Tarik"` ditolak `400 VALIDATION_ERROR`; `S8` tidak mengirim `total_penarikan` (`saldo = total_setoran`); `S10` tanpa filter `arah`; error `SALDO_TIDAK_CUKUP` tidak dipakai |

---

## 3. Konvensi Umum & Aturan Bisnis

### 3.1 Envelope Respons

Sukses:

```json
{ "success": true, "data": {}, "message": "opsional" }
```

Gagal:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Pesan yang aman ditampilkan ke pengguna",
    "details": []
  }
}
```

`details` bersifat opsional dan hanya dikirim untuk error yang membutuhkan rincian per baris.

### 3.2 Tipe Data & Zona Waktu

| Data | Aturan |
|---|---|
| **Nominal** | **Integer rupiah**, tanpa desimal/float (termasuk total pada `S6` dan `S7`). `0` memiliki arti khusus (§3.4). |
| **Periode** | String `"YYYY-MM"`, dibandingkan langsung sebagai string (urutan leksikografis = kronologis). |
| **Tanggal** | String `"YYYY-MM-DD"`. |
| **Timestamp** | ISO-8601 UTC (`"2026-11-01T04:12:00Z"`). |
| **Zona waktu** | `Asia/Jakarta` untuk menentukan "hari ini", "bulan berjalan", dan jatuh tempo. |
| **`jenis_simpanan`** | `"Pokok"` \| `"Wajib"` \| `"Sukarela"`. Simpanan `"Sukarela"` **tidak** memiliki tagihan. |

### 3.3 Pagination

Semua endpoint daftar (`S3`, `S5`, `S7`, `S10`) wajib mengirim `meta` di level atas:

```json
"meta": { "page": 1, "limit": 20, "total": 148 }
```

`page` default `1`, `limit` default `20`, maksimum `100`.

### 3.4 Arti Nominal `0`

`nominal_pokok = 0` atau `nominal_wajib = 0` berarti **pengurus belum mengatur nominal untuk jenis tersebut**, bukan tagihan bernilai Rp0:
- Tidak ada tagihan baru yang dibuat selama nominal bernilai `0`.
- `GET` konfigurasi (`S1`) **tidak** mengembalikan `404`, melainkan bentuk normal dengan nilai `0` dan `riwayat: []`.
- Menurunkan nominal dari `> 0` menjadi `0` hanya **menghentikan pembuatan tagihan baru**; tagihan lama dan tunggakannya tetap ada dan tetap bisa dilunasi, serta tidak pernah dihitung ulang menjadi Rp0.

### 3.5 Nominal Bersifat *Effective-Dated*

- Nominal disimpan sebagai riwayat, bukan ditimpa: nominal untuk periode `P` = baris riwayat **terakhir** dengan `berlaku_mulai <= P`.
- Periode sebelum baris konfigurasi pertama **tidak memiliki nominal** → tidak ada tagihan.
- Satu `berlaku_mulai` hanya boleh memiliki satu baris per koperasi (`UNIQUE(id_koperasi, berlaku_mulai)`). Mengirim ulang periode yang sama akan **memperbarui (upsert)** baris tersebut.
- Mengubah nominal pada `berlaku_mulai` baru tidak mengubah tagihan pada periode sebelum `berlaku_mulai` tersebut.

### 3.6 Aturan Turunan Status Tagihan

`status` **tidak disimpan** di database, melainkan diturunkan backend dari `nominal`, `terbayar`, dan `jatuh_tempo` dengan urutan evaluasi:

| Urutan | Kondisi | Status |
|---|---|---|
| 1 | `nominal - terbayar <= 0` | `Lunas` |
| 2 | `terbayar < nominal` dan `hari_ini > jatuh_tempo` | `Jatuh Tempo` |
| 3 | `0 < terbayar < nominal` dan `hari_ini <= jatuh_tempo` | `Dibayar Sebagian` |
| 4 | Sisanya | `Belum Dibayar` |

- Tagihan yang dibayar sebagian tetapi sudah lewat jatuh tempo berstatus **`Jatuh Tempo`**.
- `sisa` selalu dikirim backend (`nominal - terbayar`); UI tidak menghitung ulang.

### 3.7 Rentang Tagihan & Batas Prepayment

- Periode pertama anggota: `max(bulan(tanggal_masuk), berlaku_mulai baris konfigurasi pertama)`.
- Generator (`S5` lazy / `S12`) melengkapi tagihan dari periode pertama sampai **bulan berjalan**.
- Simpanan Pokok hanya dibuat **satu kali** pada periode pertama anggota memenuhi syarat dengan `nominal_pokok > 0`; Simpanan Wajib dibuat per periode.
- Pembayaran di muka via `S9` diizinkan sampai **`bulan berjalan + 11`** (total 12 periode termasuk bulan berjalan). Contoh: bulan berjalan `2026-11` → maksimal periode `2027-10`; `2027-11` ditolak `400 MELEBIHI_BATAS_PREPAYMENT`.
- Tagihan baru hanya dibuat bila nominal periode tersebut `> 0` **dan** anggota berstatus `Aktif`. Tunggakan lama anggota non-aktif tetap tampil dan tetap dapat dilunasi.

### 3.8 Aturan Perubahan Nominal (`S2` / `S13`)

- **Pembuatan tagihan:** Saat disimpan dengan `nominal > 0`, generator berjalan untuk rentang `berlaku_mulai` → bulan berjalan (untuk anggota `Aktif` dengan `bulan(tanggal_masuk) <= periode`).
- **Hitung ulang:** Bila nominal berubah untuk `berlaku_mulai = X`, tagihan **belum lunas** di jendela efektif `[X, bulan sebelum baris berikutnya]` dihitung ulang (`nominal`, `sisa`, `jatuh_tempo`). Tagihan `Lunas` **tidak disentuh**.
- **Guard:** Bila ada tagihan terdampak dengan `terbayar > nominal_baru`, seluruh penyimpanan ditolak dengan `409 NOMINAL_DI_BAWAH_TERBAYAR`.
- **`jatuh_tempo_hari`:** Nilai valid `1`–`28`, memengaruhi tagihan yang dibuat atau dihitung ulang setelah baris tersebut berlaku.
- **Angka `dampak` S2:** `tagihan_dibuat` menghitung invoice baru di jendela efektif sampai bulan berjalan; `tagihan_dihitung_ulang` menghitung invoice belum lunas yang nominal atau jatuh temponya berubah; `tagihan_tetap` menghitung invoice lama di jendela itu yang tidak berubah (termasuk yang lunas); `anggota_terdampak` menghitung anggota unik dengan invoice dibuat atau dihitung ulang; `konflik_terbayar` menghitung invoice belum lunas yang terbayarnya melebihi nominal baru. Jika ada konflik, simpanan ditolak dan detail konflik dikirim.

### 3.9 Idempotency (`S9`)

- Header **wajib**: `Idempotency-Key` (panjang `8`–`255`, karakter `[A-Za-z0-9._:-]`). Tanpa header → `400 MISSING_IDEMPOTENCY_KEY`.
- Scope unik: `(id_koperasi, idempotency_key)`, retensi minimal **30 hari**.
- `request_hash` = SHA-256 dari body JSON terkanonikalisasi.
- Klaim harus **atomik** (`INSERT ...` dengan unique constraint, bukan `SELECT` lalu `INSERT`).
- Status baris:
  - `request_hash` berbeda → `422 IDEMPOTENCY_KEY_REUSED`
  - `selesai` → replay status HTTP (`201`) dan body identik + header `Idempotent-Replayed: true`
  - `gagal` (4xx terminal) → replay error tersimpan
  - `in_progress` → `409 REQUEST_IN_PROGRESS` + header `Retry-After: 2`
- `no_referensi` memakai urutan per jenis simpanan dan bulan: `TRX/SP/YYYY/MM/NNNN`
  untuk Pokok, `TRX/SW/YYYY/MM/NNNN` untuk Wajib, dan `TRX/SS/YYYY/MM/NNNN` untuk
  Sukarela.
- Saldo transaksi Sukarela merupakan saldo historis berdasarkan `tanggal_bayar`.
  Apabila transaksi bertanggal lampau dicatat, backend menghitung ulang
  `saldo_sebelum`/`saldo_sesudah` transaksi Sukarela berikutnya menurut urutan
  `tanggal_bayar`, lalu `id_transaksi`.

### 3.10 Ringkasan Titik Rawan Bug (Checklist Implementasi)

1. `nominal = 0` = belum diatur, bukan tagihan Rp0.
2. Periode sebelum baris konfigurasi pertama tidak menghasilkan tagihan.
3. Nominal selalu dicari secara *effective-dated* (`berlaku_mulai <= P`).
4. `berlaku_mulai` sama pada `S2` → **upsert**, bukan insert duplikat.
5. Generator tagihan idempoten & lazy (`UNIQUE(id_anggota, jenis_simpanan, periode)`).
6. Status tagihan diturunkan, tidak disimpan di tabel.
7. Batas prepayment dihitung dari **bulan berjalan** (`+ 11`), bukan dari bulan terakhir terbayar.
8. `TAGIHAN_SIMPANAN.terbayar` = cache `SUM(ALOKASI_PEMBAYARAN.nominal)`, wajib di-update dalam satu transaksi DB.
9. Simpanan Pokok wajib lunas sekali bayar (`400 NOMINAL_MISMATCH` jika kurang).
10. Semua nominal integer rupiah, tanpa float.
11. Periode dibandingkan sebagai string `"YYYY-MM"`.
12. Anggota non-`Aktif` tidak dibuatkan tagihan baru.
13. `S9` wajib `Idempotency-Key`.

---

## 4. Otorisasi & Permission

Semua endpoint memakai `middleware.AuthRequired` dan helper `response.OK` / `response.Fail`.

### 4.1 Permission Pengurus / Pengelola

| Permission | Endpoint | Keterangan |
|---|---|---|
| `simpanan.view` | `S1`, `S3`, `S5`–`S8`, `S10`, `S11`, `S13` | Membaca konfigurasi, tagihan, saldo, dan riwayat simpanan koperasi |
| `simpanan.record` | `S9` | Mencatat transaksi setoran simpanan |
| `simpanan.config` | `S2`, `S4`, `S12` | Mengubah konfigurasi nominal & menjalankan generator tagihan |

Untuk area pengurus, user wajib memiliki jabatan aktif di koperasi `:idKoperasi` dan permission yang sesuai; jika tidak → `403 FORBIDDEN`.

### 4.2 Akses Khusus Anggota Biasa (`S8` & `S10` di Dashboard Anggota)

Halaman `/dashboard/anggota/tagihan-simpanan` memanggil **S8** dan **S10** menggunakan token anggota biasa:
- **S8 (`GET /koperasi/:idKoperasi/anggota/:idAnggota/simpanan`):** Izinkan anggota aktif/terdaftar membaca simpanannya sendiri apabila `idAnggota` sesuai dengan `id_anggota` milik user yang login (meskipun tidak memiliki permission pengurus `simpanan.view`). Jika mencoba mengakses `idAnggota` milik orang lain tanpa `simpanan.view` → `403 FORBIDDEN`.
- **S10 (`GET /koperasi/:idKoperasi/simpanan/transaksi`):** Izinkan anggota membaca riwayat transaksinya sendiri apabila query `id_anggota` sama dengan `id_anggota` milik user yang login (atau otomatis filter ke `id_anggota` dirinya sendiri). Jika mencoba melihat transaksi anggota lain tanpa `simpanan.view` → `403 FORBIDDEN`.

---

## 5. Kode Error

| Kode | HTTP | Kapan Muncul |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Body/query tidak valid (termasuk `arah: "Tarik"` atau `tanggal_bayar` masa depan); rincian di `details` |
| `MISSING_IDEMPOTENCY_KEY` | 400 | `S9` tanpa header `Idempotency-Key` |
| `IDEMPOTENCY_KEY_INVALID` | 400 | Panjang/format key di luar ketentuan |
| `IDEMPOTENCY_KEY_REUSED` | 422 | Key sama dengan body (`request_hash`) berbeda |
| `REQUEST_IN_PROGRESS` | 409 | Key sama masih diproses |
| `PERIODE_TIDAK_BERLAKU` | 400 / 409 | Periode di luar jendela tagihan / sebelum konfigurasi pertama |
| `MELEBIHI_BATAS_PREPAYMENT` | 400 | Periode `> bulan berjalan + 11` |
| `ALOKASI_TIDAK_VALID` | 400 | `nominal` alokasi `> sisa`, periode duplikat, atau daftar kosong |
| `NOMINAL_MISMATCH` | 400 | Simpanan pokok dibayar kurang dari sisa penuh |
| `KONFIGURASI_BELUM_DIATUR` | 409 | Mencatat Pokok/Wajib saat nominal jenis tersebut masih `0` |
| `TAGIHAN_SUDAH_LUNAS` | 409 | Mengalokasikan pembayaran ke tagihan yang `sisa = 0` |
| `NOMINAL_DI_BAWAH_TERBAYAR` | 409 | Nominal baru `< terbayar` pada tagihan terdampak (`S2`, `S4`) |
| `ANGGOTA_TIDAK_AKTIF` | 409 | Membuat tagihan baru / setoran sukarela untuk anggota `Keluar`/`Tidak Aktif` |
| `ANGGOTA_NOT_FOUND` | 404 | `idAnggota` tidak ditemukan pada koperasi ini |
| `TAGIHAN_NOT_FOUND` | 404 | `id_tagihan` tidak ditemukan |
| `TRANSAKSI_NOT_FOUND` | 404 | `idTransaksi` tidak ditemukan |
| `FORBIDDEN` | 403 | Tidak punya permission / bukan pemilik data / bukan pengurus koperasi |
| `INTERNAL_ERROR` | 500 | Kegagalan tak terduga |

Contoh `details` untuk `ALOKASI_TIDAK_VALID`:

```json
{ "details": [ { "periode": "2026-10", "alasan": "nominal melebihi sisa", "sisa": 100000 } ] }
```

Contoh `details` untuk `NOMINAL_DI_BAWAH_TERBAYAR` (dan item `konflik` pada `S13`):

```json
{
  "details": [
    {
      "id_anggota": 7,
      "no_anggota": "KSP-2026-0007",
      "periode": "2026-11",
      "jenis_simpanan": "Wajib",
      "terbayar": 175000,
      "nominal_baru": 150000
    }
  ]
}
```

---

## 6. Spesifikasi Detail Endpoint (`S1`–`S13`)

### S1. `GET /koperasi/:idKoperasi/simpanan/konfigurasi`
- **Permission:** `simpanan.view`
- **Deskripsi:** Mengembalikan snapshot konfigurasi aktif + seluruh riwayat *effective-dated* urut `berlaku_mulai` menaik. Jika belum pernah diatur, kembalikan `200` (bukan `404`) dengan nilai `0`, `berlaku_mulai: null`, `diperbarui_*: null`, `riwayat: []`.
- Nilai top-level adalah konfigurasi terakhir yang `berlaku_mulai <=` bulan berjalan `Asia/Jakarta`; konfigurasi masa depan tidak menggantikan snapshot aktif.

```json
{
  "success": true,
  "data": {
    "id_koperasi": 3,
    "nominal_pokok": 500000,
    "nominal_wajib": 150000,
    "jatuh_tempo_hari": 10,
    "berlaku_mulai": "2026-11",
    "diperbarui_oleh": "Ir. Budi Wicaksono",
    "diperbarui_pada": "2026-10-28T03:15:00Z",
    "riwayat": [
      {
        "id_konfigurasi": 11,
        "nominal_pokok": 500000,
        "nominal_wajib": 100000,
        "jatuh_tempo_hari": 10,
        "berlaku_mulai": "2025-01",
        "diperbarui_oleh": "Siti Aminah",
        "diperbarui_pada": "2025-01-04T02:00:00Z"
      }
    ]
  }
}
```
- **Error:** `403 FORBIDDEN`.

---

### S2. `PUT /koperasi/:idKoperasi/simpanan/konfigurasi`
- **Permission:** `simpanan.config`
- **Request Body** (semua field wajib):

```json
{
  "nominal_pokok": 500000,
  "nominal_wajib": 150000,
  "jatuh_tempo_hari": 10,
  "berlaku_mulai": "2026-11"
}
```

- **Aturan:** `nominal_* >= 0`, `jatuh_tempo_hari` `1`–`28`, `berlaku_mulai` `"YYYY-MM"`. Upsert per `(id_koperasi, berlaku_mulai)`.
- **Response `200 OK`:** Bentuk `S1` ditambah objek `dampak`:

```json
{
  "success": true,
  "data": {
    "id_koperasi": 3,
    "nominal_pokok": 500000,
    "nominal_wajib": 150000,
    "jatuh_tempo_hari": 10,
    "berlaku_mulai": "2026-11",
    "diperbarui_oleh": "Ir. Budi Wicaksono",
    "diperbarui_pada": "2026-10-28T03:15:00Z",
    "riwayat": [],
    "dampak": {
      "periode_berlaku": "2026-11",
      "periode_selesai": null,
      "tagihan_dibuat": 48,
      "tagihan_dihitung_ulang": 12,
      "tagihan_tetap": 240,
      "konflik_terbayar": 0,
      "anggota_terdampak": 48,
      "dapat_disimpan": true
    }
  }
}
```
- **Error:** `400 VALIDATION_ERROR`, `403 FORBIDDEN`, `409 NOMINAL_DI_BAWAH_TERBAYAR`, `500 INTERNAL_ERROR`.

---

### S3. `GET /koperasi/:idKoperasi/simpanan/nominal-periode`
- **Permission:** `simpanan.view`
- **Query Opsional:** `?dari=2026-01&sampai=2027-12&page=1&limit=24` (`dari`/`sampai` inklusif, format `YYYY-MM`).
- **Response `200 OK`:** Hanya berisi baris override eksplisit.

```json
{
  "success": true,
  "data": [
    {
      "periode": "2027-01",
      "nominal_wajib": 200000,
      "diubah_oleh": "Ir. Budi Wicaksono",
      "diubah_pada": "2026-12-20T01:05:00Z"
    }
  ],
  "meta": { "page": 1, "limit": 24, "total": 2 }
}
```
- **Error:** `400 VALIDATION_ERROR`, `403 FORBIDDEN`.

---

### S4. `PUT /koperasi/:idKoperasi/simpanan/nominal-periode/:periode`
- **Permission:** `simpanan.config`
- **Request Body:**

```json
{ "nominal_wajib": 200000 }
```

- **Aturan:** `:periode` (`YYYY-MM`) harus `>=` baris konfigurasi pertama (jika koperasi belum punya konfigurasi → `409 PERIODE_TIDAK_BERLAKU`). Berlaku untuk **seluruh anggota koperasi**. `nominal_wajib = 0` menghapus override dan mengembalikan periode ke nilai riwayat konfigurasi. Hitung ulang tagihan belum lunas pada periode tersebut; tolak dengan `409 NOMINAL_DI_BAWAH_TERBAYAR` jika `terbayar > nominal_wajib`.
- **Response `200 OK`:**

```json
{
  "success": true,
  "data": {
    "periode": "2027-01",
    "nominal_wajib": 200000,
    "diubah_oleh": "Ir. Budi Wicaksono",
    "diubah_pada": "2026-12-20T01:05:00Z"
  }
}
```
- **Error:** `400 VALIDATION_ERROR`, `403 FORBIDDEN`, `409 NOMINAL_DI_BAWAH_TERBAYAR`, `409 PERIODE_TIDAK_BERLAKU`.

---

### S5. `GET /koperasi/:idKoperasi/simpanan/tagihan`
- **Permission:** `simpanan.view`
- **Query Params:** `jenis` (`Pokok` \| `Wajib`), `periode` (`YYYY-MM`), `status` (`Belum Dibayar` \| `Dibayar Sebagian` \| `Jatuh Tempo` \| `Lunas`), `q` (cari nama / `no_anggota` / `no_tagihan`), `urut` (`periode` \| `nama` \| `sisa` \| `jatuh_tempo`, default `periode`), `order` (`asc` \| `desc`, default `desc`), `page`, `limit`.
- **Aturan:** Memicu generator lazy (§3.7) secara idempoten sebelum query. `no_tagihan` berformat `INV/{SP|SW}/{YYYY}/{MM}/{no_anggota}`.

```json
{
  "success": true,
  "data": [
    {
      "id_tagihan": 912,
      "no_tagihan": "INV/SW/2026/11/KSP-2026-0007",
      "id_anggota": 7,
      "no_anggota": "KSP-2026-0007",
      "nama": "Siti Aminah",
      "jenis_simpanan": "Wajib",
      "periode": "2026-11",
      "nominal": 150000,
      "terbayar": 50000,
      "sisa": 100000,
      "jatuh_tempo": "2026-11-10",
      "status": "Dibayar Sebagian",
      "tanggal_bayar_terakhir": "2026-11-04"
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 148 }
}
```
- **Error:** `400 VALIDATION_ERROR`, `403 FORBIDDEN`.

---

### S6. `GET /koperasi/:idKoperasi/simpanan/tagihan/ringkasan`
- **Permission:** `simpanan.view`
- **Query Opsional:** `?periode=2026-11` (default bulan berjalan `Asia/Jakarta`).
- `total_tunggakan` menjumlahkan sisa semua tagihan yang belum lunas dan sudah lewat jatuh tempo, lintas periode dan anggota. `jumlah_anggota_menunggak` menghitung anggota unik dengan tagihan demikian. `jumlah_tagihan_jatuh_tempo` menghitung secara kumulatif tagihan belum lunas yang sudah lewat jatuh tempo dengan `periode <= periode` yang diminta. `total_terbayar_bulan_ini` menjumlahkan `terbayar` tagihan dengan periode yang diminta, bukan transaksi berdasarkan tanggal pembayaran.
- **Response `200 OK`:**

```json
{
  "success": true,
  "data": {
    "periode_berjalan": "2026-11",
    "total_tunggakan": 18750000,
    "jumlah_anggota_menunggak": 42,
    "jumlah_tagihan_jatuh_tempo": 17,
    "total_terbayar_bulan_ini": 2450000
  }
}
```
- **Error:** `400 VALIDATION_ERROR`, `403 FORBIDDEN`.

---

### S7. `GET /koperasi/:idKoperasi/simpanan/tagihan/matriks`
- **Permission:** `simpanan.view`
- **Query Params:** `?tahun=2026&jenis=Wajib&page=1&limit=25` (`jenis`: `Pokok` \| `Wajib`, default `Wajib`).
- Satu baris mewakili satu anggota yang memiliki minimal satu tagihan dengan jenis terpilih pada tahun tersebut; `meta.total` menghitung anggota yang memenuhi aturan ini di seluruh halaman. Anggota tanpa tagihan pada bulan tertentu mendapat sel `null`.
- **Response `200 OK`:** `sel` selalu tepat 12 entri urut sesuai `kolom`; nilai `null` berarti belum ada tagihan pada periode tersebut.

```json
{
  "success": true,
  "data": {
    "tahun": 2026,
    "jenis_simpanan": "Wajib",
    "kolom": [
      "2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06",
      "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"
    ],
    "baris": [
      {
        "id_anggota": 7,
        "no_anggota": "KSP-2026-0007",
        "nama": "Siti Aminah",
        "total_sisa": 300000,
        "sel": [
          {
            "periode": "2026-01",
            "id_tagihan": 812,
            "nominal": 150000,
            "terbayar": 150000,
            "sisa": 0,
            "jatuh_tempo": "2026-01-10",
            "status": "Lunas"
          },
          {
            "periode": "2026-02",
            "id_tagihan": null,
            "nominal": null,
            "terbayar": null,
            "sisa": null,
            "jatuh_tempo": null,
            "status": null
          }
        ]
      }
    ]
  },
  "meta": { "page": 1, "limit": 25, "total": 148 }
}
```
- **Error:** `400 VALIDATION_ERROR`, `403 FORBIDDEN`.

---

### S8. `GET /koperasi/:idKoperasi/anggota/:idAnggota/simpanan`
- **Akses / Permission:**
  - Pengurus dengan `simpanan.view`, **ATAU**
  - Anggota yang mengakses `idAnggota` miliknya sendiri (halaman `/dashboard/anggota/tagihan-simpanan`).
- **Response `200 OK`:**

```json
{
  "success": true,
  "data": {
    "anggota": {
      "id_anggota": 7,
      "no_anggota": "KSP-2026-0007",
      "nama": "Siti Aminah",
      "status_keanggotaan": "Aktif",
      "tanggal_masuk": "2024-03-01"
    },
    "konfigurasi_terisi": true,
    "total_tunggakan": 450000,
    "tagihan_outstanding": [
      {
        "id_tagihan": 909,
        "no_tagihan": "INV/SW/2026/09/KSP-2026-0007",
        "id_anggota": 7,
        "no_anggota": "KSP-2026-0007",
        "nama": "Siti Aminah",
        "jenis_simpanan": "Wajib",
        "periode": "2026-09",
        "nominal": 150000,
        "terbayar": 0,
        "sisa": 150000,
        "jatuh_tempo": "2026-09-10",
        "status": "Jatuh Tempo",
        "tanggal_bayar_terakhir": null
      }
    ],
    "tagihan": [
      {
        "id_tagihan": 909,
        "no_tagihan": "INV/SW/2026/09/KSP-2026-0007",
        "id_anggota": 7,
        "no_anggota": "KSP-2026-0007",
        "nama": "Siti Aminah",
        "jenis_simpanan": "Wajib",
        "periode": "2026-09",
        "nominal": 150000,
        "terbayar": 0,
        "sisa": 150000,
        "jatuh_tempo": "2026-09-10",
        "status": "Jatuh Tempo",
        "tanggal_bayar_terakhir": null
      }
    ],
    "saldo_sukarela": {
      "id_anggota": 7,
      "no_anggota": "KSP-2026-0007",
      "nama": "Siti Aminah",
      "saldo": 1250000,
      "total_setoran": 1250000
    },
    "riwayat_transaksi": []
  }
}
```
- **Aturan & Kebutuhan Dashboard Anggota:**
  - `tagihan_outstanding`: hanya tagihan dengan `sisa > 0`, urut `periode` menaik.
  - `tagihan` *(sangat disarankan untuk dashboard anggota)*: seluruh tagihan anggota termasuk yang sudah `Lunas`, urut `periode` menurun. Jika field ini belum dikirim, UI akan jatuh ke `tagihan_outstanding` (sehingga filter/tab `Lunas` di halaman anggota akan kosong).
  - `konfigurasi_terisi`: `false` jika nominal pokok dan wajib masih `0`.
  - `total_tunggakan` memakai definisi yang sama dengan S6: jumlah sisa tagihan belum lunas yang sudah lewat jatuh tempo.
  - `saldo_sukarela`: `null` jika anggota belum pernah bertransaksi sukarela; selama Q4 ditunda, `saldo = total_setoran`.
  - `riwayat_transaksi`: maksimal 10 transaksi terbaru.
- **Error:** `403 FORBIDDEN`, `404 ANGGOTA_NOT_FOUND`.

---

### S9. `POST /koperasi/:idKoperasi/simpanan/transaksi`
- **Permission:** `simpanan.record`
- **Header Wajib:** `Idempotency-Key` (§3.9), `Content-Type: application/json`
- **Request Body (3 varian berdasarkan `jenis_simpanan`):**

1. **Wajib** (bisa banyak periode sekaligus, boleh sebagian):
```json
{
  "jenis_simpanan": "Wajib",
  "id_anggota": 7,
  "alokasi": [
    { "periode": "2026-09", "nominal": 150000 },
    { "periode": "2026-10", "nominal": 150000 }
  ],
  "tanggal_bayar": "2026-11-04",
  "metode": "Tunai",
  "catatan": null
}
```

2. **Pokok** (tepat 1 alokasi, harus sebesar sisa penuh):
```json
{
  "jenis_simpanan": "Pokok",
  "id_anggota": 7,
  "alokasi": [ { "periode": "2024-03", "nominal": 500000 } ],
  "tanggal_bayar": "2026-11-04",
  "metode": "Transfer",
  "catatan": "Pelunasan simpanan pokok"
}
```

3. **Sukarela** (tanpa `alokasi`, hanya setoran):
```json
{
  "jenis_simpanan": "Sukarela",
  "id_anggota": 7,
  "nominal": 250000,
  "tanggal_bayar": "2026-11-04",
  "metode": "Tunai",
  "catatan": null
}
```

- **Urutan Validasi:** (1) `Idempotency-Key`, (2) format body & `jenis_simpanan`/`metode`/`tanggal_bayar <= hari_ini`, (3) batas prepayment `> bulan berjalan + 11` → `400 MELEBIHI_BATAS_PREPAYMENT`, (4) per item alokasi → `400 ALOKASI_TIDAK_VALID` + `details`, (5) status tagihan (`409 TAGIHAN_SUDAH_LUNAS`, `400 NOMINAL_MISMATCH`, `409 KONFIGURASI_BELUM_DIATUR`, `409 ANGGOTA_TIDAK_AKTIF`).
- **Response `201 Created`:**

```json
{
  "success": true,
  "message": "Pembayaran tercatat",
  "data": {
    "transaksi": {
      "id_transaksi": 3301,
      "no_referensi": "TRX/SW/2026/11/0007",
      "id_anggota": 7,
      "no_anggota": "KSP-2026-0007",
      "nama": "Siti Aminah",
      "jenis_simpanan": "Wajib",
      "nominal": 300000,
      "tanggal_bayar": "2026-11-04",
      "metode": "Tunai",
      "dicatat_oleh": "Ir. Budi Wicaksono",
      "catatan": null,
      "saldo_sebelum": null,
      "saldo_sesudah": null,
      "alokasi": [
        { "id_tagihan": 909, "periode": "2026-09", "nominal": 150000 },
        { "id_tagihan": 910, "periode": "2026-10", "nominal": 150000 }
      ]
    },
    "tagihan_terdampak": [
      { "id_tagihan": 909, "periode": "2026-09", "sisa": 0, "status": "Lunas" }
    ],
    "saldo_sukarela": null
  }
}
```
- **Error:** `400`, `403`, `404`, `409`, `422` sesuai §5.

---

### S10. `GET /koperasi/:idKoperasi/simpanan/transaksi`
- **Akses / Permission:**
  - Pengurus dengan `simpanan.view`, **ATAU**
  - Anggota yang memfilter `id_anggota` miliknya sendiri (dipakai halaman `/dashboard/anggota/tagihan-simpanan` dengan `page=1..N`, `limit=100`).
- **Query Params:** `?jenis=&id_anggota=&dari=2026-01-01&sampai=2026-11-30&page=1&limit=20` (`jenis`: `Pokok` \| `Wajib` \| `Sukarela`; `dari`/`sampai`: inklusif `YYYY-MM-DD`).
- **Urutan:** `tanggal_bayar` menurun, lalu `id_transaksi` menurun.

```json
{
  "success": true,
  "data": [
    {
      "id_transaksi": 3301,
      "no_referensi": "TRX/SW/2026/11/0007",
      "id_anggota": 7,
      "no_anggota": "KSP-2026-0007",
      "nama": "Siti Aminah",
      "jenis_simpanan": "Wajib",
      "nominal": 300000,
      "tanggal_bayar": "2026-11-04",
      "metode": "Tunai",
      "dicatat_oleh": "Ir. Budi Wicaksono",
      "catatan": null,
      "saldo_sebelum": null,
      "saldo_sesudah": null,
      "alokasi": [
        { "id_tagihan": 909, "periode": "2026-09", "nominal": 150000 }
      ]
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 312 }
}
```
- **Catatan untuk Dashboard Anggota:** Halaman anggota memetakan `alokasi` dari respons `S10` (atau fallback `riwayat_transaksi` dari `S8`) untuk menampilkan bukti pembayaran di modal detail tagihan. Karena itu, **sertakan `alokasi` pada respons `S10`** saat difilter `id_anggota` (minimal tidak dikosongkan untuk transaksi Pokok/Wajib). Untuk transaksi `Sukarela`, kirim `saldo_sebelum`, `saldo_sesudah`, dan `alokasi: []`.
- **Error:** `400 VALIDATION_ERROR`, `403 FORBIDDEN`.

---

### S11. `GET /koperasi/:idKoperasi/simpanan/transaksi/:idTransaksi`
- **Permission:** `simpanan.view`
- **Response `200 OK`:** Satu objek `TransaksiSimpanan` lengkap beserta `alokasi` (bentuk item sama seperti `S10`).
- **Error:** `403 FORBIDDEN`, `404 TRANSAKSI_NOT_FOUND`.

---

### S12. `POST /koperasi/:idKoperasi/simpanan/tagihan/generate` *(Opsional)*
- **Permission:** `simpanan.config`
- **Request Body:** `{ "sampai": "2026-11", "jenis_simpanan": "Wajib" }` (keduanya opsional; `sampai` default bulan berjalan dan tidak boleh melebihi bulan berjalan).
- **Response `200 OK`:**

```json
{
  "success": true,
  "data": { "sampai": "2026-11", "dibuat": 48, "dilewati": 2304 }
}
```
- `dibuat` adalah jumlah invoice baru; `dilewati` adalah slot invoice eligible dengan nominal `> 0` yang sudah memiliki invoice (Simpanan Pokok dihitung maksimal satu kali per anggota). Anggota nonaktif dan periode tanpa konfigurasi nominal tidak dihitung sebagai slot.
- **Error:** `400 VALIDATION_ERROR`, `403 FORBIDDEN`.

---

### S13. `POST /koperasi/:idKoperasi/simpanan/konfigurasi/pratinjau`
- **Permission:** `simpanan.view` (dan/atau `simpanan.config`)
- **Request Body:** Identik dengan `S2`. **Tidak menulis apa pun ke database.**
- **Response `200 OK`:** Bentuk sama dengan `dampak` pada `S2`, ditambah array `konflik` (selalu ada: `[]` bila `dapat_disimpan: true`).

```json
{
  "success": true,
  "data": {
    "periode_berlaku": "2026-11",
    "periode_selesai": null,
    "tagihan_dibuat": 48,
    "tagihan_dihitung_ulang": 12,
    "tagihan_tetap": 240,
    "konflik_terbayar": 1,
    "anggota_terdampak": 48,
    "dapat_disimpan": false,
    "konflik": [
      {
        "id_anggota": 7,
        "no_anggota": "KSP-2026-0007",
        "periode": "2026-11",
        "jenis_simpanan": "Wajib",
        "terbayar": 175000,
        "nominal_baru": 150000
      }
    ]
  }
}
```
- **Error:** `400 VALIDATION_ERROR`, `403 FORBIDDEN`.

---

## 7. Perubahan Non-Breaking pada Endpoint Existing

### 7.1 Penambahan Field pada `#9 GET /koperasi/:idKoperasi/anggota`

Tambahkan 2 field opsional di setiap item `data[]`:
- `status_pengurus` (`boolean`): `true` bila anggota memegang jabatan aktif **non-pengawas** (`status = "Aktif"` dan `periode_selesai = null`). Jabatan **Pengawas tidak dihitung**.
- `jabatan_aktif` (`array`): daftar `{ id_jabatan, nama_jabatan }` jabatan aktif **non-pengawas** (boleh `[]`).

```json
{
  "id_anggota": 7,
  "no_anggota": "KSP-2026-0007",
  "nama": "Siti Aminah",
  "nik": "3201**********07",
  "nama_jenis": "Anggota Penuh",
  "nama_unit": "Unit Simpan Pinjam",
  "status_keanggotaan": "Aktif",
  "tanggal_masuk": "2026-03-01",
  "status_pengurus": true,
  "jabatan_aktif": [
    { "id_jabatan": 2, "nama_jabatan": "Sekretaris" }
  ]
}
```

### 7.2 Pembeda Pengawas pada `#14 GET /koperasi/:idKoperasi/jabatan`

Kirim field `kategori`: `"Pengurus" | "Pengawas"` pada tiap item agar frontend dapat menyaring dropdown aksi cepat `Jadikan` / `Cabut Pengurus` dengan akurat. Untuk skema saat ini, kategorinya ditentukan dari nama jabatan: nama yang mengandung kata `"Pengawas"` (tanpa membedakan kapitalisasi) berkategori `Pengawas`; nama lainnya berkategori `Pengurus`.

---

## 8. Skema Tabel Usulan (7 Tabel Baru)

```sql
-- Snapshot aktif; satu baris per koperasi, dibuat otomatis saat koperasi dibuat.
KONFIGURASI_SIMPANAN(
  id_koperasi       PK FK KOPERASI,
  nominal_pokok     BIGINT NOT NULL DEFAULT 0,
  nominal_wajib     BIGINT NOT NULL DEFAULT 0,
  jatuh_tempo_hari  SMALLINT NOT NULL DEFAULT 10,
  berlaku_mulai     CHAR(7) NULL,             -- NULL = belum pernah diatur
  diperbarui_oleh   FK USER NULL,
  diperbarui_pada   TIMESTAMP NULL
)

-- Riwayat effective-dated. Satu periode hanya boleh punya satu baris.
RIWAYAT_KONFIGURASI_SIMPANAN(
  id_konfigurasi    PK,
  id_koperasi       FK KOPERASI,
  nominal_pokok     BIGINT NOT NULL,
  nominal_wajib     BIGINT NOT NULL,
  jatuh_tempo_hari  SMALLINT NOT NULL,
  berlaku_mulai     CHAR(7) NOT NULL,
  diperbarui_oleh   FK USER NOT NULL,
  diperbarui_pada   TIMESTAMP NOT NULL,
  UNIQUE(id_koperasi, berlaku_mulai)
)

-- Override per periode (Q1: satu nominal untuk semua anggota).
NOMINAL_SIMPANAN_PERIODE(
  id_koperasi    FK KOPERASI,
  periode        CHAR(7),
  nominal_wajib  BIGINT NOT NULL,
  diubah_oleh    FK USER NOT NULL,
  diubah_pada    TIMESTAMP NOT NULL,
  PK(id_koperasi, periode)
)

TAGIHAN_SIMPANAN(
  id_tagihan      PK,
  no_tagihan      UNIQUE,
  id_anggota      FK ANGGOTA,
  jenis_simpanan  ENUM('Pokok','Wajib'),
  periode         CHAR(7),
  nominal         BIGINT NOT NULL,
  terbayar        BIGINT NOT NULL DEFAULT 0,
  jatuh_tempo     DATE NOT NULL,
  UNIQUE(id_anggota, jenis_simpanan, periode)
)

TRANSAKSI_SIMPANAN(
  id_transaksi     PK,
  no_referensi     UNIQUE,
  id_anggota       FK ANGGOTA,
  jenis_simpanan   ENUM('Pokok','Wajib','Sukarela'),
  -- Tidak ada kolom `arah`: sampai Q4 semua baris adalah setoran.
  nominal          BIGINT NOT NULL,
  tanggal_bayar    DATE NOT NULL,
  metode           ENUM('Tunai','Transfer'),
  dicatat_oleh     FK USER,
  catatan          TEXT NULL,
  saldo_sebelum    BIGINT NULL,
  saldo_sesudah    BIGINT NULL,
  idempotency_key  VARCHAR(255) NOT NULL
)

ALOKASI_PEMBAYARAN(
  id_transaksi  FK TRANSAKSI_SIMPANAN,
  id_tagihan    FK TAGIHAN_SIMPANAN,
  nominal       BIGINT NOT NULL,
  PK(id_transaksi, id_tagihan)
)

-- Klaim idempotency.
IDEMPOTENCY_KEY(
  id_koperasi    FK KOPERASI,
  kunci          VARCHAR(255),
  request_hash   CHAR(64),
  status         ENUM('in_progress','selesai','gagal'),
  http_status    SMALLINT NULL,
  response_body  JSON NULL,
  dibuat_pada    TIMESTAMP NOT NULL,
  kedaluwarsa    TIMESTAMP NOT NULL,          -- >= 30 hari
  UNIQUE(id_koperasi, kunci)
)
```

Implementasi `L1`–`L7` menambahkan empat tabel pertama untuk konfigurasi, override, dan tagihan, serta tiga tabel transaksi, alokasi pembayaran, dan idempotensi untuk `L4`. DDL ditambahkan ke `scripts/01-init-db.sql` dan permission ke `scripts/02-seed.sql`; SQL tidak dijalankan pada database mana pun.

---

## 9. Urutan Implementasi yang Disarankan (`L1`–`L7`)

| Langkah | Endpoint | Alasan Urutan |
|---|---|---|
| **L1** | `S1`, `S2`, `S3`, `S4` | Fondasi: tanpa konfigurasi nominal, tagihan belum bisa dibuat |
| **L2** | `S5`, `S6`, `S12` | Tagihan bisa dibaca & digenerate setelah nominal ada |
| **L3** | `S7` | Matriks buku arisan — turunan agregasi dari `S5` |
| **L4** | `S9`, `S10`, `S11` | Pencatatan setoran & bukti pembayaran (pastikan akses anggota sendiri di `S10`) |
| **L5** | `S8` | Endpoint gabungan per anggota untuk Pengurus & **Dashboard Anggota** |
| **L6** | `S13` | Pratinjau dampak perubahan konfigurasi |
| **L7** | Field `status_pengurus` / `jabatan_aktif` pada `#9` & `kategori` pada `#14` | Independen dari `L1`–`L6`, bisa menyusul kapan saja |
