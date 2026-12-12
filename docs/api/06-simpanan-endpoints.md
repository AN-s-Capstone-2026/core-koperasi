# Endpoint yang Dibutuhkan — Simpanan & Tagihan

> Konsumen: `clients/web` → area `/dashboard/pengurus/simpanan`
> Prasyarat: `docs/api/05-pengurus-endpoints.md` (envelope respons, auth, permission dasar)

## Ringkasan

| # | Method & Path | Status | Kegunaan |
|---|---|---|---|
| S1 | `GET /koperasi/:idKoperasi/simpanan/konfigurasi` | Baru — wajib | Konfigurasi aktif + riwayat effective-dated |
| S2 | `PUT /koperasi/:idKoperasi/simpanan/konfigurasi` | Baru — wajib | Simpan nominal untuk satu `berlaku_mulai` |
| S3 | `GET /koperasi/:idKoperasi/simpanan/nominal-periode` | Baru — wajib | Daftar override nominal per periode |
| S4 | `PUT /koperasi/:idKoperasi/simpanan/nominal-periode/:periode` | Baru — wajib (Q1 terjawab) | Override nominal satu periode untuk semua anggota |
| S5 | `GET /koperasi/:idKoperasi/simpanan/tagihan` | Baru — wajib | Daftar tagihan lintas anggota + `meta` |
| S6 | `GET /koperasi/:idKoperasi/simpanan/tagihan/ringkasan` | Baru — wajib | Kartu ringkasan halaman Tagihan |
| S7 | `GET /koperasi/:idKoperasi/simpanan/tagihan/matriks` | Baru — wajib | Matriks "buku arisan" anggota × 12 bulan |
| S8 | `GET /koperasi/:idKoperasi/anggota/:idAnggota/simpanan` | Baru — wajib | Tagihan outstanding + saldo + riwayat anggota |
| S9 | `POST /koperasi/:idKoperasi/simpanan/transaksi` | Baru — wajib | Catat setoran pokok/wajib/sukarela + alokasi; idempotent |
| S10 | `GET /koperasi/:idKoperasi/simpanan/transaksi` | Baru — wajib | Riwayat transaksi + `meta` |
| S11 | `GET /koperasi/:idKoperasi/simpanan/transaksi/:idTransaksi` | Baru — wajib | Detail transaksi + alokasi (bukti) |
| S12 | `POST /koperasi/:idKoperasi/simpanan/tagihan/generate` | Baru — opsional | Generator tagihan manual (pengganti cron) |
| S13 | `POST /koperasi/:idKoperasi/simpanan/konfigurasi/pratinjau` | Baru — wajib | Dampak perubahan nominal sebelum disimpan |

Semua endpoint memakai `middleware.AuthRequired` dan helper `response.OK` / `response.Fail` yang sudah ada.
Semua path berada di bawah scope koperasi: user **wajib** memiliki jabatan aktif di koperasi tersebut.

> **Di luar lingkup — Q4 (ditunda).** **Penarikan** simpanan sukarela tidak termasuk kontrak ini. Aturannya belum disepakati (siapa yang berwenang menyetujui, batas penarikan, bukti/berita acara, dan dampaknya terhadap simpanan lain), jadi:
> - S9 hanya menerima **setoran** sukarela; body tanpa `arah`.
> - S8 tidak mengirim `total_penarikan`; `saldo` = akumulasi setoran.
> - S10 tidak punya filter `arah`.
> - `400 SALDO_TIDAK_CUKUP` tidak dipakai.
>
> Kompatibilitas: `arah: "Setor"` masih ditoleransi (diabaikan) agar klien lama tidak pecah; `arah: "Tarik"` ditolak `400 VALIDATION_ERROR` supaya tidak diam-diam tercatat sebagai setoran.
>
> Bila aturan penarikan sudah jelas, tambahkan sebagai revisi kontrak (varian `arah: "Tarik"` pada S9 + field saldo terkait) tanpa mengubah bentuk setoran yang sudah ada.

---

## A. Konvensi Umum

