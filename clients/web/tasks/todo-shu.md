# Task List: Informasi Dasar SHU Frontend

Rencana lengkap: [`plan-shu.md`](plan-shu.md)
Capability map: [`../SPEC-MAP-shu.md`](../SPEC-MAP-shu.md)

Konvensi verifikasi dari `clients/web`:

- Test: `pnpm test`
- Typecheck: `pnpm exec tsc --noEmit`
- Lint: `pnpm lint`
- Build: `pnpm build`
- Mock syntax: `node --check mock/mock-api.mjs`

Jangan centang task sebelum acceptance criteria dan verification task tersebut terpenuhi.

---

## Phase 1 â€” Contract and Data Foundation

### T1. Finalisasi kontrak endpoint informasi SHU

**Description:** Membuat kontrak API yang dapat langsung digunakan tim backend dan menjadi sumber kebenaran tipe/mock frontend.

**Acceptance criteria:**

- [x] `docs/api/10-shu-information-endpoints.md` mendokumentasikan empat capability endpoint dari spec.
- [x] Setiap endpoint memiliki method, path, permission, query, response sukses, error, pagination bila relevan, dan contoh data.
- [x] Definisi periode inklusif, pendapatan, HPP, beban, penghasilan bersih, transaksi anggota, simpanan sukarela, reversal, `dihitung_pada`, dan `versi_perhitungan` tertulis eksplisit.

**Verification:**

- [x] Bentuk envelope konsisten dengan `docs/api/06-simpanan-endpoints.md` dan `09-retail-endpoints.md`.
- [x] Tidak ada endpoint yang mengharuskan frontend menghitung agregat resmi.
- [x] Dokumen direview untuk handoff backend.

**Dependencies:** None
**Files likely touched:** `docs/api/10-shu-information-endpoints.md`
**Estimated scope:** S (1 file)

---

### T2. Implementasi tipe, helper periode, dan API client SHU

**Description:** Menyediakan kontrak TypeScript dan fungsi client yang aman untuk seluruh endpoint SHU.

**Acceptance criteria:**

- [x] `types/shu.ts` mencakup periode, ringkasan, unit, kontribusi/detail anggota, filter, pagination, dan response union tanpa `any`.
- [x] `lib/shu.ts` menyediakan fungsi request untuk keempat capability, menerima token sebagai argumen, dan menormalisasi network/API error.
- [x] Helper menolak tanggal invalid/rentang terbalik serta menyusun query tanpa parameter kosong.

**Verification:**

- [x] Unit tests mencakup periode default, rentang invalid, query encoding, integer nol/negatif, dan tanggal `null`.
- [x] `pnpm test`, typecheck, dan lint lulus untuk file terkait.

**Dependencies:** T1
**Files likely touched:**

- `types/shu.ts`
- `lib/shu.ts`
- `lib/shu-helpers.ts`
- `lib/shu.test.mjs`

**Estimated scope:** M (4 files)

---

### T3. Implementasi mock API dan contract tests SHU

**Description:** Menyediakan data demonstrasi yang konsisten untuk seluruh capability laporan tanpa menunggu backend.

**Acceptance criteria:**

- [x] Mock menyediakan ringkasan, daftar unit, daftar anggota, dan detail anggota dengan filter periode inklusif.
- [x] Seed mencakup minimal dua Toko, penjualan umum, penjualan anggota, reversal, anggota tanpa transaksi, dan setoran sukarela.
- [x] Search, sort, pagination, permission error, serta isolasi `idKoperasi` berfungsi.

**Verification:**

- [x] Contract tests membuktikan ringkasan sama dengan agregat unit pada seed yang sama.
- [x] Penjualan umum/reversal tidak masuk kontribusi anggota dan simpanan sukarela tetap terpisah.
- [x] `node --check mock/mock-api.mjs`, focused contract tests, `pnpm test`, typecheck, dan lint lulus.

**Dependencies:** T2
**Files likely touched:**

- `mock/mock-api.mjs`
- `tasks/test-shu.ps1`
- `lib/shu.test.mjs`

**Estimated scope:** M (3 files; satu file besar)

---

## Checkpoint A â€” Foundation and Backend Handoff

- [x] T1â€“T3 acceptance criteria terpenuhi.
- [x] Seluruh quality gate lulus.
- [x] Empat endpoint dapat didemonstrasikan melalui mock.
- [x] Kontrak dikirim/review bersama tim backend.
- [x] Tidak ada perhitungan penghasilan bersih resmi di frontend.

---

## Phase 2 â€” Retail Member Activity

### T4. Audit dan tutup gap pencatatan transaksi anggota Toko

**Description:** Membandingkan baseline penjualan anggota terhadap spec, lalu hanya mengubah bagian yang belum terpenuhi.

