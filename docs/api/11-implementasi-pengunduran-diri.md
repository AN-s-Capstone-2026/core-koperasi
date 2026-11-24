# Implementasi Backend Pengunduran Diri Anggota (Keluar dari Koperasi)

Dokumen ini mencatat implementasi modul backend **Pengunduran Diri Anggota** pada `services/api`, migrasi skema PostgreSQL pada `scripts/06-pengunduran-diri.sql`, serta aturan bisnis dan kontrak API yang terintegrasi dengan frontend `clients/web`.

Dasar hukum acuan: **UU No. 25 Tahun 1992 tentang Perkoperasian** (Pasal 5 ayat (1) huruf a, Pasal 19 ayat (2), Pasal 17 ayat (2), dan Pasal 30 ayat (1) huruf f), di mana ketentuan teknis prosedur berasal dari konfigurasi AD/ART koperasi di server (`ketentuan_pengunduran_diri`).

---

## 1. Daftar Endpoint (11 Endpoint)

Semua endpoint memerlukan `Authorization: Bearer <access_token>` dan mengembalikan amplop standar:
- Sukses: `{ "success": true, "data": ... }`
- Gagal: `{ "success": false, "error": { "code": "...", "message": "..." } }`

### A. Area Anggota (`/me`)

| Method & Path | Akses | Deskripsi |
|---|---|---|
| `GET /me/pengunduran-diri` | Login (Anggota terdaftar) | Mengembalikan `ketentuan` AD/ART (`is_mock: false`), `ringkasan_keuangan` real-time dari DB, dan `pengajuan_terkini`. |
| `POST /me/pengunduran-diri` | Login (Anggota `Aktif`) | Membuat pengajuan baru berstatus `Diajukan` (`201 Created`). Menolak jika sudah ada pengajuan berjalan (`409 ACTIVE_RESIGNATION_EXISTS`). |
| `POST /me/pengunduran-diri/:id/batal` | Login (Pemilik pengajuan) | Membatalkan pengajuan selama status masih `Diajukan` → `Dibatalkan`. Status selain `Diajukan` ditolak dengan `409 CANNOT_CANCEL`. |

### B. Area Pengurus (Flow 26)

| Method & Path | Permission | Deskripsi |
|---|---|---|
| `GET /pengunduran-diri` | `anggota.view.all` **atau** `anggota.keluarkan` | Daftar antrean pengajuan (opsional query `?status=` dan `?q=`), masing-masing dilengkapi `ringkasan_keuangan` aktual dari DB. |
| `POST /pengunduran-diri/:id/tinjau` | `anggota.keluarkan` | Transisi `Diajukan` → `Ditinjau`. |
| `POST /pengunduran-diri/:id/kewajiban` | `anggota.keluarkan` | Mengirim pemberitahuan kewajiban (`pesan_pemberitahuan` wajib) → `Menunggu_Pelunasan`. |
| `POST /pengunduran-diri/:id/lunasi-kewajiban` | `anggota.keluarkan` | Mencatat pelunasan kewajiban (melunasi tagihan outstanding jika modul simpanan tersedia) → kembali ke `Ditinjau`. |
| `POST /pengunduran-diri/:id/akhiri-jabatan` | `anggota.keluarkan` **dan** `jabatan_anggota.assign` | Mengakhiri semua `jabatan_anggota` berstatus `Aktif` (`status = 'Selesai'`, `periode_selesai = CURRENT_DATE`), mencatat `keputusan` (`copot`), dan menginvalidasi cache permission. |
| `POST /pengunduran-diri/:id/berita-acara` | `anggota.keluarkan` | Menyusun Berita Acara / Lembar Penyelesaian (`settlement`) dengan menghitung ulang nominal simpanan & potongan kewajiban langsung dari DB. |
| `POST /pengunduran-diri/:id/setujui` | `anggota.keluarkan` | Menyetujui pengunduran diri secara atomik (`Disetujui`), menyimpan bukti pencairan (`Tunai`/`Transfer`), mengubah `anggota.status_keanggotaan = 'Keluar'` + `tanggal_keluar`, mencatat `keputusan` (`berhenti`) & `audit_log`, serta melepas hak akses anggota sambil mempertahankan peran `pengelola` aktif bila ada. |
| `POST /pengunduran-diri/:id/tolak` | `anggota.keluarkan` | Menolak pengajuan (`Ditolak`) dengan `alasan_penolakan` wajib minimal 10 karakter. |