### A1. Envelope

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
    "message": "Pesan yang aman ditampilkan ke pengurus",
    "details": []
  }
}
```

`details` selalu opsional dan hanya dipakai untuk error yang butuh rincian per baris.

### A2. Tipe data

| Data | Aturan |
|---|---|
| Nominal | **integer rupiah**, tanpa desimal/float. `0` punya arti khusus (lihat A4). |
| Periode | string `"YYYY-MM"`, urutan leksikografis = urutan kronologis. |
| Tanggal | string `"YYYY-MM-DD"`. |
| Timestamp | ISO-8601 UTC (`"2026-11-01T04:12:00Z"`). |
| Zona waktu acuan | `Asia/Jakarta` untuk menentukan "bulan berjalan", "hari ini", dan jatuh tempo. |
| `jenis_simpanan` | `"Pokok"` \| `"Wajib"` \| `"Sukarela"`. Sukarela **tidak** punya tagihan. |

### A3. Pagination

Semua endpoint daftar mengirim `meta` di level atas:

```json
"meta": { "page": 1, "limit": 20, "total": 148 }
```

`page` default `1`, `limit` default `20`, maksimum `100`. `meta` wajib; tanpa itu frontend tidak bisa menampilkan navigasi halaman.

### A4. Arti nominal `0`

`nominal_pokok = 0` atau `nominal_wajib = 0` berarti **pengurus belum mengubah apa pun untuk jenis itu**, bukan tagihan bernilai Rp0.

Konsekuensi:

- Tidak ada tagihan yang dibuat selama nominal masih `0`.
- `GET` konfigurasi **tidak** mengembalikan `404`; ia mengembalikan bentuk normal dengan nilai `0` dan `riwayat: []`.
- Menurunkan nominal dari `> 0` menjadi `0` **menghentikan pembuatan tagihan baru**, tetapi tagihan lama dan tunggakannya tetap ada dan tetap bisa dilunasi.
- `0` tidak pernah dipakai untuk menghitung ulang tagihan lama menjadi Rp0.

### A5. Nominal bersifat effective-dated

Nominal disimpan sebagai riwayat, bukan satu nilai yang ditimpa:

- Nominal untuk periode `P` = baris riwayat **terakhir** dengan `berlaku_mulai <= P`.
- Bila tidak ada baris yang cocok, periode itu **tidak punya nominal** → tidak ada tagihan (berbeda dari tagihan Rp0).
- Satu `berlaku_mulai` hanya boleh punya satu baris per koperasi (`UNIQUE(id_koperasi, berlaku_mulai)`). Mengirim ulang periode yang sama **memperbarui baris itu**, tidak menambah baris baru.
- Mengubah nominal untuk `berlaku_mulai` baru tidak mengubah tagihan pada periode sebelumnya.

### A6. Aturan turunan status tagihan

`status` **tidak disimpan**; backend menghitungnya dari `nominal`, `terbayar`, dan `jatuh_tempo` (urutan evaluasi dari atas):

| Urutan | Kondisi | Status |
|---|---|---|
| 1 | `nominal - terbayar <= 0` | `Lunas` |
| 2 | `terbayar < nominal` dan `hari ini > jatuh_tempo` | `Jatuh Tempo` |
| 3 | `0 < terbayar < nominal` dan `hari ini <= jatuh_tempo` | `Dibayar Sebagian` |
| 4 | sisanya | `Belum Dibayar` |

Karena urutannya, tagihan yang **sebagian dibayar tetapi sudah lewat jatuh tempo** berstatus `Jatuh Tempo`, bukan `Dibayar Sebagian`. Filter `status` di S5 memakai definisi yang sama.

`sisa` selalu dikirim backend (`nominal - terbayar`); UI tidak menghitung ulang.

### A7. Rentang pembuatan tagihan dan batas pembayaran di muka

- Periode pertama seorang anggota: `max(bulan(tanggal_masuk), berlaku_mulai baris konfigurasi pertama)`.
- Generator melengkapi tagihan dari periode pertama sampai **bulan berjalan**.
- Pembayaran di muka lewat S9 boleh membuat tagihan sampai `bulan berjalan + 11`, yaitu **12 periode termasuk bulan berjalan**. Contoh: bulan berjalan `2026-11` → periode terakhir yang boleh dibayar `2027-10`; `2027-11` ditolak.
- Tagihan hanya dibuat bila nominal yang berlaku untuk periode itu `> 0` **dan** anggota berstatus `Aktif` pada saat pembuatan. Tunggakan anggota non-aktif tetap tampil dan tetap bisa dilunasi.

### A8. Permission

| Permission | Endpoint | Keterangan |
|---|---|---|
| `simpanan.view` | S1, S3, S5–S8, S10, S11, S13 | Baca data simpanan koperasi |
| `simpanan.record` | S9 | Mencatat setoran/penarikan |
| `simpanan.config` | S2, S4, S12 | Mengubah nominal dan menjalankan generator |

Tidak punya permission → `403 FORBIDDEN`. Endpoint S9 tetap membutuhkan `simpanan.view` (untuk memuat tagihan) pada pemanggilan terpisah.

### A9. Kode error

| Kode | HTTP | Kapan |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Body/query tidak valid; rincian di `details` |
| `MISSING_IDEMPOTENCY_KEY` | 400 | S9 tanpa header `Idempotency-Key` |
| `IDEMPOTENCY_KEY_INVALID` | 400 | Panjang/format key di luar ketentuan |
| `IDEMPOTENCY_KEY_REUSED` | 422 | Key sama, body berbeda |
| `REQUEST_IN_PROGRESS` | 409 | Key sama masih diproses |
| `PERIODE_TIDAK_BERLAKU` | 400 | Periode di luar jendela tagihan atau belum punya nominal |
| `MELEBIHI_BATAS_PREPAYMENT` | 400 | Periode > `bulan berjalan + 11` |
| `ALOKASI_TIDAK_VALID` | 400 | `nominal` alokasi > `sisa`, periode duplikat, atau daftar kosong |
| `NOMINAL_MISMATCH` | 400 | Simpanan pokok dibayar kurang dari sisa penuh |
| `KONFIGURASI_BELUM_DIATUR` | 409 | Mencatat Pokok/Wajib saat nominal jenis itu masih `0` |
| `TAGIHAN_SUDAH_LUNAS` | 409 | Mengalokasikan ke tagihan yang `sisa = 0` |
| `NOMINAL_DI_BAWAH_TERBAYAR` | 409 | Nominal baru < `terbayar` pada tagihan terdampak |
| `ANGGOTA_TIDAK_AKTIF` | 409 | Mencatat setoran baru untuk anggota `Keluar`/`Tidak Aktif` |
| `ANGGOTA_NOT_FOUND` | 404 | `idAnggota` tidak ada di koperasi ini |
| `TAGIHAN_NOT_FOUND` | 404 | `id_tagihan` tidak ada |
| `TRANSAKSI_NOT_FOUND` | 404 | `idTransaksi` tidak ada |
| `FORBIDDEN` | 403 | Tidak punya permission / bukan pengurus koperasi |
| `INTERNAL_ERROR` | 500 | Kegagalan tak terduga; jangan bocorkan detail internal |

`SALDO_TIDAK_CUKUP` sengaja tidak dipakai sampai Q4 (penarikan sukarela) dibuka.

`details` untuk `ALOKASI_TIDAK_VALID`:

```json
{ "details": [ { "periode": "2026-10", "alasan": "nominal melebihi sisa", "sisa": 100000 } ] }
```

`details` untuk `NOMINAL_DI_BAWAH_TERBAYAR` (dipakai S2 dan S4; bentuk item yang sama dipakai `konflik` pada S13):

```json
{
  "details": [
    { "id_anggota": 7, "no_anggota": "KSP-2026-0007", "periode": "2026-11", "jenis_simpanan": "Wajib", "terbayar": 175000, "nominal_baru": 150000 }
  ]
}
```

---

## B. Aturan Perubahan Nominal (S2/S13)

Berlaku untuk nominal `> 0`; nominal `0` hanya menghentikan pembuatan tagihan (A4).

### B1. Pratinjau dampak

S13 menghitung dampak **tanpa menulis apa pun**. Bentuk respons sama dengan `dampak` pada S2, ditambah array `konflik` (detail per tagihan untuk `konflik_terbayar`).

### B2. Pembuatan tagihan (Q2)

Saat konfigurasi disimpan dengan `nominal > 0`, generator berjalan untuk:

- rentang `berlaku_mulai` → bulan berjalan,
- hanya untuk periode yang nominal berlakunya `> 0`,
- hanya untuk anggota `Aktif` dengan `bulan(tanggal_masuk) <= periode`.

Form di frontend memakai default bulan berjalan. Pengurus boleh memilih bulan lampau (menagih tunggakan) atau bulan depan (berlaku mulai nanti).

### B3. Hitung ulang (Q3)

Bila nominal positif berubah untuk `berlaku_mulai = X`, seluruh tagihan dengan periode di dalam jendela efektif baris itu dihitung ulang, termasuk tagihan yang sebelumnya berstatus `Lunas`:

- jendela efektif = `[X, bulan sebelum baris riwayat berikutnya]`; bila baris itu yang terbaru, batas atas tidak dibatasi (praktisnya sampai `bulan berjalan + 11`).
- `nominal` diset ke nilai baru, `terbayar` tidak berubah, `sisa = nominal_baru - terbayar`, dan `jatuh_tempo` disesuaikan dengan `jatuh_tempo_hari` pada baris itu.
- tagihan yang sebelumnya `Lunas` dapat kembali menjadi outstanding bila nominal baru lebih besar daripada `terbayar`; uang yang sudah diterima tetap dilindungi karena `terbayar` tidak pernah diturunkan.
- bila ada tagihan terdampak dengan `terbayar > nominal_baru`, seluruh penyimpanan **ditolak** dengan `NOMINAL_DI_BAWAH_TERBAYAR`. Tidak ada pemotongan diam-diam.

Perhitungan ulang dan pembuatan tagihan terjadi dalam satu transaksi database; `TAGIHAN_SIMPANAN.terbayar` tidak boleh menyimpang dari `SUM(ALOKASI_PEMBAYARAN)`.

### B4. `jatuh_tempo_hari`

`jatuh_tempo_hari` disimpan per baris riwayat dan hanya memengaruhi tagihan yang **dibuat atau dihitung ulang** setelah baris itu berlaku. Nilai valid `1`–`28` agar selalu ada di semua bulan.

---

## C. Idempotency (S9)

S9 memindahkan uang, jadi retry harus aman.

### C1. Header

```
Idempotency-Key: 4f1c9a7e-2b8d-4a51-9a0e-6f0f0b2c9d11
```

- **Wajib** untuk S9. Tanpa header → `400 MISSING_IDEMPOTENCY_KEY`.
- Panjang `8`–`255` karakter, karakter `[A-Za-z0-9._:-]`.
- Key dibuat **sekali per niat** oleh klien (mis. satu UUID saat form dibuka atau saat konfirmasi diklik), lalu **dipakai ulang** pada setiap retry. Key baru hanya dibuat setelah transaksi berhasil atau form direset.
- Key tidak boleh diturunkan dari timestamp, jumlah percobaan, atau nomor acak yang dibuat ulang saat retry.
- Scope unik: `(id_koperasi, idempotency_key)`.

### C2. Penyimpanan dan klaim

Server menyimpan `idempotency_key`, `request_hash`, `status`, `http_status`, dan `response_body`.

- `request_hash` = SHA-256 dari body JSON terkanonikalisasi (key objek diurutkan).
- Klaim dilakukan **atomik** dengan `INSERT ...` yang dilindungi unique constraint — bukan `SELECT` lalu `INSERT`. Pemeriksaan-lalu-tindakan adalah race dan akan menggandakan transaksi saat retry bersamaan.
- Status baris: `in_progress`, `selesai`, `gagal`.

### C3. Perilaku saat key sudah ada

| Kondisi | Respons |
|---|---|
| `request_hash` berbeda | `422 IDEMPOTENCY_KEY_REUSED` — jangan pernah mengirim respons lama untuk body baru |
| `selesai` | Replay: status HTTP dan body **identik** dengan respons pertama, plus header `Idempotent-Replayed: true` |
| `gagal` (4xx terminal) | Replay error yang tersimpan |
| `in_progress` | `409 REQUEST_IN_PROGRESS` + `Retry-After: 2` |

Percobaan kedua **tidak boleh** diteruskan hanya karena percobaan pertama terlihat macet. Percobaan yang statusnya tidak diketahui justru saat paling mahal untuk diduplikasi.

### C4. Retensi

Key disimpan minimal **30 hari**, dan lebih lama bila ada jalur yang bisa mengirim ulang niat yang sama (mis. dead-letter queue yang diputar ulang seminggu kemudian atau jendela sengketa). Masa retensi harus lebih panjang dari jalur retry terpanjang, bukan disesuaikan dengan biaya disk.

### C5. Bukan pengganti constraint

`Idempotency-Key` melindungi dari duplikasi permintaan. Konsistensi data tetap dijaga oleh `UNIQUE(id_anggota, jenis_simpanan, periode)` pada tagihan dan `UNIQUE(id_transaksi)` pada transaksi.

---

## D. Endpoint

### S1. `GET /koperasi/:idKoperasi/simpanan/konfigurasi`

Mengembalikan konfigurasi aktif (snapshot) + seluruh riwayat.

Belum pernah diatur (bentuk normal, **bukan** `404`):

```json
{
  "success": true,
  "data": {
    "id_koperasi": 3,
    "nominal_pokok": 0,
    "nominal_wajib": 0,
    "jatuh_tempo_hari": 10,
    "berlaku_mulai": null,
    "diperbarui_oleh": null,
    "diperbarui_pada": null,
    "riwayat": []
  }
}
```

Sudah diatur:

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
      },
      {
        "id_konfigurasi": 12,
        "nominal_pokok": 500000,
        "nominal_wajib": 150000,
        "jatuh_tempo_hari": 10,
        "berlaku_mulai": "2026-11",
        "diperbarui_oleh": "Ir. Budi Wicaksono",
        "diperbarui_pada": "2026-10-28T03:15:00Z"
      }
    ]
  }
}
```

