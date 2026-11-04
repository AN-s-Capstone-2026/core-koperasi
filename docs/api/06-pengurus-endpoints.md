# Endpoint yang Dibutuhkan — Dashboard Pengurus

> Konsumen: `clients/web` → area `/dashboard/pengurus`

## Ringkasan

| # | Method & Path | Status | Kegunaan |
|---|---|---|---|
| 1 | `GET /me/pengurus` | Baru — wajib | Daftar jabatan pengurus milik user login |
| 2 | `GET /me` | Ubah — wajib | Tambahkan field `nama` |
| 3 | `GET /me` | Ubah — opsional | Tambahkan field `is_pengurus` |
| 4 | `GET /koperasi/:idKoperasi/pendaftaran/konfigurasi` | Baru — wajib | Baca konfigurasi pendaftaran |
| 5 | `PUT /koperasi/:idKoperasi/pendaftaran/konfigurasi` | Baru — wajib | Simpan konfigurasi pendaftaran |
| 6 | `GET /koperasi/:idKoperasi/pendaftaran` | Baru — wajib | Daftar formulir pendaftaran |
| 7 | `GET /koperasi/:idKoperasi/pendaftaran/:idPendaftaran` | Baru — wajib | Detail formulir + berkas |
| 8 | `PATCH /koperasi/:idKoperasi/pendaftaran/:idPendaftaran/status` | Baru — wajib | Ubah status formulir |
| 9 | `POST /koperasi/:idKoperasi/pendaftaran/:idPendaftaran/setujui` | Baru — wajib | Setujui pendaftaran |
| 10 | `POST /koperasi/:idKoperasi/pendaftaran/:idPendaftaran/tolak` | Baru — wajib | Tolak pendaftaran |
| 11 | `GET /berkas/:idBerkas` | Baru — wajib | Unduh / pratinjau berkas |
| 12 | `GET /koperasi/:idKoperasi/anggota` | Baru — wajib | Daftar anggota (cari, filter, pagination) |
| 13 | `GET /koperasi/:idKoperasi/anggota/:idAnggota` | Baru — wajib | Detail anggota + jabatan |
| 14 | `PATCH /koperasi/:idKoperasi/anggota/:idAnggota` | Baru — wajib | Ubah data keanggotaan |
| 15 | `GET /koperasi/:idKoperasi/jenis-anggota` | Baru — wajib | Opsi dropdown jenis anggota |
| 16 | `GET /koperasi/:idKoperasi/unit-kerja` | Baru — wajib | Opsi dropdown unit kerja |
| 17 | `GET /koperasi/:idKoperasi/jabatan` | Baru — wajib | Opsi dropdown jabatan |
| 18 | `POST /koperasi/:idKoperasi/anggota/:idAnggota/jabatan` | Baru — wajib | Tambah jabatan anggota |
| 19 | `PATCH /koperasi/:idKoperasi/anggota/:idAnggota/jabatan/:idJabatan` | Baru — wajib | Ubah / akhiri jabatan anggota |
| 20 | `GET /koperasi/:idKoperasi/peran` | Baru — wajib | Opsi dropdown peran anggota |
| 21 | `PUT /koperasi/:idKoperasi/anggota/:idAnggota/peran` | Baru — wajib | Ganti peran anggota (eksklusif) |

Semua endpoint memakai `middleware.AuthRequired` dan helper `response.OK` / `response.Fail` yang sudah ada.

---

## A. Data Pengurus

### 1. `GET /me/pengurus`

Mengembalikan **array** jabatan pengurus user di semua koperasi.

```json
{
  "success": true,
  "data": [
    {
      "id_koperasi": 3,
      "id_jabatan": 1,
      "jabatan": "Ketua",
      "periode_mulai": "2026-01-15",
      "periode_selesai": null,
      "status": "Aktif",
      "koperasi": { "nama_koperasi": "Koperasi Sejahtera" }
    }
  ]
}
```

### 2. `GET /me` — tambahkan `nama`