> **Catatan upload berkas:** `DokumenService.Upload` (`POST /dokumen/upload`) diperluas untuk menerima nilai `tujuan = "pengunduran_diri"`.

---

## 2. State Machine & Aturan Validasi Bisnis

```text
[Belum Ada]
   │ (POST /me/pengunduran-diri)
   ▼
Diajukan ──(POST /me/pengunduran-diri/:id/batal)──► Dibatalkan
   │ (POST /pengunduran-diri/:id/tinjau)
   ▼
Ditinjau ◄──(POST /pengunduran-diri/:id/lunasi-kewajiban)──┐
   │                                                        │
   ├──(POST /pengunduran-diri/:id/kewajiban)──► Menunggu_Pelunasan
   │
   ├──(Kewajiban = 0 & Jabatan Aktif = 0)──► POST /berita-acara
   │        ├──(POST /setujui)──► Disetujui (anggota = Keluar)
   │        └──(POST /tolak)────► Ditolak
   │
   └──(POST /tolak)──► Ditolak
```

Aturan kunci yang ditegakkan di layer service & database:
1. **Satu pengajuan aktif per anggota:** Ditegakkan di transaksi service (`LockMember` + `HasActivePengajuan`) dan di level database melalui partial unique index `uq_pengunduran_diri_anggota_aktif`.
2. **Validasi input pengajuan:** `alasan` minimal 10 karakter, `pernyataan_disetujui` wajib `true`, `tanggal_pengajuan` tidak boleh di masa depan, dan seluruh dokumen dengan `wajib = true` pada `ketentuan.dokumen_wajib` diperiksa keberadaan, `nama_file`, `ukuran_byte` (`> 0` dan `<= maks_ukuran_byte`), serta `mime_type`.
3. **Prasyarat Flow 26:** Pembuatan Berita Acara dan Persetujuan menolak dengan `409 PREREQUISITE_NOT_MET` jika `total_seluruh_kewajiban > 0` atau masih terdapat `jabatan_anggota` berstatus `Aktif`.
4. **Perhitungan ulang server-side pada Berita Acara:** `CreateSettlement` menghitung `simpanan_pokok`, `simpanan_wajib`, `simpanan_sukarela`, `total_hak_simpanan`, `total_potongan_kewajiban`, dan `nominal_pencairan_bersih` langsung dari hasil query database (`BuildRingkasanKeuangan`) ditambah `shu_belum_diambil`, bukan dari angka yang dikirim client.
5. **Transaksi atomik & preservasi peran Pengelola pada `Approve`:**
   - Mengunci baris `pengunduran_diri_anggota` dan `anggota` (`FOR UPDATE`), memvalidasi ulang `berita_acara_dibuat == true`, kewajiban = 0, jabatan aktif kosong, serta `tanggal_keluar_resmi >= tanggal_masuk` dan `<= hari ini` (WIB).
   - Mengubah `anggota.status_keanggotaan = 'Keluar'` dan mengisi `anggota.tanggal_keluar` (data riwayat anggota tetap tersimpan).
   - Mencatat keputusan pada tabel `keputusan` (`entitas = 'anggota'`, `jenis = 'berhenti'`, `dasar = 'pengurus'`, `status = 'sementara'`).
   - Menginvalidasi cache permission Redis milik user terkait (`PermissionService.InvalidateCache`). Jalur permission keanggotaan otomatis gugur karena `anggota.status_keanggotaan <> 'Aktif'`, sedangkan jalur permission `pengelola` di `PermissionRepository` tetap aktif selama `pengelola.status = 'Aktif'`. Token JWT hanya dicabut (`RevokeAllUserTokens`) apabila user **tidak** memiliki status `pengelola` aktif.