- `riwayat` urut `berlaku_mulai` menaik.
- `berlaku_mulai`/`diperbarui_*` bernilai `null` hanya pada kondisi belum pernah diatur. Baris di `riwayat` selalu punya nilai.
- Snapshot aktif = baris riwayat terakhir. Backend boleh menghitungnya, tetapi mengirimnya eksplisit memudahkan UI.
- Error: `403 FORBIDDEN`.

### S2. `PUT /koperasi/:idKoperasi/simpanan/konfigurasi`

Menyimpan nominal untuk satu `berlaku_mulai`.

```json
{
  "nominal_pokok": 500000,
  "nominal_wajib": 150000,
  "jatuh_tempo_hari": 10,
  "berlaku_mulai": "2026-11"
}
```

- Semua field wajib. `PUT` menggantikan baris untuk `berlaku_mulai` tersebut.
- `nominal_pokok`, `nominal_wajib`: integer `>= 0`.
- `jatuh_tempo_hari`: integer `1`–`28`.
- `berlaku_mulai`: `"YYYY-MM"`. Boleh bulan lampau (backfill, Q2) atau bulan depan.
- `nominal = 0` menghentikan pembuatan tagihan baru untuk jenis itu; tagihan lama tidak diubah (A4).
- Periode yang sama dengan baris yang sudah ada → baris itu diperbarui (`diperbarui_oleh`, `diperbarui_pada` di-refresh), bukan diduplikasi.