Respons sekarang: `id_user`, `email`, `username`, `status`, `email_terverifikasi`.

Tambahkan `nama` dari `individu.nama_depan` + `nama_belakang` (via `users.id_individu`), karena kartu pengurus menampilkan nama pemegang jabatan. `id_individu` NULL → `"nama": null`, tetap `200`.

### 3. `GET /me` — tambahkan `is_pengurus` (opsional, ditunda)

Boolean untuk membuka menu pengurus dari dashboard user nanti. Tidak dipakai pada fase ini.

---

## B. Konfigurasi Pendaftaran

### 4. `GET /koperasi/:idKoperasi/pendaftaran/konfigurasi`

```json
{
  "success": true,
  "data": {
    "status": "Open",
    "syarat_berkas": [
      {
        "id_syarat": 12,
        "nama_berkas": "Kartu Tanda Penduduk",
        "wajib": true,
        "tipe_file": ["pdf", "jpg"],
        "max_size_kb": 2048,
        "urutan": 1
      }
    ]
  }
}
```

- `status`: `Open` | `Closed`.
- `syarat_berkas` boleh `[]`.
- `tipe_file`: array ekstensi lowercase tanpa titik (`"pdf"`, `"jpg"`, `"jpeg"`, `"png"`).
- `max_size_kb`: bilangan bulat, satuan KB.

### 5. `PUT /koperasi/:idKoperasi/pendaftaran/konfigurasi`

Body **menggantikan seluruh konfigurasi** (full replace) — status + daftar berkas sekaligus, karena UI memakai satu tombol "Simpan".

```json
{
  "status": "Open",
  "syarat_berkas": [
    {
      "id_syarat": 12,
      "nama_berkas": "Kartu Tanda Penduduk",
      "wajib": true,
      "tipe_file": ["pdf", "jpg"],
      "max_size_kb": 2048,
      "urutan": 1
    },
    {
      "nama_berkas": "Kartu Keluarga",
      "wajib": false,
      "tipe_file": ["pdf"],
      "max_size_kb": 1024,
      "urutan": 2
    }
  ]
}
```

