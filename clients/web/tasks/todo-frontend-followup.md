# Task List: Frontend Follow-up Lintas Modul

Rencana: [`plan-frontend-followup.md`](plan-frontend-followup.md)

Jangan centang task sebelum acceptance criteria dan verifikasi task tersebut lulus. Jalankan perintah dari `clients/web` kecuali dinyatakan lain.

## Konvensi Verifikasi

```powershell
pnpm test
pnpm lint
pnpm exec tsc --noEmit
pnpm build
node --check mock/mock-api.mjs
```

Aturan scope:

- jangan mengubah backend Go atau schema/migrasi database;
- jangan menghapus atau menimpa backlog yang sudah ada;
- pertahankan pekerjaan lokal yang tidak berkaitan;
- satu task/subtask menjadi satu irisan reviewable bila memungkinkan.

---

## Fase 1 — Koreksi Perilaku Finansial

### F1. Sinkronkan override Simpanan dengan rumus final

**Deskripsi:** Perbarui kontrak, mock, copy UI, dan regression tests sehingga semua tagihan terdampak memakai `sisa = nominal_efektif_baru - terbayar`, termasuk tagihan yang sebelumnya lunas.

**Acceptance criteria:**

- [ ] `docs/api/06-simpanan-endpoints.md` menjelaskan bahwa tagihan terdampak yang sebelumnya `Lunas` ikut dihitung ulang.
- [ ] `docs/api/06-simpanan-perubahan-endpoint.md` memperbarui keputusan Q3 yang lama.
- [ ] Penjelasan mencakup transisi status ketika nominal baru lebih besar, sama dengan, atau lebih kecil daripada `terbayar`.
- [ ] Penghapusan override (`nominal_wajib: 0`) membandingkan `terbayar` dengan nominal efektif riwayat setelah override dihapus.
- [ ] Mock menjaga `terbayar` tetap sama dan menghitung `sisa` dari nominal efektif baru.
- [ ] Konflik pada satu tagihan menolak seluruh perubahan secara atomik dengan `NOMINAL_DI_BAWAH_TERBAYAR`.
- [ ] Copy `OverrideNominalPanel` dan detail tagihan tidak lagi mengatakan tagihan lunas selalu dikecualikan.
- [ ] Kontrak pembayaran sebagian Wajib dan pelunasan penuh Pokok tidak berubah.

**Kasus test minimum:**

- [ ] `Lunas` → nominal naik → menjadi memiliki sisa/status yang sesuai.
- [ ] Nominal baru sama dengan `terbayar` → tetap `Lunas` dengan `sisa = 0`.
- [ ] Nominal baru di bawah `terbayar` → `409 NOMINAL_DI_BAWAH_TERBAYAR` dan state tidak berubah.
- [ ] Hapus override → kembali ke nominal riwayat yang valid.
- [ ] Hapus override → ditolak bila nominal riwayat di bawah `terbayar`.
- [ ] Perubahan satu koperasi tidak menyentuh koperasi lain.

**File terkait:**

- `docs/api/06-simpanan-endpoints.md`
- `docs/api/06-simpanan-perubahan-endpoint.md`
- `mock/mock-api.mjs`
- `app/dashboard/pengurus/simpanan/_components/OverrideNominalPanel.tsx`
- `app/dashboard/pengurus/simpanan/_components/DetailTagihanDialog.tsx`
- test Simpanan terfokus di `lib/**/*.test.mjs` atau script kontrak baru

**Dependensi:** Tidak ada.

**Verifikasi:**

- [ ] Regression tests Simpanan terfokus lulus.
- [ ] `pnpm test`, lint, typecheck, build, dan mock syntax lulus.

---

### F2. Buat Dana Koperasi konsisten terhadap `as_of`

**Deskripsi:** Hilangkan nilai ringkasan Dana yang hardcoded dan turunkan response mock dari transaksi/simpanan yang terjadi sampai tanggal `as_of`.

**Acceptance criteria:**

- [ ] Query `as_of=YYYY-MM-DD` divalidasi.
- [ ] Transaksi setelah `as_of` tidak masuk ringkasan.
- [ ] Headline, rincian simpanan, saldo unit, dan eliminasi internal direkonsiliasi untuk snapshot yang sama.
- [ ] Frontend tetap menampilkan `total_dana_koperasi` sebagai nilai otoritatif dan tidak menghitung ulang headline.
- [ ] Empty/zero snapshot ditampilkan tanpa `NaN` atau nilai stale.

**File terkait:**

- `mock/mock-api.mjs`
- `lib/unit-usaha.ts`
- `lib/unit-usaha-helpers.ts`
- `app/dashboard/pengurus/dana/**`
- `lib/unit-usaha.test.mjs`
- `tasks/test-unit-usaha.ps1`