Sukses → `200` + `data` berbentuk S1 ditambah `dampak`:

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

- `periode_selesai` = bulan terakhir yang dicakup baris ini (bulan sebelum baris berikutnya), `null` bila baris terbaru.
- `konflik_terbayar > 0` → penyimpanan ditolak `409 NOMINAL_DI_BAWAH_TERBAYAR`; pratinjau tetap mengembalikan angkanya.
- Error: `400 VALIDATION_ERROR`, `403 FORBIDDEN`, `409 NOMINAL_DI_BAWAH_TERBAYAR`, `500 INTERNAL_ERROR`.

### S3. `GET /koperasi/:idKoperasi/simpanan/nominal-periode`

Query opsional: `?dari=2026-01&sampai=2027-12&page=1&limit=24`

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

- Hanya berisi baris override eksplisit; nilai hasil riwayat konfigurasi tidak didaftarkan di sini.
- `dari`/`sampai` inklusif, format `YYYY-MM`.
- Error: `400 VALIDATION_ERROR`, `403 FORBIDDEN`.

### S4. `PUT /koperasi/:idKoperasi/simpanan/nominal-periode/:periode` — **final (Q1: per periode, satu nominal untuk semua anggota)**

```json
{ "nominal_wajib": 200000 }
```

- `:periode` format `YYYY-MM`, harus `>=` baris konfigurasi pertama.
- `nominal_wajib` integer `>= 0`. Bila `0` → override dihapus (periode kembali memakai nilai riwayat konfigurasi).
- **Cakupan satu koperasi, bukan satu anggota.** Override berlaku untuk **seluruh anggota koperasi `:idKoperasi`** pada periode itu; tidak ada parameter `id_anggota` dan tidak ada cara menetapkan nominal berbeda antar-anggota dalam satu periode.
- Isolasi tenant: hanya baris `SIMPANAN_NOMINAL_PERIODE` dengan `id_koperasi = :idKoperasi` dan tagihan `id_koperasi = :idKoperasi` yang disentuh. Koperasi lain tidak pernah berubah, termasuk ketika `:periode` sama.
- Nilai ini **menang** atas riwayat konfigurasi untuk periode tersebut saja.
- Semua tagihan Wajib periode itu, termasuk yang sebelumnya `Lunas`, dihitung ulang ke nominal efektif baru. `terbayar` tetap, `sisa = nominal_efektif_baru - terbayar`, dan `jatuh_tempo` mengikuti `jatuh_tempo_hari` yang berlaku.
- Bila nominal efektif baru lebih besar dari `terbayar`, tagihan dapat kembali outstanding; bila sama, statusnya tetap `Lunas`.
- Guard: bila ada tagihan dengan `terbayar > nominal_efektif_baru` → `409 NOMINAL_DI_BAWAH_TERBAYAR` (dengan `details` per anggota) dan tidak ada perubahan parsial.
- Untuk `nominal_wajib: 0`, nominal efektif baru adalah nilai riwayat konfigurasi setelah override dihapus, bukan angka mentah `0`.
- Koperasi tanpa baris konfigurasi sama sekali → `409 PERIODE_TIDAK_BERLAKU`; override tidak boleh mendahului konfigurasi pertama.
- Simpan bersifat upsert: `UNIQUE(id_koperasi, periode)`, menyimpan ulang periode yang sama menimpa baris lama, tidak menduplikasi.
- Sukses → `200` + `{ "data": { "periode": "2027-01", "nominal_wajib": 200000, "diubah_oleh": "...", "diubah_pada": "..." } }`.
- Error: `400 VALIDATION_ERROR`, `403 FORBIDDEN`, `409 NOMINAL_DI_BAWAH_TERBAYAR`, `409 PERIODE_TIDAK_BERLAKU`.