- Elemen **dengan** `id_syarat` → update baris lama.
- Elemen **tanpa** `id_syarat` → insert baru.
- Baris lama yang tidak muncul di body → hapus.
- `urutan` dikirim ulang 1..n sesuai posisi di array; backend boleh memercayainya.
- Sukses → `200` + data konfigurasi terbaru (bentuk sama dengan #4).

---

## C. Verifikasi Pendaftaran

Status formulir: `Diajukan` → `Ditinjau` → `Disetujui` | `Ditolak`.

### 6. `GET /koperasi/:idKoperasi/pendaftaran`

Query opsional: `?status=Diajukan|Ditinjau|Disetujui|Ditolak`.

```json
{
  "success": true,
  "data": [
    {
      "id_pendaftaran": 41,
      "nama_pendaftar": "Siti Aminah",
      "email": "siti@example.com",
      "tanggal_ajuan": "2026-10-17T09:12:00Z",
      "status": "Diajukan"
    }
  ]
}
```

### 7. `GET /koperasi/:idKoperasi/pendaftaran/:idPendaftaran`

```json
{
  "success": true,
  "data": {
    "id_pendaftaran": 41,
    "nama_pendaftar": "Siti Aminah",
    "email": "siti@example.com",
    "nik": "3201xxxxxxxxxx12",
    "no_telepon": "+62812xxxx1234",
    "tanggal_ajuan": "2026-10-17T09:12:00Z",
    "status": "Diajukan",
    "catatan": null,
    "tanggal_verifikasi": null,
    "berkas": [
      {
        "id_berkas": 88,
        "id_syarat": 12,
        "nama_syarat": "Kartu Tanda Penduduk",
        "nama_file": "ktp.pdf",
        "ukuran": 812345,
        "mime": "application/pdf"
      }
    ]
  }
}
```

- `catatan` = alasan penolakan (diisi saat menolak).
- `nik` / `no_telepon` sebaiknya dimasking sesuai `docs/database/02-data-dictionary.typ` (bagian "Kolom yang Perlu Masking"). Jika backend mengirim mentah, frontend menampilkannya apa adanya.
- **Tidak ditemukan** → `404` + `PENDAFTARAN_NOT_FOUND`.

### 8. `PATCH /koperasi/:idKoperasi/pendaftaran/:idPendaftaran/status`

```json
{ "status": "Ditinjau" }
```

- Dipakai frontend saat pengurus **membuka** detail formulir berstatus `Diajukan` (sesuai flow: "Status form otomatis menjadi Ditinjau").
- Dibuat eksplisit (bukan efek samping `GET`) agar `GET` tetap idempoten dan aman di-cache.
- Transisi valid: `Diajukan → Ditinjau`. Selain itu → `409` + `INVALID_STATUS_TRANSITION`.

> Keputusan transisi mana yang sah sepenuhnya milik backend. Frontend hanya memanggil `Ditinjau` sekali saat membuka detail.

### 9. `POST /koperasi/:idKoperasi/pendaftaran/:idPendaftaran/setujui`

Body kosong. Aksi backend (sesuai flow):

1. Membuat baris `ANGGOTA` baru (`No_Anggota`, `Status_Keanggotaan = 'Aktif'`, `Tanggal_Masuk`).
2. Mengubah status formulir → `Disetujui`.
3. Mengirim notifikasi ke user.

Sukses → `200` + `{ "success": true, "message": "Pendaftaran disetujui" }`.

Kemungkinan error: `404 PENDAFTARAN_NOT_FOUND`, `409 INVALID_STATUS_TRANSITION`, `500 INTERNAL_ERROR`.

### 10. `POST /koperasi/:idKoperasi/pendaftaran/:idPendaftaran/tolak`

```json
{ "alasan": "Berkas KTP tidak terbaca" }
```

- `alasan` **wajib**, minimal 1 karakter.
- Aksi backend: status → `Ditolak`, simpan `alasan` ke `catatan`, kirim notifikasi ke user.

Error: `400 MISSING_FIELD` (alasan kosong), `404`, `409`, `500`.

### 11. `GET /berkas/:idBerkas`

Mengembalikan isi file (`Content-Type` sesuai MIME, `Content-Disposition: inline`).

- Wajib Bearer — frontend mengambilnya via `fetch` lalu membuat blob URL untuk pratinjau/unduh.
- Backend **wajib** memverifikasi bahwa user berhak atas berkas tersebut (pengurus koperasi terkait, atau pemilik pendaftaran).
- Tidak ditemukan → `404` + `BERKAS_NOT_FOUND`.

---

## D. Buku Anggota

Daftar seluruh anggota koperasi + halaman detail. **Data pribadi (`INDIVIDU`) read-only** —
pengurus hanya boleh mengubah data keanggotaan dan jabatan.

### 12. `GET /koperasi/:idKoperasi/anggota`

Query opsional: `?q=&status=&id_jenis_anggota=&page=1&limit=20`

- `q` — pencarian bebas pada nama, `no_anggota`, atau NIK.
- `status` — `Aktif` | `Tidak Aktif` | `Calon` | `Keluar`.
- `page` default `1`, `limit` default `20`, maksimum `100`.

```json
{
  "success": true,
  "data": [
    {
      "id_anggota": 7,
      "no_anggota": "KSP-2026-0007",
      "nama": "Siti Aminah",
      "nik": "3201**********12",
      "nama_jenis": "Anggota Penuh",
      "nama_unit": "Unit Simpan Pinjam",
      "status_keanggotaan": "Aktif",
      "tanggal_masuk": "2026-03-01"
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 148 }
}
```

- `meta` **wajib** dikirim; tanpa itu frontend tidak bisa menampilkan navigasi halaman.
- `nik` sudah ter-masking (`docs/database/02-data-dictionary.typ` §"Kolom yang Perlu Masking").
- Anggota berstatus `Keluar` tetap ditampilkan — buku anggota berfungsi sebagai arsip.
- `nama_unit` boleh `null`.

### 13. `GET /koperasi/:idKoperasi/anggota/:idAnggota`

```json
{
  "success": true,
  "data": {
    "id_anggota": 7,
    "id_individu": 22,
    "no_anggota": "KSP-2026-0007",
    "tanggal_masuk": "2026-03-01",
    "tanggal_keluar": null,
    "status_keanggotaan": "Aktif",
    "id_jenis_anggota": 1,
    "nama_jenis": "Anggota Penuh",
    "id_unit_kerja": 3,
    "nama_unit": "Unit Simpan Pinjam",
    "dapat_mengubah": true,
    "individu": {
      "nama_depan": "Siti",
      "nama_belakang": "Aminah",
      "nik": "3201**********12",
      "tempat_lahir": "Bandung",
      "tanggal_lahir": "1994-06-12",
      "jenis_kelamin": "P",
      "status_hidup": "Hidup",
      "kota": "Bandung",
      "kecamatan": "Coblong",
      "desa": "Dago",
      "rt_rw": "003/007",
      "no_telepon": ["+62812****1234"]
    },
    "jabatan": [
      {
        "id_jabatan": 2,
        "nama_jabatan": "Sekretaris",
        "periode_mulai": "2026-04-01",
        "periode_selesai": null,
        "no_sk": "12/SK/KSP/2026",
        "tanggal_sk": "2026-03-28",
        "status": "Aktif"
      }
    ],
    "berkas": [
      {
        "id_berkas": 88,
        "nama_syarat": "Kartu Tanda Penduduk",
        "nama_file": "ktp.pdf",
        "ukuran": 812345,
        "mime": "application/pdf"
      }
    ]
  }
}
```

- `individu` **read-only** di frontend. NIK & telepon ter-masking; backend tidak perlu
  menyediakan jalur tulis untuk seksi ini.
- `dapat_mengubah` — `false` bila user tidak punya permission `anggota.update`. Bila field
  tidak dikirim, frontend menganggap `true` dan mengandalkan `403` saat menyimpan.
- `jabatan` & `berkas` boleh `[]`.
- `id_jabatan` dipakai sebagai identitas baris untuk endpoint #19.
- Tidak ditemukan → `404` + `ANGGOTA_NOT_FOUND`.

### 14. `PATCH /koperasi/:idKoperasi/anggota/:idAnggota`

Hanya data keanggotaan (`ANGGOTA`). Partial update — field yang tidak dikirim tidak diubah.

```json
{
  "no_anggota": "KSP-2026-0007",
  "id_jenis_anggota": 1,
  "status_keanggotaan": "Keluar",
  "tanggal_masuk": "2026-03-01",
  "tanggal_keluar": "2026-10-17",
  "id_unit_kerja": null
}
```

- `tanggal_keluar` wajib bila `status_keanggotaan = "Keluar"`, dan tidak boleh sebelum
  `tanggal_masuk`.
- `id_unit_kerja` boleh `null` (anggota tanpa unit).
- Sukses → `200` + data bentuk #13 (terbaru).
- Error: `400 VALIDATION_ERROR`, `403 FORBIDDEN`, `404 ANGGOTA_NOT_FOUND`,
  `409 NO_ANGGOTA_DUPLICATE`.

### 15. `GET /koperasi/:idKoperasi/jenis-anggota`

```json
{
  "success": true,
  "data": [
    { "id_jenis_anggota": 1, "nama_jenis": "Anggota Penuh" }
  ]
}
```

Hanya `jenis_anggota.status = 'Aktif'`, urut `urutan`.

### 16. `GET /koperasi/:idKoperasi/unit-kerja`

```json
{
  "success": true,
  "data": [
    { "id_unit_kerja": 3, "nama_unit": "Unit Simpan Pinjam" }
  ]
}
```

Hanya `unit_kerja.status = 'Aktif'`.

### 17. `GET /koperasi/:idKoperasi/jabatan`

Opsi dropdown untuk menambah jabatan anggota — diambil dari `STRUKTURAL` koperasi.

```json
{
  "success": true,
  "data": [
    { "id_jabatan": 2, "nama_jabatan": "Sekretaris", "tingkat": 2 }
  ]
}
```

Hanya jabatan yang aktif di struktur koperasi tersebut (`struktural.status = 'Aktif'`).

### 18. `POST /koperasi/:idKoperasi/anggota/:idAnggota/jabatan`

Menambah satu periode jabatan baru untuk anggota.

```json
{
  "id_jabatan": 2,
  "periode_mulai": "2026-04-01",
  "periode_selesai": null,
  "no_sk": "12/SK/KSP/2026",
  "tanggal_sk": "2026-03-28"
}
```

- Semua field wajib kecuali `periode_selesai` (`null` = masih menjabat).
- `status` diisi backend: `Aktif` bila `periode_selesai` null, selain itu `Selesai`.
- Sukses → `201` + data bentuk #13 (terbaru).
- Error: `400 VALIDATION_ERROR`, `403 FORBIDDEN`, `404 ANGGOTA_NOT_FOUND` /
  `JABATAN_NOT_FOUND`, `409 JABATAN_AKTIF_DUPLICATE` (anggota sudah memegang jabatan itu
  dengan `periode_selesai` null).

### 19. `PATCH /koperasi/:idKoperasi/anggota/:idAnggota/jabatan/:idJabatan`

Mengakhiri atau mengoreksi satu periode jabatan.

```json
{
  "periode_selesai": "2026-10-17",
  "status": "Selesai"
}
```

- Partial update. Field yang boleh dikirim: `periode_mulai`, `periode_selesai`, `no_sk`,
  `tanggal_sk`, `status`.
- Mengisi `periode_selesai` tanpa mengirim `status` → backend menetapkan `Selesai`.
- Sukses → `200` + data bentuk #13 (terbaru).
- Error: `400 VALIDATION_ERROR`, `403 FORBIDDEN`, `404 JABATAN_ANGGOTA_NOT_FOUND`.

> Endpoint #18 dan #19 disiapkan agar sistem dapat mencatat jabatan anggota. **Prosedur
> resmi** (penerbitan SK, persetujuan, pencatatan rapat) belum ditetapkan — aturan
> validasi di atas adalah batas minimum agar data konsisten. Backend boleh memperketat.

---

## D. Peran Anggota

**Peran** berbeda dari **jabatan**.

| | Peran | Jabatan |
|---|---|---|
| Contoh | `Pengurus`, `Pengawas`, `Pengelola` | `Ketua`, `Sekretaris`, `Bendahara` |
| Kardinalitas | **maksimal satu** per anggota per koperasi | banyak periode, satu aktif per nama |
| Sifat | kolom tersendiri pada keanggotaan (`ANGGOTA.id_peran`) | baris `JABATAN_ANGGOTA` |
| Efek | menentukan hak akses / menu yang tampil | menentukan sebutan fungsional di dalam peran |

Aturan eksklusivitas: satu anggota **tidak boleh** memegang dua peran sekaligus. Berganti
peran = peran lama dilepas, peran baru dipasang, dalam satu operasi.

### 20. `GET /koperasi/:idKoperasi/peran`

Opsi dropdown peran pada form data keanggotaan. Urut `urutan`, selalu menyertakan baris
`"Tanpa Peran"` (`id_peran: null`) di akhir sebagai pilihan melepas peran.

```json
{
  "success": true,
  "data": [
    { "id_peran": 1, "nama_peran": "Pengurus", "urutan": 1 },
    { "id_peran": 2, "nama_peran": "Pengawas", "urutan": 2 },
    { "id_peran": 3, "nama_peran": "Pengelola", "urutan": 3 }
  ]
}
```

- Hanya peran yang aktif (`peran.status = 'Aktif'`).
- Endpoint ini **tidak** memengaruhi `GET /koperasi/:idKoperasi/jabatan` (#17): jabatan
  tetap daftar struktural terpisah.

### 21. `PUT /koperasi/:idKoperasi/anggota/:idAnggota/peran`

Mengganti peran anggota. Idempoten: mengirim peran yang sama dengan peran saat ini → `200`
tanpa perubahan jabatan.

```json
{
  "id_peran": 2,
  "periode_mulai": "2026-11-03",
  "no_sk": "07/SK/KSP/2026",
  "tanggal_sk": "2026-11-01",
  "catatan": "Pergantian pengurus ke pengawas"
}
```

Melepas peran tanpa memilih peran baru — kirim `id_peran: null`:

```json
{ "id_peran": null, "periode_mulai": "2026-11-03" }
```

Field:

| Field | Wajib | Aturan |
|---|---|---|
| `id_peran` | ya | `1..n` dari #20, atau `null` untuk melepas peran |
| `periode_mulai` | ya | `YYYY-MM-DD` |
| `no_sk` | tidak | wajib bila `id_peran` **bukan** `null` dan berbeda dari peran saat ini |
| `tanggal_sk` | tidak | tidak boleh melewati `periode_mulai`; wajib bersama `no_sk` |
| `catatan` | tidak | string bebas, boleh `null` |

Perilaku backend:

1. Bila `id_peran` sama dengan peran aktif sekarang → tidak ada perubahan; `200`, dan field
   `berubah: false` pada respons.
2. Bila berbeda (termasuk `null`):
   - semua jabatan aktif anggota (`JABATAN_ANGGOTA.periode_selesai IS NULL`) **diakhiri
     otomatis** pada `periode_mulai` dengan `status = "Selesai"`;
   - peran lama ditutup pada `periode_mulai`, peran baru dicatat mulai tanggal itu
     (riwayat peran disimpan, tidak dihapus);
   - `id_peran: null` → tidak ada peran baru, seluruh jabatan aktif tetap diakhiri.
3. Sukses → `200` + bentuk #13 terbaru **ditambah** `peran` dan `riwayat_peran`.

```json
{
  "success": true,
  "message": "Peran anggota diperbarui",
  "data": {
    "berubah": true,
    "anggota": {
      "id_anggota": 7,
      "peran": {
        "id_peran": 2,
        "nama_peran": "Pengawas",
        "periode_mulai": "2026-11-03",
        "periode_selesai": null,
        "status": "Aktif",
        "no_sk": "07/SK/KSP/2026",
        "tanggal_sk": "2026-11-01"
      },
      "jabatan_diakhiri": [
        { "id_jabatan": 2, "nama_jabatan": "Sekretaris", "periode_selesai": "2026-11-03" }
      ]
    }
  }
}
```

Error:

| Kondisi | Respons |
|---|---|
| `id_peran` tidak ada di #20 | `404 PERAN_NOT_FOUND` |
| `no_sk`/`tanggal_sk` tidak lengkap saat ganti peran | `400 VALIDATION_ERROR` |
| `tanggal_sk > periode_mulai` | `400 VALIDATION_ERROR` |
| Anggota sudah punya peran yang sama tapi `no_sk` berbeda | `200` idempoten, `berubah: false` |
| Anggota non-aktif (`Keluar`) diberi peran | `409 ANGGOTA_TIDAK_AKTIF` |
| Tidak punya permission `anggota.update` | `403 FORBIDDEN` |
| Anggota tidak ada | `404 ANGGOTA_NOT_FOUND` |

> Pembatasan peran per jabatan (mis. hanya pemegang `peran.id_peran = 1` yang boleh mengubah)
> ditentukan kebijakan koperasi; batas minimum di atas hanya menjaga konsistensi data.
> Mengganti peran **selalu** mengakhiri jabatan aktif — bila koperasi ingin pemegang peran
> baru tetap menjabat, pengurus menambah jabatan baru lewat #18 setelah pergantian.