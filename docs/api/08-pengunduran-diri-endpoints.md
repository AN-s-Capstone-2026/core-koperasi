# Kontrak & Panduan Implementasi Backend — Pengunduran Diri Anggota (Keluar dari Koperasi)

> **Konsumen Frontend:**
> - Area Anggota: `clients/web` → `/dashboard/anggota/keanggotaan` (`PengunduranDiriSection.tsx`)
> - Area Pengurus (Flow 26): `clients/web` → `/dashboard/pengurus/pengunduran-diri` (`PengunduranDiriPengurusView.tsx`)
>
> **Referensi Kode Frontend:**
> - Tipe kontrak: `clients/web/types/pengunduran-diri.ts`
> - Klien API & helper: `clients/web/lib/pengunduran-diri.ts`
>
> **Status:** Menunggu implementasi backend Go (`services/api`) & migrasi database (`scripts/`). Selama endpoint di bawah belum tersedia (404), frontend otomatis menampilkan fallback berlabel *"Contoh data mock"* dan akan **otomatis beralih ke data real** begitu endpoint-endpoint ini aktif dan mengembalikan bentuk JSON yang sesuai.

---

## 1. Ringkasan Aturan Bisnis & Dasar Hukum

1. **Dasar Hukum (UU No. 25 Tahun 1992 tentang Perkoperasian):**
   - **Pasal 5 ayat (1) huruf a & Penjelasannya:** Keanggotaan bersifat sukarela dan terbuka; anggota berhak mengundurkan diri sesuai syarat dalam Anggaran Dasar.
   - **Pasal 19 ayat (2):** Keanggotaan dapat diperoleh atau diakhiri setelah syarat dalam Anggaran Dasar dipenuhi.
   - **Pasal 17 ayat (2) & Pasal 30 ayat (1) huruf f:** Berakhirnya keanggotaan dicatat oleh Pengurus pada Buku Daftar Anggota.
2. **Ketentuan AD/ART Datang dari Server (`ketentuan`):**
   - Rincian prosedur (masa pemberitahuan, tata cara pelunasan kewajiban, pencairan simpanan, daftar dokumen wajib) **diatur oleh AD/ART masing-masing koperasi**, bukan angka tetap di frontend. Backend wajib mengirimkan objek `ketentuan` pada `GET /me/pengunduran-diri`.
3. **Alur Status Pengajuan (State Machine):**
   ```text
   [Belum Ada]
      │ (Anggota submit)
      ▼
   Diajukan ──(Anggota batal sebelum diproses)──► Dibatalkan
      │ (Pengurus mulai tinjau)
      ▼
   Ditinjau ◄──(Pengurus catat pelunasan / Flow 17)──┐
      │                                              │
      ├──(Ada kewajiban belum lunas)──► Menunggu_Pelunasan
      │
      ├──(Kewajiban lunas & tidak ada jabatan aktif)──► Buat Berita Acara (Settlement)
      │        ├──(Pengurus setujui + bukti pencairan)──► Disetujui (Status anggota = Keluar/Berhenti)
      │        └──(Pengurus tolak + wajib isi alasan)───► Ditolak
      │
      └──(Pengurus tolak + wajib isi alasan)────────────► Ditolak
   ```
4. **Aturan Kunci Validasi Backend:**
   - Satu anggota hanya boleh memiliki **1 pengajuan berjalan** (`Diajukan`, `Ditinjau`, atau `Menunggu_Pelunasan`).
   - Anggota **hanya** boleh membatalkan pengajuan saat status masih `Diajukan` (belum masuk `Ditinjau`).
   - Pengurus **tidak boleh** membuat Berita Acara / menyetujui bila masih ada kewajiban belum lunas **atau** anggota masih memegang jabatan aktif (`jabatan_anggota.status = 'Aktif'`).
   - Saat **Disetujui**, backend wajib menjalankan transaksi atomik (DB transaction):
     1. Menyimpan metode pencairan (`Tunai` / `Transfer`), nomor & bukti pencairan/kuitansi.
     2. Mencatat Dana Keluar di Buku Koperasi (Flow 22, bila modul kas sudah tersedia).
     3. Mengubah `anggota.status_keanggotaan = 'Keluar'` dan mengisi `anggota.tanggal_keluar` (riwayat anggota tetap tersimpan, bukan hard delete).
     4. Melepas peran Anggota pada sesi/hak akses (peran **Pengelola** di tabel `pengelola` **tetap dipertahankan** jika ada).
     5. Mencatat riwayat pada tabel `keputusan` dan `audit_log`.
   - Saat **Ditolak**, `alasan_penolakan` wajib diisi (minimal 10 karakter).