### S5. `GET /koperasi/:idKoperasi/simpanan/tagihan`

Query: `?jenis=Wajib&periode=2026-11&status=Jatuh%20Tempo&q=siti&page=1&limit=20&urut=periode&order=desc`

| Param | Nilai |
|---|---|
| `jenis` | `Pokok` \| `Wajib` (Sukarela tidak punya tagihan) |
| `periode` | `YYYY-MM` |
| `status` | `Belum Dibayar` \| `Dibayar Sebagian` \| `Jatuh Tempo` \| `Lunas` |
| `q` | pencarian pada nama, `no_anggota`, `no_tagihan` |
| `urut` | `periode` \| `nama` \| `sisa` \| `jatuh_tempo` (default `periode`) |
| `order` | `asc` \| `desc` (default `desc`) |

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

- `no_tagihan` format `INV/{SP|SW}/{YYYY}/{MM}/{no_anggota}`.
- `nik` tidak dikirim pada endpoint ini.
- `tanggal_bayar_terakhir` = tanggal transaksi terakhir yang mengalokasikan ke tagihan ini, `null` bila belum ada.
- Endpoint ini memicu generator lazy (A7) sebelum query dijalankan. Generator idempoten: tidak boleh membuat baris ganda.
- Error: `400 VALIDATION_ERROR`, `403 FORBIDDEN`.

