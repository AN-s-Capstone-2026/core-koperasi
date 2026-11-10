# Usulan Endpoint — Pengelola & Tambah Anggota (dashboard pengurus)

> Konsumen: `clients/web` → `/dashboard/pengurus/pengelola` dan Buku Anggota.
> Status: **USULAN dari frontend.** Belum disepakati dengan backend.
> Semua path ada di satu objek `PATH` pada `clients/web/lib/pengelola.ts`,
> jadi bila bentuk URL berbeda, cukup diubah di sana.

## Aturan bisnis yang dipakai frontend

- Pengelola adalah entitas sendiri (tabel `PENGELOLA`), bukan sekadar peran.
- **Satu orang boleh sekaligus anggota dan pengelola.** "Jadikan pengelola"
  dan "jadikan anggota" bersifat *menambah*, bukan mengganti.
- Pengelola → Anggota dan Anggota → Pengelola **tidak dari nol**: data diri
  diambil dari `INDIVIDU` yang sudah ada.

## Yang sudah ada di `openapi.yaml`

`GET /pengelola`, `POST /pengelola` (`CreatePengelolaRequest`: `id_individu`,
`nip`, `posisi_fungsional`, `id_unit_kerja`, `tanggal_masuk_kerja`).

## Yang diminta

| # | Endpoint | Catatan |
|---|---|---|
| 1 | `GET /koperasi/:idKoperasi/pengelola?q&status&id_individu&page&limit` | Tambahkan field **`id_individu`** dan **`id_anggota`** (`null` bila bukan anggota aktif) pada tiap item, serta `meta` `{page,limit,total}`. Filter `id_individu` dipakai detail anggota. |
| 2 | `POST /koperasi/:idKoperasi/pengelola` | Body sama dengan `CreatePengelolaRequest`. Sukses `201` + item bentuk #1. Error: `404 INDIVIDU_NOT_FOUND`, `409 PENGELOLA_EXISTS`, `409 NIP_DUPLICATE`, `400 VALIDATION_ERROR`, `403 FORBIDDEN`. |
| 3 | `POST /koperasi/:idKoperasi/anggota` **(baru)** | Body `{ id_individu, id_jenis_anggota, id_unit_kerja|null, tanggal_masuk }`. `No_Anggota` dibuat backend, `Status_Keanggotaan = Aktif`. Sukses `201` + detail anggota (bentuk `GET /anggota/:id`). Error: `404 INDIVIDU_NOT_FOUND`, `409 ANGGOTA_EXISTS`, `400 VALIDATION_ERROR`, `403 FORBIDDEN`. |

## Pertanyaan terbuka untuk backend

1. Bentuk URL: `/koperasi/:idKoperasi/...` (dipakai lib frontend lain) atau
   tanpa `/koperasi/:id` seperti di `openapi.yaml`?
2. Alur "Dari 0" (orang yang belum punya data individu): perlu endpoint
   pengurus untuk membuat `INDIVIDU` + akun login + kirim undangan
   (`SendInviteEmail` sudah ada, halaman `/invite` di frontend belum).
   **Belum dikerjakan di frontend.**
3. Dokumen wajib (berkas) untuk anggota/pengelola (Flow 6 & 7) dan hak akses
   pengelola (`/hak-akses/pengelola`): belum dikerjakan; perlu konfigurasi
   dokumen wajib pengelola.
4. Permission yang dibutuhkan (mis. `anggota.create`, `pengelola.create`).