---

## 2. Daftar Endpoint yang Dibutuhkan Frontend

Semua endpoint memakai header `Authorization: Bearer <access_token>` dan format amplop respons standar backend Go:
- Sukses: `{ "success": true, "data": ... }`
- Gagal: `{ "success": false, "error": { "code": "ERROR_CODE", "message": "Pesan ramah pengguna" } }`

### A. Area Anggota (Pemilik Sesi `/me`)

| # | Method & Path | Akses | Deskripsi |
|---|---|---|---|
| 1 | `GET /me/pengunduran-diri` | Login (Anggota aktif) | Mengambil ketentuan AD/ART (`ketentuan`), ringkasan catatan keuangan (`ringkasan_keuangan`), dan pengajuan terkini (`pengajuan_terkini`). |
| 2 | `POST /me/pengunduran-diri` | Login (Anggota aktif) | Mengirim permohonan pengunduran diri baru → status `Diajukan`. |
| 3 | `POST /me/pengunduran-diri/:id/batal` | Login (Pemilik pengajuan) | Membatalkan pengajuan selama status masih `Diajukan` → status `Dibatalkan`. |

### B. Area Pengurus (Flow 26)

| # | Method & Path | Permission Disarankan | Deskripsi |
|---|---|---|---|
| 4 | `GET /pengunduran-diri` | `anggota.view.all` / `anggota.keluarkan` | Mengambil seluruh daftar antrean pengajuan pengunduran diri (opsional query: `?status=&q=`). |
| 5 | `POST /pengunduran-diri/:id/tinjau` | `anggota.keluarkan` | Mengubah status `Diajukan` → `Ditinjau`. |
| 6 | `POST /pengunduran-diri/:id/kewajiban` | `anggota.keluarkan` | Mengirim pemberitahuan kewajiban + rincian ke anggota → status `Menunggu_Pelunasan`. |
| 7 | `POST /pengunduran-diri/:id/lunasi-kewajiban` | `anggota.keluarkan` | Mencatat pelunasan kewajiban (integrasi Flow 17) → status kembali `Ditinjau` dengan kewajiban Rp 0. |
| 8 | `POST /pengunduran-diri/:id/akhiri-jabatan` | `anggota.keluarkan` + `jabatan_anggota.assign` | Mengakhiri jabatan aktif anggota terlebih dahulu (integrasi Flow 12). |
| 9 | `POST /pengunduran-diri/:id/berita-acara` | `anggota.keluarkan` | Menghitung & menyimpan Berita Acara / Lembar Penyelesaian (`settlement`). |
| 10 | `POST /pengunduran-diri/:id/setujui` | `anggota.keluarkan` | Menyetujui pengunduran diri, mencatat pencairan simpanan (`Tunai`/`Transfer` + bukti), ubah status anggota menjadi `Keluar` + isi `tanggal_keluar`, catat `keputusan` & `audit_log`. |
| 11 | `POST /pengunduran-diri/:id/tolak` | `anggota.keluarkan` | Menolak pengajuan (`Ditolak`) dengan `alasan_penolakan` wajib diisi. |

---

## 3. Spesifikasi Detail Request & Response

### 3.1 `GET /me/pengunduran-diri`