### S6. `GET /koperasi/:idKoperasi/simpanan/tagihan/ringkasan`

Query opsional: `?periode=2026-11` (default bulan berjalan).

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

- `total_tunggakan` = `SUM(sisa)` seluruh tagihan outstanding (semua periode), bukan hanya periode berjalan.
- `jumlah_tagihan_jatuh_tempo` memakai definisi status A6.
- `total_terbayar_bulan_ini` = `SUM(alokasi)` dari transaksi dengan `tanggal_bayar` di bulan `periode_berjalan`.
- Error: `400 VALIDATION_ERROR`, `403 FORBIDDEN`.

### S7. `GET /koperasi/:idKoperasi/simpanan/tagihan/matriks`

Query: `?tahun=2026&jenis=Wajib&page=1&limit=25`

```json
{
  "success": true,
  "data": {
    "tahun": 2026,
    "jenis_simpanan": "Wajib",
    "kolom": ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06",
              "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"],
    "baris": [
      {
        "id_anggota": 7,
        "no_anggota": "KSP-2026-0007",
        "nama": "Siti Aminah",
        "total_sisa": 300000,
        "sel": [
          { "periode": "2026-01", "id_tagihan": 812, "nominal": 150000, "terbayar": 150000,
            "sisa": 0, "jatuh_tempo": "2026-01-10", "status": "Lunas" },
          { "periode": "2026-02", "id_tagihan": null, "nominal": null, "terbayar": null,
            "sisa": null, "jatuh_tempo": null, "status": null }
        ]
      }
    ]
  },
  "meta": { "page": 1, "limit": 25, "total": 148 }
}
```

- `sel` selalu berisi tepat 12 entri, urut sesuai `kolom`.
- `id_tagihan: null` (dan seluruh field angka `null`) berarti **belum ada tagihan** untuk periode itu — berbeda dari `Belum Dibayar`.
- `total_sisa` menjumlahkan `sisa` setahun penuh.
- `jenis` hanya `Pokok`/`Wajib`; default `Wajib`.
- Error: `400 VALIDATION_ERROR`, `403 FORBIDDEN`.

### S8. `GET /koperasi/:idKoperasi/anggota/:idAnggota/simpanan`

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

- `tagihan_outstanding` hanya tagihan dengan `sisa > 0`, urut periode menaik.
- `konfigurasi_terisi` = `false` bila kedua nominal masih `0`; UI memakai ini untuk menampilkan "belum diatur" alih-alih "lunas".
- `saldo_sukarela` boleh `null` bila anggota belum pernah menyetor sukarela; selama penarikan masih ditunda (Q4), `saldo` = `total_setoran` dan tidak pernah negatif.
- `riwayat_transaksi` = 10 transaksi terbaru; riwayat lengkap lewat S10 dengan `id_anggota`.
- Error: `403 FORBIDDEN`, `404 ANGGOTA_NOT_FOUND`.