**Dependensi:** Tidak ada.

**Verifikasi:**

- [ ] Snapshot sebelum dan sesudah minimal satu transaksi menghasilkan nilai berbeda yang benar.
- [ ] `tasks/test-unit-usaha.ps1` lulus saat mock aktif.
- [ ] Quality gates utama lulus.

---

## Fase 2 — Quick UX Fixes Independen

### F3.1 Pertahankan semua opsi filter jenis Unit Usaha

**Acceptance criteria:**

- [ ] Opsi filter berasal dari katalog jenis, bukan hanya jenis pada halaman hasil saat ini.
- [ ] Memilih filter yang tidak memiliki hasil menampilkan filtered-empty state tanpa menghilangkan opsi terpilih.
- [ ] Search, status, jenis, dan pagination tetap dikirim ke mock API.

**File terkait:** `app/dashboard/pengurus/unit-usaha/**`, `lib/unit-usaha.ts`, `mock/mock-api.mjs`.

**Dependensi:** Dapat diselesaikan sementara dengan sumber opsi stabil; migrasikan ke katalog F4 tanpa mengubah UX.

---

### F3.2 Hilangkan pemilih unit dari Buku Kas yang sudah scoped

**Acceptance criteria:**

- [ ] Detail Buku Kas untuk satu unit tidak menampilkan dropdown unit yang redundan.
- [ ] Scope unit tetap berasal dari route/context, bukan input yang dapat diubah pengguna.
- [ ] Buku Kas lintas unit milik Pengurus, bila ada, tetap memiliki filter unit.

**File terkait:** `app/dashboard/pengurus/buku-kas/**`, shared Buku Kas/retail components terkait.

**Dependensi:** Tidak ada.

---

### F3.3 Perbaiki encoding nama pelaku

**Acceptance criteria:**

- [ ] Nama pelaku beraksen/tanda baca dan teks Indonesia tampil sebagai UTF-8 yang benar.
- [ ] Tidak ada mojibake baru pada seed, response mock, tabel, detail, atau ekspor terkait.
- [ ] Perbaikan tidak mengubah ID atau relasi transaksi.

**File terkait:** `mock/mock-api.mjs` dan komponen detail/ledger yang menampilkan pelaku.

**Dependensi:** Tidak ada.

---

### F3.4 Tambahkan kontrol arah sorting kontribusi SHU

**Acceptance criteria:**

- [ ] Pengguna dapat memilih/membalik urutan ascending dan descending.
- [ ] Kolom dan arah aktif terlihat serta memiliki label aksesibel.
- [ ] Query mock/API menerima arah sorting yang sama dengan UI.
- [ ] Pagination direset bila kolom/arah sorting berubah.

**File terkait:**

- `app/dashboard/pengurus/shu/_components/KontribusiAnggotaTable.tsx`
- `app/dashboard/pengurus/shu/_hooks/useShuData.ts`
- `lib/shu-helpers.ts`
- `types/shu.ts`
- `mock/mock-api.mjs`

**Dependensi:** Tidak ada. Perluasan sumber kontribusi lintas jenis tetap deferred.

---

### F3.5 Rapikan detail Unit Usaha

**Acceptance criteria:**

- [ ] Informasi pengelola/tim dipisahkan dari kartu ringkasan finansial.
- [ ] Aksi pengelola tidak tersamar sebagai aksi mengubah profil unit.
- [ ] Metrik periode yang menduplikasi informasi tanpa nilai tambah dihapus.
- [ ] Nilai ringkasan tetap berasal dari API/mock, bukan dihitung ulang komponen.

**File terkait:** `app/dashboard/pengurus/unit-usaha/[id]/**`.

**Dependensi:** Struktur akhir tim diselesaikan pada F6; subtask ini boleh digabung dengan F6 untuk menghindari rework.

**Checkpoint Fase 2:**

- [ ] Setiap quick fix diuji secara terfokus.
- [ ] Tidak ada perubahan kontrak SHU lintas jenis.
- [ ] Quality gates utama lulus.

---

## Fase 3 — Generalisasi Kontrak Unit Usaha

### F4. Tambahkan katalog jenis utama dan modul aktif

**Deskripsi:** Generalisasi kontrak Unit Usaha tanpa mengimplementasikan seluruh proses bisnis kelima jenis.

**Acceptance criteria:**

