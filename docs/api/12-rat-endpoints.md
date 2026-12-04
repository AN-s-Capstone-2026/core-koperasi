# Kontrak API Usulan — Rapat Anggota Tahunan (RAT)

Status: **usulan frontend + mock**. Dokumen ini menjadi kontrak implementasi backend Go/PostgreSQL berikutnya.

## 1. Tujuan dan peran

Modul RAT melayani tiga peran:

- **Anggota**: melihat jadwal, agenda, status, dan versi terbaru LPJ, Rencana Anggaran, serta LHP.
- **Pengurus**: membuat/mengubah/membatalkan jadwal, mengubah status rapat, dan mengunggah LPJ serta Rencana Anggaran.
- **Pengawas**: membaca bahan pemeriksaan dan mengunggah LHP selama periode unggah.

Semua resource diisolasi berdasarkan `id_koperasi`. Server wajib memperoleh identitas, koperasi, dan peran dari sesi; field peran dari body tidak boleh menjadi dasar otorisasi.

## 2. Keputusan domain

1. Hanya boleh ada satu RAT berstatus selain `Dibatalkan` untuk kombinasi `(id_koperasi, tahun_buku)`.
2. Jika pengurus melanjutkan saat jadwal tahun yang sama sudah ada, server membatalkan jadwal lama dan membuat jadwal baru dalam satu transaksi.
3. Status: `Terjadwal | Berlangsung | Selesai | Dibatalkan`.
4. RAT `Selesai` atau `Dibatalkan` terkunci: jadwal dan dokumen tidak dapat diubah lagi.
5. Dokumen terdiri dari `LPJ`, `Rencana Anggaran`, dan `LHP`. Unggahan baru membuat versi baru; versi lama tidak ditimpa.
6. LPJ dan Rencana Anggaran hanya dapat diunggah Pengurus. LHP hanya dapat diunggah Pengawas.
7. LHP dapat diunggah sejak waktu mulai RAT sampai `batas_upload_dokumen`, selama status belum `Selesai`/`Dibatalkan`.
8. Zona waktu bisnis adalah `Asia/Jakarta`. Tanggal rapat disimpan sebagai `DATE`, waktu sebagai `TIME`, dan timestamp sebagai `TIMESTAMPTZ`.
9. Anggota selalu membaca versi dokumen terbaru. Riwayat versi tetap tersedia bagi auditor/pengurus.

## 3. Format respons

Sukses:

```json
{ "success": true, "data": {}, "message": "Opsional" }
```