**Response `200 OK`:**
```json
{
  "success": true,
  "data": {
    "ketentuan": {
      "is_mock": false,
      "sumber_ketentuan": "AD/ART Koperasi Bab IV Pasal 12",
      "catatan_masa_pemberitahuan": "Pengajuan diproses pengurus setelah verifikasi dokumen dan keuangan selesai.",
      "catatan_penyelesaian_kewajiban": "Seluruh tunggakan simpanan wajib dan kewajiban lain wajib dilunasi sebelum pencairan.",
      "catatan_pencairan_simpanan": "Simpanan pokok, wajib, sukarela, dan hak SHU yang belum diambil dicairkan berdasarkan Berita Acara Penyelesaian.",
      "dokumen_wajib": [
        {
          "kode": "surat_permohonan",
          "label": "Surat Permohonan Pengunduran Diri",
          "deskripsi": "Surat permohonan bertanda tangan anggota.",
          "wajib": true,
          "format_diterima": ["application/pdf", "image/jpeg", "image/png"],
          "maks_ukuran_byte": 5242880
        },
        {
          "kode": "foto_ktp",
          "label": "Foto / Scan KTP",
          "deskripsi": "Identitas KTP anggota aktif.",
          "wajib": true,
          "format_diterima": ["image/jpeg", "image/png", "application/pdf"],
          "maks_ukuran_byte": 5242880
        },
        {
          "kode": "bukti_kepemilikan_simpanan",
          "label": "Bukti Kepemilikan Simpanan / Buku Anggota",
          "deskripsi": "Bukti kepemilikan simpanan atau buku anggota.",
          "wajib": true,
          "format_diterima": ["application/pdf", "image/jpeg", "image/png"],
          "maks_ukuran_byte": 5242880
        }
      ]
    },
    "ringkasan_keuangan": {
      "is_mock": false,
      "simpanan_pokok_terbayar": 500000,
      "simpanan_wajib_terbayar": 1200000,
      "saldo_simpanan_sukarela": 2500000,
      "shu_belum_diambil": 350000,
      "total_simpanan_tercatat": 4200000,
      "total_tunggakan_simpanan": 150000,
      "total_kewajiban_lain": 0,
      "total_seluruh_kewajiban": 150000,
      "estimasi_hak_bersih": 4050000,
      "rincian_kewajiban": [
        {
          "id_kewajiban": "INV/SW/2026/11/A-0001",
          "kategori": "Tunggakan Simpanan Wajib",
          "deskripsi": "Simpanan Wajib — Periode November 2026",
          "periode": "2026-11",
          "nominal_sisa": 150000,
          "status": "Belum Dibayar"
        }
      ],
      "jabatan_aktif": ["Sekretaris Unit"]
    },
    "pengajuan_terkini": null
  }
}
```
> Jika anggota sudah memiliki pengajuan (sedang berjalan atau riwayat terakhir), isi field `pengajuan_terkini` dengan bentuk objek `PengajuanPengunduranDiri` (lihat §3.2).

---

### 3.2 `POST /me/pengunduran-diri`

**Request Body:**
```json
{
  "id_anggota": 1,
  "no_anggota": "A-0001",
  "tanggal_pengajuan": "2026-11-24",
  "alasan": "Pindah domisili ke luar kota sehingga tidak dapat aktif lagi.",
  "pernyataan_disetujui": true,
  "dokumen": [
    {
      "kode_dokumen": "surat_permohonan",
      "nama_syarat": "Surat Permohonan Pengunduran Diri",
      "id_dokumen": 101,
      "nama_file": "surat_permohonan.pdf",
      "ukuran_byte": 245120,
      "mime_type": "application/pdf",
      "diunggah_pada": "2026-11-24T04:00:00Z"
    }
  ]
}
```
> **Catatan unggah file:** Untuk penyimpanan berkas fisik ke MinIO, tim backend dapat menggunakan endpoint `POST /dokumen/upload` yang sudah ada (dengan menambah nilai `tujuan` baru `"pengunduran_diri"` atau mengizinkan upload file pada endpoint ini).

**Response `201 Created` (`PengajuanPengunduranDiri`):**
```json
{
  "success": true,
  "data": {
    "id_pengajuan": "RESIGN-20261124-0001",
    "id_anggota": 1,
    "no_anggota": "A-0001",
    "nama_anggota": "Budi Santoso",
    "tanggal_pengajuan": "2026-11-24",
    "alasan": "Pindah domisili ke luar kota sehingga tidak dapat aktif lagi.",
    "status": "Diajukan",
    "pernyataan_disetujui": true,
    "dokumen": [...],
    "ringkasan_keuangan": {...},
    "catatan_pengurus": "Menunggu tinjauan Pengurus.",
    "alasan_penolakan": null,
    "pemberitahuan_kewajiban": null,
    "berita_acara_dibuat": false,
    "penyelesaian": null,
    "diperbarui_pada": "2026-11-24T04:01:00Z",
    "is_mock": false
  }
}
```

**Error Code yang Diharapkan:**
- `400 VALIDATION_ERROR` — alasan kosong / < 10 karakter, dokumen wajib belum lengkap, atau `pernyataan_disetujui` = `false`.
- `409 ACTIVE_RESIGNATION_EXISTS` — anggota sudah memiliki pengajuan yang sedang berjalan (`Diajukan` / `Ditinjau` / `Menunggu_Pelunasan`).
- `403 FORBIDDEN` — user bukan anggota aktif.

---

### 3.3 `POST /me/pengunduran-diri/:id/batal`