- [ ] `types/unit-usaha.ts` mendefinisikan lima kode `jenis_utama` yang disepakati.
- [ ] Kode `modul_aktif` dipisahkan dari jenis dan mencakup capability bersama serta preset lima jenis.
- [ ] Tipe unit memakai `jenis_utama`, `modul_aktif`, dan `pengelola[]`.
- [ ] Mock menyediakan katalog jenis beserta `modul_default`, deskripsi, dan status.
- [ ] Create/update unit menerima jenis utama dan modul aktif yang valid.
- [ ] Filter jenis memakai kode stabil, tetapi menampilkan label manusiawi.
- [ ] Data Toko lama dinormalisasi ke `TOKO_BARANG` tanpa mematahkan retail.
- [ ] Dokumentasi `docs/api/07-unit-usaha-endpoints.md` menjelaskan pemetaan `id_unit_usaha` ke `unit_kerja.id_unit_kerja` serta pemisahan jenis/modul.
- [ ] Dokumentasi menjelaskan bahwa `layanan`/`akses_layanan` bukan modul unit.

**File terkait:**

- `types/unit-usaha.ts`
- `lib/unit-usaha.ts`
- `lib/unit-usaha-helpers.ts`
- `mock/mock-api.mjs`
- `docs/api/07-unit-usaha-endpoints.md`
- `lib/unit-usaha.test.mjs`
- consumer retail yang masih bergantung pada `jenis === "Toko"`

**Dependensi:** Baseline Unit Usaha/retail saat ini.

**Verifikasi:**

- [ ] Tests preset dan validasi katalog lulus.
- [ ] Tidak ada menu retail yang bergantung pada perbandingan string jenis lama.
- [ ] `tasks/test-unit-usaha.ps1` dan `tasks/test-retail.ps1` lulus saat mock aktif.
- [ ] Quality gates utama lulus.

---

### F5. Implementasikan multi-pengelola dan role template pada mock

**Deskripsi:** Ubah assignment tunggal menjadi tim per unit tanpa mengubah aturan satu pengelola maksimal satu unit.

**Acceptance criteria:**

- [ ] Menambahkan pengelola ke unit tidak melepas pengelola lain pada unit tersebut.
- [ ] Memindahkan pengelola hanya mengubah assignment pengelola yang dipilih dan memerlukan intent yang eksplisit.
- [ ] Detail/list unit mengembalikan array pengelola secara konsisten.
- [ ] Minimal satu fixture memiliki dua pengelola pada unit yang sama.
- [ ] Katalog role template tersedia per scope unit.
- [ ] Assignment menyimpan role unit dan menghasilkan `permissions_efektif`.
- [ ] Permission yang tidak relevan dengan `modul_aktif` tidak dapat diberikan oleh mock.
- [ ] Tenant isolation dan unit scope dibuktikan oleh tests.
- [ ] UI/mock tidak mengklaim menggantikan authorization backend.

**Role minimum:** Kepala Unit, Administrasi Unit, Kasir, Petugas Operasional, dan Auditor/Pengawas Read-only; role khusus modul boleh ditambahkan hanya bila permission-nya telah didefinisikan jelas.

**File terkait:**

- `types/unit-usaha.ts`
- `lib/unit-usaha.ts`
- `mock/mock-api.mjs`
- `lib/unit-usaha.test.mjs`
- `tasks/test-unit-usaha.ps1`
- `docs/api/07-unit-usaha-endpoints.md`

**Dependensi:** F4.

**Verifikasi:**

- [ ] Test membuktikan dua pengelola dapat berada pada satu unit.
- [ ] Test membuktikan perpindahan satu pengelola tidak memengaruhi anggota tim lain.
- [ ] Test role/permission efektif dan isolasi unit lulus.
- [ ] Quality gates utama lulus.

---

## Fase 4 — UI Unit Usaha Generik

### F6. Migrasikan directory, form, detail, dan tim pengelola

**Acceptance criteria:**

- [ ] Form create/edit memilih `jenis_utama` dari katalog mock.
- [ ] Preset modul diisi dari `modul_default` dan nilai yang disimpan berada di `modul_aktif`.
- [ ] Directory/filter menampilkan label jenis dari katalog yang stabil.
- [ ] Detail unit hanya merender route/aksi untuk modul aktif yang benar-benar implemented.
- [ ] Tidak ada tautan mati untuk modul yang baru berupa kontrak.
- [ ] Tim Pengelola menampilkan banyak pengelola, role, status, dan ringkasan permission efektif.
- [ ] Pengurus dapat menambah pengelola dan mengubah role template.
- [ ] Perpindahan dari unit lain memerlukan konfirmasi yang menyebut unit asal dan tujuan.
- [ ] Pengelola nonaktif/cuti memiliki state yang jelas.
- [ ] Empty, loading, error, forbidden, dan not-found state tersedia.
- [ ] Dialog dapat digunakan dengan keyboard dan mengembalikan fokus ke trigger.

**File terkait:**