**Acceptance criteria:**

- [x] Gap analysis singkat mencatat capability yang sudah tersedia dan perubahan yang benar-benar diperlukan.
- [x] Penjualan umum/anggota menghasilkan kombinasi `jenis_pelanggan` dan `id_anggota` yang tidak ambigu.
- [x] Konfirmasi, sukses, daftar, serta detail menunjukkan jenis/identitas pelanggan dan status reversal secara benar.

**Verification:**

- [x] Tes mencakup anggota aktif, kosong, tidak aktif, tidak ditemukan/lintas koperasi, penjualan umum, dan reversal.
- [x] Kontrak `docs/api/09-retail-endpoints.md` menjelaskan validasi anggota, snapshot pelanggan, filter, dan efek reversal.
- [x] `pnpm test`, typecheck, lint, build, serta pemeriksaan mock lulus.

**Dependencies:** T3
**Files likely touched:**

- `tasks/gap-shu-retail.md`
- `lib/retail-helpers.ts`
- `lib/retail.test.mjs`
- `mock/mock-api.mjs`
- `docs/api/09-retail-endpoints.md`

Komponen/form hanya ditambahkan ke task ini bila gap analysis membuktikan perubahan diperlukan; bila melebihi lima file, pecah menjadi task lanjutan sebelum implementasi.

**Estimated scope:** M (maksimum 5 file per increment)

---

## Checkpoint B â€” Retail Source Data

- [x] Penjualan umum dan anggota dapat didemonstrasikan.
- [x] Reversal tetap auditabel dan tidak masuk agregasi SHU.
- [x] Tidak ada regresi pada pembelian, stok, atau Buku Kas.
- [x] Seluruh quality gate lulus.

---

## Phase 3 â€” Reporting UI

### T5. Route, navigasi, periode, dan ringkasan SHU

**Description:** Menghasilkan vertical slice pertama halaman SHU dari navigasi sampai data ringkasan yang dapat diganti periodenya.

**Acceptance criteria:**

- [x] `/dashboard/pengurus/shu` dapat dibuka dari navigasi Pengurus dan memakai shell/guard yang konsisten.
- [x] Periode awal adalah tahun kalender berjalan; periode diterapkan hanya setelah submit dan dipertahankan di URL.
- [x] Ringkasan menampilkan pendapatan, HPP, beban, penghasilan bersih, `dihitung_pada`, dan `versi_perhitungan`.

**Verification:**

- [x] Loading, empty, error, retry, periode invalid, dan nilai negatif dapat didemonstrasikan dengan mock.
- [x] Heading/label semantic dan keyboard flow periode diverifikasi.
- [x] `pnpm test`, typecheck, lint, dan build lulus.

**Dependencies:** T3
**Files likely touched:**

- `app/dashboard/pengurus/_config/nav.ts`
- `app/dashboard/pengurus/shu/page.tsx`
- `app/dashboard/pengurus/shu/_components/PeriodeShuForm.tsx`
- `app/dashboard/pengurus/shu/_components/RingkasanShu.tsx`
- `app/dashboard/pengurus/shu/_hooks/useRingkasanShu.ts`

**Estimated scope:** M (5 files)

---

### T6. Tambahkan rincian penghasilan per Toko

**Description:** Menambahkan perbandingan unit pada periode aktif tanpa mengubah source of truth ringkasan.

**Acceptance criteria:**

- [x] Tabel unit menampilkan pendapatan, HPP, beban, dan penghasilan bersih setiap Toko.
- [x] Nilai nol/negatif dan unit tanpa transaksi ditampilkan eksplisit.
- [x] Perubahan periode memuat ringkasan dan unit untuk rentang yang sama.

**Verification:**

- [x] Jumlah data unit pada mock konsisten dengan ringkasan.
- [x] Loading/error/retry section unit tidak menghilangkan ringkasan yang berhasil.
- [x] Tabel dapat dibaca dengan keyboard dan pada viewport 320 serta 1024 px.
- [x] Test, typecheck, lint, dan build lulus.

**Dependencies:** T5
**Files likely touched:**

- `app/dashboard/pengurus/shu/page.tsx`
- `app/dashboard/pengurus/shu/_components/PenghasilanUnitTable.tsx`
- `app/dashboard/pengurus/shu/_hooks/usePenghasilanUnit.ts`
- `lib/shu.test.mjs`

**Estimated scope:** M (4 files)

---

### T7. Tambahkan daftar kontribusi anggota

**Description:** Menyediakan daftar server-filtered yang memisahkan aktivitas Toko dan simpanan sukarela.

**Acceptance criteria:**