Gagal:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Pesan aman untuk pengguna",
    "details": {}
  }
}
```

## 4. Model RAT

```json
{
  "id_rat": 1,
  "id_koperasi": 3,
  "tahun_buku": 2026,
  "tanggal": "2026-11-20",
  "waktu_mulai": "09:00",
  "mode": "Hybrid",
  "lokasi": "Aula Koperasi Sejahtera",
  "tautan": "https://meet.example.test/rat-2026",
  "agenda": ["Laporan pertanggungjawaban pengurus"],
  "status": "Berlangsung",
  "batas_upload_dokumen": "2026-11-30T23:59:59+07:00",
  "dibuat_oleh": "Budi Santoso",
  "dibuat_pada": "2026-11-15T08:00:00+07:00",
  "diperbarui_pada": "2026-11-20T10:30:00+07:00",
  "dokumen": [],
  "riwayat": []
}
```

Aturan mode:

- `Luring`: `lokasi` wajib, `tautan` harus `null`.
- `Daring`: `tautan` HTTPS wajib, `lokasi` harus `null`.
- `Hybrid`: `lokasi` dan tautan HTTPS wajib.

## 5. Endpoint

### R1 — Daftar RAT

`GET /koperasi/:idKoperasi/rat?tahun=&status=&page=1&limit=20`

Permission: `rat.view`. Anggota hanya menerima dokumen versi terbaru; pengurus/pengawas dapat menerima seluruh versi melalui detail.

### R2 — Detail RAT

`GET /koperasi/:idKoperasi/rat/:idRat`

Permission: `rat.view`. RAT dari koperasi lain harus dibalas `404`, bukan `403`, untuk menghindari kebocoran keberadaan resource.

### R3 — Buat jadwal

`POST /koperasi/:idKoperasi/rat`

Permission: `rat.manage`. Wajib `Idempotency-Key`.

```json
{
  "tahun_buku": 2027,
  "tanggal": "2027-02-15",
  "waktu_mulai": "09:00",
  "mode": "Luring",
  "lokasi": "Aula koperasi",
  "tautan": null,
  "agenda": ["LPJ 2026", "Rencana kerja 2027"],
  "batas_upload_dokumen": "2027-02-22T23:59:59+07:00",
  "lanjut_meski_ada": false
}
```

Konflik tahun mengembalikan `409 RAT_TAHUN_SUDAH_ADA` dengan `details.id_rat`. Bila `lanjut_meski_ada=true`, jadwal lama dibatalkan dan jadwal baru dibuat secara atomik.

### R4 — Ubah jadwal atau status

`PATCH /koperasi/:idKoperasi/rat/:idRat`

Permission: `rat.manage`. Hanya field yang dikirim yang berubah. Perubahan status dan jadwal wajib menulis riwayat audit.

Contoh status:

```json
{ "status": "Selesai" }
```

### R5 — Unggah dokumen

`POST /koperasi/:idKoperasi/rat/:idRat/dokumen`

Permission:

- `rat.document.manage` untuk `LPJ` dan `Rencana Anggaran`.
- `rat.lhp.upload` untuk `LHP`.

Produksi menggunakan `multipart/form-data`:

- `jenis`: enum dokumen.
- `file`: isi PDF.

Respons mengembalikan RAT detail yang telah diperbarui. Mock menerima metadata JSON (`nama_file`, `mime`, `ukuran`, `peran_pengunggah`) karena tidak menyimpan berkas nyata; ini bukan kontrak keamanan produksi.

### R6 — Baca/unduh dokumen

`GET /koperasi/:idKoperasi/rat/:idRat/dokumen/:idDokumen`

Permission: `rat.view`. Respons dapat berupa stream PDF dengan `Content-Disposition: inline`, atau redirect singkat ke signed URL privat. URL maksimal berlaku 5 menit dan tidak boleh dapat ditebak.

### R7 — Daftar versi dokumen

`GET /koperasi/:idKoperasi/rat/:idRat/dokumen?jenis=LPJ`

Permission: `rat.audit.view` atau kewenangan Pengurus/Pengawas yang sesuai.

## 6. Validasi unggahan

Backend wajib menerapkan seluruh kontrol berikut; validasi browser hanya untuk UX:

1. Ukuran maksimum 10 MiB.
2. Ekstensi `.pdf`, MIME `application/pdf`, dan magic bytes `%PDF-` harus cocok.
3. Nama object storage dibuat server (UUID), tidak memakai nama file pengguna sebagai path.
4. Berkas disimpan di bucket privat; tidak boleh dieksekusi atau disajikan sebagai HTML.
5. Nama file asli disanitasi untuk header `Content-Disposition`.
6. Pemindaian malware dilakukan sebelum status dokumen menjadi `Tersedia` jika scanner tersedia.
7. Operasi metadata dan finalisasi object harus idempoten; object yatim dibersihkan oleh job terjadwal.

## 7. Notifikasi

Perubahan berikut menghasilkan event outbox dalam transaksi yang sama:

- `RAT_SCHEDULED`: jadwal baru diterbitkan.
- `RAT_UPDATED`: tanggal, waktu, lokasi, tautan, atau agenda berubah.
- `RAT_CANCELLED`: RAT dibatalkan.
- `RAT_DOCUMENT_AVAILABLE`: LPJ/Rencana Anggaran/LHP versi baru tersedia.

Consumer membuat notifikasi in-app untuk seluruh anggota koperasi. Kegagalan pengiriman tidak boleh membatalkan perubahan RAT; outbox di-retry secara idempoten.

## 8. Error code

| HTTP | Code | Kondisi |
|---|---|---|
| 400 | `INVALID_JSON` | Body tidak dapat diparsing |
| 401 | `UNAUTHORIZED` | Sesi tidak valid |
| 403 | `FORBIDDEN` | Peran/permission tidak cukup |
| 404 | `RAT_NOT_FOUND` | RAT tidak ada dalam tenant |
| 409 | `RAT_TAHUN_SUDAH_ADA` | Ada RAT aktif pada tahun sama |
| 409 | `RAT_TERKUNCI` | RAT selesai/dibatalkan |
| 409 | `PERIODE_UNGGAH_BERAKHIR` | LHP di luar periode |
| 422 | `VALIDATION_ERROR` | Jadwal/mode/agenda tidak valid |
| 422 | `DOKUMEN_TIDAK_VALID` | Tipe, ukuran, atau isi berkas salah |

## 9. Skema data usulan

```sql
RAT(
  id_rat PK, id_koperasi FK, tahun_buku SMALLINT, tanggal DATE,
  waktu_mulai TIME, mode VARCHAR(10), lokasi TEXT NULL, tautan TEXT NULL,
  agenda JSONB, status VARCHAR(20), batas_upload_dokumen TIMESTAMPTZ,
  dibuat_oleh FK USER, dibuat_pada TIMESTAMPTZ, diperbarui_pada TIMESTAMPTZ
)

DOKUMEN_RAT(
  id_dokumen PK, id_rat FK, jenis VARCHAR(30), versi INT,
  object_key TEXT UNIQUE, nama_file_asli TEXT, mime VARCHAR(100), ukuran BIGINT,
  checksum_sha256 CHAR(64), status_scan VARCHAR(20), diunggah_oleh FK USER,
  peran_pengunggah VARCHAR(20), diunggah_pada TIMESTAMPTZ,
  UNIQUE(id_rat, jenis, versi)
)

RIWAYAT_RAT(
  id_riwayat PK, id_rat FK, jenis VARCHAR(30), pesan TEXT,
  data_sebelum JSONB NULL, data_sesudah JSONB NULL,
  pelaku FK USER, dibuat_pada TIMESTAMPTZ
)
```

Gunakan partial unique index untuk satu RAT aktif per tahun:

```sql
CREATE UNIQUE INDEX uq_rat_aktif_tahun
ON rat(id_koperasi, tahun_buku)
WHERE status <> 'Dibatalkan';
```

## 10. Pemetaan flowchart

- Anggota: R1/R2 → detail RAT → dokumen versi terbaru → R6.
- Pengurus: R3 → R4 → R5 untuk LPJ/Rencana Anggaran → R4 status/cancel.
- Pengawas: R1/R2 → baca LPJ → R5 untuk LHP selama periode unggah.
- Notifikasi jadwal, perubahan, pembatalan, dan dokumen berasal dari event outbox pada §7.