### S9. `POST /koperasi/:idKoperasi/simpanan/transaksi`

Header wajib: `Idempotency-Key` (lihat bagian C), `Content-Type: application/json`.

Tiga bentuk body, dibedakan oleh `jenis_simpanan`:

**Wajib**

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

**Pokok** — satu alokasi, harus sebesar sisa penuh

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

**Sukarela** — tanpa alokasi, hanya setoran (penarikan ditunda, Q4)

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

Aturan:

- `alokasi` tidak boleh kosong, tiap `nominal` integer `> 0`, dan `periode` tidak boleh duplikat.
- **Urutan validasi** (penting untuk pesan UI): (1) kelengkapan/kunci idempotency, (2) format body & jenis, (3) batas prepayment `> bulan berjalan + 11` → `400 MELEBIHI_BATAS_PREPAYMENT`, (4) validasi per item alokasi (format periode, duplikat, nominal, periode sebelum masuk, pokok bukan periode masuk) → `400 ALOKASI_TIDAK_VALID` + `details`, (5) status tagihan (`TAGIHAN_SUDAH_LUNAS`, `NOMINAL_MISMATCH`).
- Server menyelesaikan `(id_anggota, jenis_simpanan, periode)` → tagihan. Bila tagihan belum ada dan periode punya nominal berlaku `> 0`, tagihan dibuat lebih dulu. Selain itu → `400 PERIODE_TIDAK_BERLAKU` atau `409 KONFIGURASI_BELUM_DIATUR`.
- `nominal` alokasi `> sisa` → `400 ALOKASI_TIDAK_VALID` dengan `details` berisi `periode`, `alasan`, dan `sisa`.
- Tagihan dengan `sisa = 0` → `409 TAGIHAN_SUDAH_LUNAS`.
- Pokok: tepat satu alokasi, `periode` = periode tagihan pokok, `nominal` = `sisa`. Kurang dari sisa → `400 NOMINAL_MISMATCH`.
- Periode `> bulan berjalan + 11` → `400 MELEBIHI_BATAS_PREPAYMENT` dengan `details: [{ periode, batas }]`; kode ini menang atas galat alokasi lain bila keduanya muncul bersamaan.
- Nominal jenis Pokok/Wajib masih `0` dan tagihan belum ada → `409 KONFIGURASI_BELUM_DIATUR`.
- Anggota berstatus `Keluar`/`Tidak Aktif`:
  - pelunasan **tagihan yang sudah ada** tetap diizinkan;
  - pembuatan tagihan baru dan setoran sukarela baru ditolak `409 ANGGOTA_TIDAK_AKTIF`.
  - Backend boleh memperketat; aturan minimum: jangan pernah membuat tagihan baru untuk anggota non-aktif.
- Sukarela: `nominal` integer `> 0`, menambah saldo dan **tidak** menyentuh tagihan. Penarikan ditunda (Q4): `arah: "Tarik"` → `400 VALIDATION_ERROR`, sedangkan `arah: "Setor"` atau tanpa `arah` diperlakukan sama (setoran).
- `tanggal_bayar` tidak boleh di masa depan (`> hari ini` di `Asia/Jakarta`) → `400 VALIDATION_ERROR`.
- `metode`: `Tunai` | `Transfer`.

Sukses → `201 Created`:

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
    "tagihan_terdampak": [ { "id_tagihan": 909, "periode": "2026-09", "sisa": 0, "status": "Lunas" } ],
    "saldo_sukarela": null
  }
}
```

- `tagihan_terdampak` memuat bentuk tagihan terbaru setelah transaksi agar UI dapat memperbarui state tanpa memuat ulang seluruh daftar. Contoh di atas diringkas; bentuk lengkap mengikuti S5.
- `saldo_sukarela` hanya terisi untuk transaksi Sukarela (`saldo_sebelum`/`saldo_sesudah` juga terisi di `transaksi`).
- `no_referensi` format `TRX/{SP|SW|SK}/{YYYY}/{MM}/{seq}`.
- Replay idempotent mengembalikan `201` dan body yang sama dengan header `Idempotent-Replayed: true`.

### S10. `GET /koperasi/:idKoperasi/simpanan/transaksi`

Query: `?jenis=&id_anggota=&dari=2026-01-01&sampai=2026-11-30&page=1&limit=20`

Filter `jenis`: `Pokok` | `Wajib` | `Sukarela`. Tidak ada filter `arah` selama penarikan ditunda (Q4).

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
      "alokasi": []
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 312 }
}
```