- **Request Body:** kosong.
- **Validasi:** Hanya boleh jika pemilik pengajuan = user yang login **dan** `status == "Diajukan"`.
- **Response `200 OK`:** Objek `PengajuanPengunduranDiri` dengan `status: "Dibatalkan"`.
- **Error:** `409 CANNOT_CANCEL` bila status sudah `Ditinjau` atau lebih lanjut.

---

### 3.4 `GET /pengunduran-diri` (Area Pengurus)

- **Query opsional:** `?status=Diajukan&q=budi`
- **Response `200 OK`:**
  ```json
  {
    "success": true,
    "data": [
      {
        "id_pengajuan": "RESIGN-20261124-0001",
        "id_anggota": 1,
        "no_anggota": "A-0001",
        "nama_anggota": "Budi Santoso",
        "tanggal_pengajuan": "2026-11-24",
        "alasan": "...",
        "status": "Diajukan",
        "pernyataan_disetujui": true,
        "dokumen": [...],
        "ringkasan_keuangan": {...},
        "catatan_pengurus": "...",
        "alasan_penolakan": null,
        "pemberitahuan_kewajiban": null,
        "berita_acara_dibuat": false,
        "penyelesaian": null,
        "diperbarui_pada": "2026-11-24T04:01:00Z",
        "is_mock": false
      }
    ]
  }
  ```
> Pastikan setiap item menyertakan `ringkasan_keuangan` (termasuk `total_seluruh_kewajiban`, `rincian_kewajiban`, dan `jabatan_aktif`) agar frontend dapat mengevaluasi prasyarat Flow 26 secara real-time.

---

### 3.5 Aksi Pemrosesan Pengurus (Flow 26)

Seluruh endpoint aksi di bawah mengembalikan `200 OK` dengan `{ "success": true, "data": PengajuanPengunduranDiri }` yang sudah terbarui:

1. **`POST /pengunduran-diri/:id/tinjau`**
   - Body: kosong.
   - Syarat: `status == "Diajukan"` → ubah menjadi `"Ditinjau"`.

2. **`POST /pengunduran-diri/:id/kewajiban`**
   - Body:
     ```json
     { "pesan_pemberitahuan": "Mohon melunasi tunggakan simpanan wajib Rp 150.000 melalui Bendahara." }
     ```
   - Aksi: ubah `status` menjadi `"Menunggu_Pelunasan"`, simpan `pemberitahuan_kewajiban`, kirim notifikasi ke anggota.

3. **`POST /pengunduran-diri/:id/lunasi-kewajiban`**
   - Body: kosong (atau referensi pembayaran Flow 17 bila sudah ada).
   - Aksi: tandai kewajiban lunas, ubah `status` kembali menjadi `"Ditinjau"`, `pemberitahuan_kewajiban = null`.

4. **`POST /pengunduran-diri/:id/akhiri-jabatan`**
   - Body: kosong.
   - Aksi: akhiri seluruh baris `jabatan_anggota` aktif milik anggota tersebut (`status = 'Selesai'`, `periode_selesai = CURRENT_DATE`) + catat `keputusan` & `audit_log` (Flow 12).

5. **`POST /pengunduran-diri/:id/berita-acara`**
   - Syarat: `total_seluruh_kewajiban == 0` dan `jabatan_aktif` kosong.
   - Body:
     ```json
     {
       "no_berita_acara": "BA-SETTLE/20261124/0001",
       "tanggal_penyelesaian": "2026-11-24",
       "simpanan_pokok": 500000,
       "simpanan_wajib": 1200000,
       "simpanan_sukarela": 2500000,
       "shu_belum_diambil": 350000,
       "total_hak_simpanan": 4550000,
       "total_potongan_kewajiban": 0,
       "nominal_pencairan_bersih": 4550000
     }
     ```
   - Catatan penting: Backend sebaiknya menghitung ulang total hak simpanan & potongan dari database (jangan hanya percaya angka dari client) dan menyimpan `berita_acara_dibuat = true` beserta objek `penyelesaian`.

6. **`POST /pengunduran-diri/:id/setujui`**
   - Syarat: `berita_acara_dibuat == true`, kewajiban lunas, tidak ada jabatan aktif.
   - Body:
     ```json
     {
       "metode_pencairan": "Transfer",
       "nama_file_bukti_pencairan": "bukti_transfer_0001.pdf",
       "no_bukti_pencairan": "KW-CAIR/20261124/0001",
       "tanggal_keluar_resmi": "2026-11-24",
       "catatan_pengurus": "Dana ditransfer ke rekening anggota."
     }
     ```
   - Aksi atomik: ubah status pengajuan → `"Disetujui"`, ubah `anggota.status_keanggotaan = 'Keluar'`, set `anggota.tanggal_keluar`, catat `keputusan` (`jenis = 'berhenti'`) & `audit_log`, kirim notifikasi ke anggota.