6. **Integrasi adaptif dengan modul Simpanan:** Query ke `tagihan_simpanan`, `transaksi_simpanan`, dan `alokasi_pembayaran` diperiksa keberadaannya secara dinamis menggunakan `to_regclass('public.<table>') IS NOT NULL`. Hal ini menjaga agar modul tetap berjalan aman baik sebelum maupun sesudah branch modul Simpanan digabungkan ke `development`.

---

## 3. Perubahan Skema Database

File migrasi baru: [`scripts/06-pengunduran-diri.sql`](../../scripts/06-pengunduran-diri.sql)

- Tabel `ketentuan_pengunduran_diri` (1 baris per `id_koperasi`) + trigger `trg_koperasi_ketentuan_pengunduran_diri` + seed default idempoten (`ON CONFLICT DO NOTHING`) untuk koperasi yang sudah ada.
- Tabel `pengunduran_diri_anggota` + partial unique index `uq_pengunduran_diri_anggota_aktif` + index pencarian `idx_pengunduran_diri_koperasi_status` dan `idx_pengunduran_diri_anggota_updated`.
- Pembaruan constraint `dokumen_tujuan_check` untuk menambahkan nilai `'pengunduran_diri'`.

### Penerapan pada Database Existing

Jalankan script migrasi secara manual pada database PostgreSQL target (aman dijalankan ulang / idempoten, jangan hapus volume database):

```bash
psql -U <postgres_user> -d <postgres_db> -f scripts/06-pengunduran-diri.sql
```

---

## 4. Arsitektur File Backend

| Komponen | Lokasi File | Peran |
|---|---|---|
| Migrasi SQL | `scripts/06-pengunduran-diri.sql` | DDL tabel, index, constraint dokumen, trigger & seed AD/ART default |
| Model / DTO | `services/api/internal/models/pengunduran_diri.go` | Struct respons & request payload sesuai kontrak `clients/web/types/pengunduran-diri.ts` |
| Repository | `services/api/internal/repositories/pengunduran_diri_repo.go` | Query & mutasi transaksi (`Querier`/`WithTx`), agregasi keuangan & jabatan, pelunasan tagihan, pengakhiran jabatan |
| Service | `services/api/internal/services/pengunduran_diri_service.go` | State machine, validasi bisnis, kalkulasi ulang settlement, transaksi atomik persetujuan |
| Handler | `services/api/internal/handlers/pengunduran_diri_handler.go` | 11 handler HTTP, pemetaan `PengunduranDiriError`, pencatatan `audit_log` |
| Middleware | `services/api/internal/middleware/permission.go` | Penambahan `RequireAnyPermission` untuk `GET /pengunduran-diri` |
| Dokumen | `services/api/internal/services/dokumen_service.go` | Mengizinkan tujuan `'pengunduran_diri'` pada `validDokumenTujuan` |
| Routing & Wiring | `services/api/internal/routes/routes.go`, `services/api/cmd/api/main.go` | Registrasi 11 endpoint dan dependency injection |
| Unit Test | `services/api/internal/services/pengunduran_diri_service_test.go`, `services/api/internal/services/validation_test.go` | Pengujian validasi input, state machine, prasyarat Flow 26, dan kalkulasi settlement |

---

## 5. Catatan Verifikasi & Batasan

- Unit test mencakup validasi form & dokumen wajib, transisi state machine, evaluasi prasyarat Flow 26, kalkulasi settlement dari `ringkasan_keuangan`, serta validasi persetujuan dan penolakan.
- Pengujian unit tidak mengeksekusi query langsung ke PostgreSQL atau Redis; pengujian integrasi terhadap database nyata (termasuk constraint SQL, transaksi `FOR UPDATE`, pelunasan `tagihan_simpanan`, dan migrasi `06-pengunduran-diri.sql`) perlu dijalankan pada environment Docker/PostgreSQL target setelah migrasi diterapkan.
- Pencatatan jurnal kas keluar Flow 22 disimpan sebagai ringkasan `catatan_buku_koperasi` pada kolom `penyelesaian` karena modul kas/buku besar belum tersedia di `services/api`.