- Urut `tanggal_bayar` menurun, lalu `id_transaksi` menurun.
- `alokasi` boleh `[]` pada daftar untuk menghemat payload; detail lengkap ada di S11. Bila backend mengirimnya, frontend tetap menampilkannya.
- `dari`/`sampai` inklusif, format `YYYY-MM-DD`.
- Error: `400 VALIDATION_ERROR`, `403 FORBIDDEN`.

### S11. `GET /koperasi/:idKoperasi/simpanan/transaksi/:idTransaksi`

```json
{
  "success": true,
  "data": {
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
  }
}
```

- Error: `403 FORBIDDEN`, `404 TRANSAKSI_NOT_FOUND`.

### S12. `POST /koperasi/:idKoperasi/simpanan/tagihan/generate`

Untuk backend tanpa cron. Idempoten; aman dipanggil berulang.

```json
{ "sampai": "2026-11", "jenis_simpanan": "Wajib" }
```

- `sampai` opsional, default bulan berjalan; tidak boleh melebihi `bulan berjalan`.
- `jenis_simpanan` opsional; tanpa nilai → Pokok dan Wajib.
- Hanya membuat tagihan untuk periode yang punya nominal `> 0` dan anggota `Aktif` dengan `tanggal_masuk <= periode`.
- Periode sebelum baris konfigurasi pertama tidak menghasilkan tagihan.

```json
{
  "success": true,
  "data": { "sampai": "2026-11", "dibuat": 48, "dilewati": 2304 }
}
```

- `dilewati` = kombinasi anggota × periode yang sudah punya tagihan.
- Error: `400 VALIDATION_ERROR`, `403 FORBIDDEN`.

### S13. `POST /koperasi/:idKoperasi/simpanan/konfigurasi/pratinjau`

Body identik dengan S2. **Tidak menulis apa pun** (tidak membuat tagihan, tidak mencatat riwayat).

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

- `konflik_terbayar` = jumlah tagihan yang membuat S2 akan ditolak; `dapat_disimpan = (konflik_terbayar === 0)`.
- `konflik` selalu ada sebagai array: kosong bila `dapat_disimpan: true`, berisi satu item per tagihan bermasalah bila `false`. Bentuk item identik dengan `details` pada `409 NOMINAL_DI_BAWAH_TERBAYAR` di S2, sehingga UI dapat memakai komponen yang sama untuk pratinjau dan pesan galat.
- Penghitungan memakai fungsi yang sama dengan S2, sehingga angka pratinjau harus sama dengan angka `dampak` pada respons S2 untuk body yang sama (selisih hanya pada `konflik`).
- Error: `400 VALIDATION_ERROR`, `403 FORBIDDEN`.

---

## E. Skema Tabel Usulan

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

-- Override per periode (bentuk final mengikuti jawaban Q1).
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
  -- Saat penarikan dibuka, tambahkan `arah ENUM('Setor','Tarik') DEFAULT 'Setor'`
  -- lewat migrasi terpisah agar data lama tetap valid.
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

-- Klaim idempotency (bagian C).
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

Catatan integritas:

- `TAGIHAN_SIMPANAN.terbayar` adalah cache dari `SUM(ALOKASI_PEMBAYARAN.nominal)`. Keduanya wajib diperbarui dalam satu transaksi database; selisih dianggap bug.
- `UNIQUE(id_anggota, jenis_simpanan, periode)` adalah mekanisme idempoten generator (S5/S12), bukan sekadar validasi.
- `NO_TAGIHAN` memakai `no_anggota` sehingga unik secara global per koperasi.

---

## F. Catatan & Pertanyaan Terbuka

- **Q1 (blocking S4):** cakupan override nominal — per periode, per anggota, atau keduanya. Default usulan: per periode. Kontrak S3/S4 dan `NOMINAL_SIMPANAN_PERIODE` direvisi setelah jawaban diterima.
- **Nominal `0` bukan nilai tagihan.** Backend tidak boleh menghitung ulang tagihan lama menjadi `0` saat pengurus menonaktifkan nominal.
- **Periode adalah string `YYYY-MM`.** Semua perbandingan periode memakai perbandingan string; tidak ada parsing tanggal bulanan.
- **Tidak ada floating point** pada perhitungan uang, termasuk total di S6 dan S7.
- **Backfill tidak boleh membuat tagihan untuk periode sebelum `tanggal_masuk`** maupun sebelum baris konfigurasi pertama.