7. **`POST /pengunduran-diri/:id/tolak`**
   - Body:
     ```json
     { "alasan_penolakan": "Dokumen bukti kepemilikan simpanan tidak terbaca jelas." }
     ```
   - Validasi: `alasan_penolakan` wajib diisi (minimal 10 karakter).
   - Aksi: ubah status pengajuan → `"Ditolak"`, simpan `alasan_penolakan`, catat `audit_log`, kirim notifikasi ke anggota.

---

## 4. Saran Skema Tabel Database (PostgreSQL)

Untuk file migrasi baru (mis. `scripts/06-pengunduran-diri.sql`):

1. **`ketentuan_pengunduran_diri`** (1 baris per `id_koperasi`):
   - `id_ketentuan SERIAL PRIMARY KEY`
   - `id_koperasi INT NOT NULL UNIQUE REFERENCES koperasi(id_koperasi)`
   - `sumber_ketentuan VARCHAR(255) NOT NULL`
   - `catatan_masa_pemberitahuan TEXT NOT NULL`
   - `catatan_penyelesaian_kewajiban TEXT NOT NULL`
   - `catatan_pencairan_simpanan TEXT NOT NULL`
   - `dokumen_wajib JSONB NOT NULL` (berisi array syarat dokumen wajib)
   - `updated_at TIMESTAMPTZ DEFAULT NOW()`

2. **`pengunduran_diri_anggota`**:
   - `id_pengajuan VARCHAR(40) PRIMARY KEY` (atau `SERIAL` + kolom `kode_pengajuan`)
   - `id_koperasi INT NOT NULL REFERENCES koperasi(id_koperasi)`
   - `id_anggota INT NOT NULL REFERENCES anggota(id_anggota)`
   - `tanggal_pengajuan DATE NOT NULL DEFAULT CURRENT_DATE`
   - `alasan TEXT NOT NULL`
   - `status VARCHAR(30) NOT NULL CHECK (status IN ('Diajukan','Ditinjau','Menunggu_Pelunasan','Disetujui','Ditolak','Dibatalkan'))`
   - `pernyataan_disetujui BOOLEAN NOT NULL DEFAULT TRUE`
   - `dokumen JSONB NOT NULL DEFAULT '[]'::jsonb`
   - `catatan_pengurus TEXT`
   - `alasan_penolakan TEXT`
   - `pemberitahuan_kewajiban TEXT`
   - `berita_acara_dibuat BOOLEAN NOT NULL DEFAULT FALSE`
   - `penyelesaian JSONB`
   - `diproses_oleh INT REFERENCES users(id_user)`
   - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
   - `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
   - Partial unique index untuk mencegah 2 pengajuan aktif bersamaan:
     ```sql
     CREATE UNIQUE INDEX uq_pengunduran_diri_anggota_aktif
       ON pengunduran_diri_anggota(id_anggota)
       WHERE status IN ('Diajukan', 'Ditinjau', 'Menunggu_Pelunasan');
     ```

---

## 5. Checklist Verifikasi Integrasi dengan Frontend

Setelah backend mengimplementasikan endpoint di atas dan container `api` di-rebuild (`docker compose up -d --build api`):
1. Buka `/dashboard/anggota/keanggotaan` → badge kuning **`Contoh data mock`** akan otomatis hilang apabila `GET /me/pengunduran-diri` mengembalikan `ketentuan.is_mock: false` dan `ringkasan_keuangan.is_mock: false`.
2. Submit pengajuan dari Dashboard Anggota → data tersimpan di PostgreSQL dengan status `Diajukan`.
3. Buka `/dashboard/pengurus/pengunduran-diri` → banner kuning *"Mode Contoh Data Mock"* otomatis hilang, dan pengajuan anggota muncul langsung dari `GET /pengunduran-diri`.
4. Jalankan alur **Tinjau → Kewajiban/Pelunasan → Akhiri Jabatan → Berita Acara → Setujui / Tolak** → status di Dashboard Anggota otomatis ikut berubah tanpa perlu modifikasi ulang di frontend.