- [x] Tabel menampilkan jumlah/nominal/transaksi terakhir serta jumlah/total/setoran sukarela terakhir dalam kelompok terpisah.
- [x] Pencarian debounce, sorting yang didukung, dan pagination diteruskan ke API/mock; perubahan filter reset ke halaman pertama.
- [x] Anggota tanpa transaksi atau simpanan tetap memiliki nilai nol/`â€”` yang jelas.

**Verification:**

- [x] Request dan `meta` berubah benar untuk search, sort, dan halaman.
- [x] Empty data berbeda dari filter tanpa hasil dan error request.
- [x] Tabel dapat digunakan dengan keyboard dan tetap informatif pada viewport 320â€“1440 px.
- [x] Test, typecheck, lint, dan build lulus.

**Dependencies:** T6
**Files likely touched:**

- `app/dashboard/pengurus/shu/page.tsx`
- `app/dashboard/pengurus/shu/_components/KontribusiAnggotaTable.tsx`
- `app/dashboard/pengurus/shu/_hooks/useKontribusiAnggota.ts`
- `lib/shu.test.mjs`

**Estimated scope:** M (4 files)

---

### T8. Tambahkan detail anggota dan state resilien

**Description:** Melengkapi penelusuran satu anggota dan memastikan partial failure tidak merusak seluruh halaman.

**Acceptance criteria:**

- [x] Detail anggota menampilkan rincian aktivitas Toko dan simpanan sukarela pada periode aktif tanpa menggabungkannya menjadi skor.
- [x] Dialog dapat dibuka/ditutup dengan keyboard, mengelola Escape/fokus awal, dan mengembalikan fokus ke pemicu.
- [x] Ringkasan, unit, anggota, dan detail memiliki error/retry independen serta tidak menampilkan data periode lama sebagai data baru.

**Verification:**

- [x] Detail konsisten dengan baris anggota dan mock endpoint detail.
- [x] Partial error tiap endpoint dapat direproduksi tanpa blank page.
- [x] Tab order, focus return, label, dan status announcement diverifikasi.
- [x] Test, typecheck, lint, dan build lulus.

**Dependencies:** T7
**Files likely touched:**

- `app/dashboard/pengurus/shu/page.tsx`
- `app/dashboard/pengurus/shu/_components/KontribusiAnggotaTable.tsx`
- `app/dashboard/pengurus/shu/_components/DetailKontribusiAnggotaDialog.tsx`
- `app/dashboard/pengurus/shu/_hooks/useKontribusiAnggota.ts`
- `lib/shu.test.mjs`

**Estimated scope:** M (5 files)

---

## Checkpoint C â€” End-to-End Mock Flow

- [x] Pengurus membuka halaman dari navigasi.
- [x] Periode yang sama digunakan ringkasan, unit, dan anggota.
- [x] Detail anggota sesuai dengan baris yang dipilih.
- [x] Transaksi Toko dan simpanan sukarela tetap terpisah.
- [x] Tidak ada nominal hak SHU atau label data final.
- [x] Seluruh quality gate lulus.

---

## Phase 4 â€” Verification and Handoff

### T9. Browser QA, accessibility pass, dan handoff akhir

**Description:** Memverifikasi hasil aktual di browser dan menyerahkan kontrak/instruksi integrasi kepada tim backend.

**Acceptance criteria:**

- [x] Alur periode, ringkasan, unit, anggota, detail, retry, dan empty state diuji di browser nyata terhadap mock.
- [x] UI berfungsi pada 320, 768, 1024, dan 1440 px tanpa kehilangan data penting.
- [x] Dokumen kontrak dan catatan integrasi backend mencerminkan implementasi final.

**Verification:**

- [x] Tidak ada error console, request loop, accessibility warning material, atau data lintas koperasi.
- [x] `pnpm test`, typecheck, lint, build, dan `node --check mock/mock-api.mjs` lulus.
- [x] Review manual memastikan UI tidak menyiratkan kalkulasi/pembagian SHU final.

**Dependencies:** T4, T8
**Files likely touched:**

- `docs/api/10-shu-information-endpoints.md`
- `tasks/gap-shu-retail.md`
- `tasks/plan-shu.md` (hanya catatan hasil/risiko bila diperlukan)
- `tasks/todo-shu.md` (status verifikasi)

**Estimated scope:** Sâ€“M (maksimum 4 file dokumentasi; perbaikan kode yang ditemukan dibuat sebagai task terpisah)

---

## Checkpoint D â€” Complete

- [x] Semua task dan checkpoint selesai.
- [x] Semua success criteria pada tiga spec implementasi terpenuhi.
- [x] Dokumentasi future-role tetap docs-only.
- [x] Tim backend menerima kontrak endpoint dan aturan agregasi.
- [x] Tidak ada dependency baru, backend Go, kalkulator SHU, atau dashboard peran baru.
- [x] Tidak ada commit yang dibuat oleh agen.