- `app/dashboard/pengurus/unit-usaha/page.tsx`
- `app/dashboard/pengurus/unit-usaha/[id]/**`
- `app/dashboard/pengurus/unit-usaha/_components/**`
- `app/dashboard/pengurus/unit-usaha/_hooks/**`
- konfigurasi navigasi/retail yang ditentukan oleh modul

**Dependensi:** F4–F5.

**Verifikasi:**

- [ ] Skenario unit tanpa pengelola, satu pengelola, dan banyak pengelola lulus.
- [ ] Skenario Toko tetap membuka fitur retail yang sama.
- [ ] Lima jenis dapat dibuat di mock tanpa memunculkan route yang belum tersedia.
- [ ] Responsive/browser QA dan quality gates utama lulus.

---

## Fase 5 — Pembayaran Sebagian yang Hemat Ruang

### F7. Tambahkan progressive disclosure untuk alokasi Wajib

**Acceptance criteria:**

- [ ] Form utama menampilkan input nominal, ringkasan alokasi, dan aksi `Ubah alokasi`.
- [ ] Alokasi otomatis memprioritaskan tagihan tertua dan tidak melebihi sisa.
- [ ] Dialog menampilkan periode, sisa, dan nominal alokasi manual.
- [ ] Total alokasi harus sama dengan nominal transaksi sebelum submit.
- [ ] Alokasi kosong, negatif, duplikat, atau melebihi sisa ditolak sebelum request.
- [ ] Perubahan nominal setelah edit alokasi menghasilkan rekonsiliasi yang jelas, bukan state tersembunyi.
- [ ] Simpanan Pokok tidak memperoleh mode pembayaran sebagian.
- [ ] Mobile tidak bergantung pada canvas/tabel `min-width: 820px` untuk menyelesaikan alur.
- [ ] Aksesibilitas dialog dan pengembalian fokus lulus.

**File terkait:**

- `app/dashboard/pengurus/simpanan/_components/PemilihPeriode.tsx`
- form pencatatan transaksi Simpanan terkait
- helper alokasi di `lib/simpanan.ts` atau helper murni setara
- tests helper Simpanan

**Dependensi:** F1.

**Verifikasi:**

- [ ] Test alokasi otomatis: nominal kurang dari, sama dengan, dan lebih dari satu tagihan.
- [ ] Test edit manual dan rekonsiliasi total lulus.
- [ ] Browser QA desktop/mobile/keyboard lulus.
- [ ] Quality gates utama lulus.

---

## Fase 6 — Regression dan Handoff

### F8. Jalankan regresi lintas modul dan sinkronkan dokumentasi

**Acceptance criteria:**

- [ ] Semua docs contoh request/response cocok dengan tipe dan mock final.
- [ ] Tidak ada referensi kontrak aktif yang masih mengasumsikan satu pengelola per unit.
- [ ] Tidak ada copy Simpanan aktif yang menyatakan tagihan lunas selalu tidak berubah.
- [ ] Tidak ada consumer baru yang memakai nama jenis sebagai feature flag.
- [ ] Dana, Buku Kas, Unit Usaha, retail, Simpanan, dan SHU dapat diakses tanpa console error.
- [ ] Loading, empty, filtered-empty, error, forbidden, not-found, dan tenant switch diverifikasi pada area yang berubah.
- [ ] File Go dan database tidak berubah sebagai bagian pekerjaan ini.

**Verifikasi akhir:**

- [ ] `pnpm test` lulus.
- [ ] `pnpm lint` lulus.
- [ ] `pnpm exec tsc --noEmit` lulus.
- [ ] `pnpm build` lulus.
- [ ] `node --check mock/mock-api.mjs` lulus.
- [ ] `tasks/test-unit-usaha.ps1` lulus saat mock aktif.
- [ ] `tasks/test-retail.ps1` lulus saat mock aktif.
- [ ] Browser QA pada 320px, 768px, 1024px, dan 1440px lulus.
- [ ] Diff direview untuk memastikan tidak ada pekerjaan lokal lain yang tertimpa.

---

## Deferred / Bukan Syarat Penyelesaian

- [ ] CRUD katalog `layanan` dan workflow `akses_layanan` anggota.
- [ ] Permission override individual di luar role template.
- [ ] Modul operasional penuh Simpan Pinjam.
- [ ] Modul operasional penuh Pemasaran.
- [ ] Modul operasional penuh Produksi/Pengolahan.
- [ ] Modul operasional penuh Jasa.
- [ ] Formula dan agregasi kontribusi SHU lintas jenis.
- [ ] Enforcement scope unit pada backend.

Item deferred hanya boleh dipindahkan ke scope aktif setelah kontrak operasional dan acceptance criteria-nya ditentukan terpisah.
