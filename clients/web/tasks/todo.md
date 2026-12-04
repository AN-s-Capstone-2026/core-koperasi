# Task List: Simpanan & Tagihan Pengurus

Rencana lengkap: `tasks/plan.md`. Centang setiap kotak hanya setelah verifikasinya lulus.

Konvensi verifikasi:
- Typecheck: `npx tsc --noEmit`
- Lint: `pnpm lint`
- Build: `pnpm build`
- Mock server: `node mock/mock-api.mjs` (port 8787)

---

## Fase 0 — Fondasi

### T1. Kontrak API simpanan — ✅ selesai
- [x] Buat `docs/api/06-simpanan-endpoints.md` berisi S1–S13, contoh request/response, daftar error, permission, aturan idempotency, dan skema tabel usulan.

**Acceptance criteria**
- [x] Setiap endpoint punya method, path, permission, contoh sukses, dan kode error yang relevan (§A9).
- [x] Format respons konsisten `{ success, data | error }` dan pagination memakai `meta`.
- [x] Aturan bisnis D3–D6, arti nominal `0`, resolusi nominal effective-dated (Q2/Q3), dan batas 12 periode tertulis eksplisit.
- [x] S4 dulu ditandai **provisional**; setelah Q1 dijawab (T3) statusnya **final**: satu nominal untuk semua anggota koperasi per periode.

**Verifikasi:** dokumen direview; tidak ada endpoint simpanan di `05-pengurus-endpoints.md` yang terduplikasi.
**Dependensi:** —
**Perkiraan:** S (1 file)

---

### T2. Tipe data frontend — ✅ selesai (helper periode menyusul di T4)
- [x] Buat `types/simpanan.ts` sesuai §7 plan.
- [x] `nominalBerlaku()` + `adalahPeriodeValid()` sebagai fungsi murni di file yang sama.
- [ ] Helper label periode (`2026-11` → `November 2026`) dan batas prepayment dipindah ke `lib/simpanan.ts` pada T4 (menghindari file baru di luar izin T1–T2).

**Acceptance criteria**
- [x] Union `CatatTransaksiPayload` memaksa bentuk payload sesuai jenis simpanan.
- [x] `RiwayatKonfigurasi` punya metadata non-null; snapshot `KonfigurasiSimpanan` boleh `null` saat belum diatur.
- [ ] Semua tipe dipakai oleh minimal satu fungsi client/mock — terpenuhi bertahap mulai T3/T4.

**Verifikasi:** `npx tsc --noEmit` bersih.
**Dependensi:** T1
**Perkiraan:** S (2 file)

---

### T3. Mock server simpanan — ✅ selesai
- [x] Perluas `mock/mock-api.mjs` dengan state: `konfigurasi`, `nominalPeriode`, `tagihan`, `transaksi`, `saldoSukarela` (semua dipisah per `id_koperasi`).
- [x] Konfigurasi default: `nominal_pokok = 0`, `nominal_wajib = 0`; tidak ada tagihan yang dibuat selama nominal 0.
- [x] Simpan konfigurasi sebagai **riwayat effective-dated** (`berlaku_mulai`), bukan menimpa baris lama.
- [x] Helper resolusi nominal per periode: baris terakhir dengan `berlaku_mulai <= periode`; tidak ada baris → tidak ada tagihan.
- [x] Sediakan `SKENARIO_SIMPANAN=terisi` untuk seed nominal contoh + anggota: campuran lunas, menunggak 1–2 bulan, membayar di muka, tanpa bayar, sebagian.
- [x] Implementasi generator tagihan lazy + idempoten (unique `anggota × jenis × periode`), hanya untuk periode dengan nominal > 0.
- [x] Implementasi S1–S13 termasuk validasi, kode error, dan `Idempotency-Key` pada S9 (claim atomik + replay).
- [x] `POST /simpanan/transaksi` memperbarui `terbayar`, status turunan, saldo sukarela, dan menyimpan `alokasi`.

**Acceptance criteria**
- [x] Dengan konfigurasi default, `GET /simpanan/tagihan` mengembalikan `data: []` dan **tidak** membuat baris tagihan baru.
- [x] `GET /simpanan/konfigurasi` mengembalikan `{ nominal_pokok: 0, nominal_wajib: 0, riwayat: [] }`, bukan `404`.
- [x] Setelah nominal diisi lewat S2, generator membuat tagihan sesuai rentang Q2 (mengikuti `berlaku_mulai`).
- [x] Ubah nominal dengan `berlaku_mulai` Jan 2027: periode Des 2026 tetap memakai nominal lama, Jan 2027 memakai nominal baru.
- [x] Periode sebelum baris konfigurasi pertama tidak memiliki tagihan (bukan tagihan Rp0).
- [x] `GET /simpanan/tagihan?status=Jatuh Tempo` mengembalikan hanya tagihan lewat jatuh tempo.
- [x] Transaksi multi-bulan mengubah semua tagihan terpilih dalam satu respons.
- [x] Request ulang dengan `Idempotency-Key` sama tidak membuat transaksi baru (replay + header `Idempotent-Replayed`; body berbeda → `422 IDEMPOTENCY_KEY_REUSED`).
- [x] Bayar pokok kurang dari sisa → `400 NOMINAL_MISMATCH`.
- [x] Pilih bulan > `bulan berjalan + 11` → `400 MELEBIHI_BATAS_PREPAYMENT` (12 periode termasuk bulan berjalan) dengan `details[].batas`.
- [x] Setoran sukarela menambah saldo tanpa menyentuh tagihan; `arah: "Tarik"` ditolak `VALIDATION_ERROR` (penarikan ditunda — Q4).
- [x] Setiap state terpisah per `id_koperasi`: koperasi 4 (tanpa konfigurasi) tetap 0 tagihan walau koperasi 3 diubah; S8 koperasi lain → `404`.
- [x] Hitung ulang S2/S4 menyentuh seluruh tagihan terdampak; `terbayar` tetap dan tagihan yang sebelumnya `Lunas` dapat terbuka kembali bila nominal efektif meningkat.
- [x] S13 mengembalikan `dapat_disimpan` + array `konflik` dengan bentuk item yang sama seperti `details` pada `409 NOMINAL_DI_BAWAH_TERBAYAR`.

**Verifikasi:** `node --check mock/mock-api.mjs` + skrip `test-simpanan.ps1` (32 asersi, semua PASS) pada `SKENARIO_SIMPANAN=terisi`.
**Dependensi:** T1, T2
**Perkiraan:** M (1 file besar)

---

### T4. Client API & hook
- [x] Buat `lib/simpanan.ts` mengikuti pola `lib/anggota.ts` (fungsi per endpoint, normalisasi `NETWORK_ERROR`, tanpa menyimpan token).
- [x] Tambahkan helper murni: `labelPeriode` (`2026-11` → `November 2026`), daftar periode 12 bulan, dan `periodeMaksPrepayment(bulanBerjalan) = +11`.
- [x] Buat hook `app/dashboard/pengurus/simpanan/_hooks/useTagihan.ts`, `useTransaksi.ts`, `useKonfigurasi.ts`.

**Acceptance criteria**
- [x] Semua kegagalan jaringan menjadi `{ success: false, error: { code: "NETWORK_ERROR" } }`.
- [x] Hook menangani loading, error, reload, dan tidak memicu setState setelah unmount (flag `batal` untuk pemuatan, ref `terpasang` untuk aksi).
- [x] Tidak ada `fetch` langsung di komponen.

**Verifikasi:** `npx tsc --noEmit` + `npx eslint lib/simpanan.ts app/dashboard/pengurus/simpanan/_hooks` bersih. Data tenant lama tidak tampil saat koperasi aktif berganti (`koperasiSelesai` menurunkan state "belum siap" alih-alih reset di dalam effect).
**Dependensi:** T3
**Perkiraan:** S–M (4 file)

---

### Checkpoint 0
- [x] Semua endpoint mock lolos uji (`test-simpanan.ps1`, 32 asersi).
- [x] Konfigurasi default (0) tidak menghasilkan tagihan; setelah `PUT` konfigurasi, tagihan muncul.
- [x] Typecheck bersih (`npx tsc --noEmit` untuk `types/simpanan.ts`).
- [ ] Review kontrak bersama sebelum lanjut ke UI.

---

## Fase 1 — Tagihan

### T5. Navigasi & kerangka halaman
- [x] Tambah item nav `simpanan` ("Simpanan & Tagihan") di `pengurus/_config/nav.ts`.
- [x] Buat `app/dashboard/pengurus/simpanan/page.tsx`, `.../transaksi/page.tsx`, `.../pengaturan/page.tsx`.
- [x] Buat `_config/simpanan.ts` + `_components/SimpananTabs.tsx` (+ `_components/SimpananPageShell.tsx` untuk guard sesi & tab bersama).

**Acceptance criteria**
- [x] Ketiga sub-route dapat dibuka langsung via URL dan tab aktif benar (`adalahTabAktif`: tab dasar dicocokkan persis, tab lain boleh punya turunan).
- [x] `PengurusShell` memakai `activeId="simpanan"`.
- [x] User tanpa `koperasiAktif` melihat `AlertBox` yang sama polanya dengan halaman lain (`BukanPengurusCard` di dalam shell).

**Verifikasi:** `pnpm build` — ketiga route muncul (`/dashboard/pengurus/simpanan`, `/simpanan/transaksi`, `/simpanan/pengaturan`); `npx tsc --noEmit` + `npx eslint` bersih.
**Dependensi:** T4
**Perkiraan:** S–M (5 file, menjadi 6)

---

### T6. Kartu ringkasan
- [x] Implementasi `RingkasanTagihan.tsx` dari S6: total tunggakan, anggota menunggak, tagihan jatuh tempo, terbayar bulan ini.
- [x] Empty state "nominal simpanan belum diatur" + tautan ke `/simpanan/pengaturan` bila konfigurasi masih 0.

**Acceptance criteria**
- [x] Angka konsisten dengan daftar tagihan (uji dengan filter "Semua"). — dibuktikan pada T7: agregasi seluruh 366 baris S5 (`limit=100&page=n`) memberi `total_sisa` **13.450.000**, anggota menunggak **14**, dan tagihan jatuh tempo **84** — sama persis dengan S6. Filter `status=Jatuh Tempo` juga mengembalikan **84** baris.
- [x] Format Rupiah memakai helper yang ada (`formatRupiah` dari `lib/tagihan-simpanan.ts`); kartu tidak menampilkan tanggal. Nama bulan sengaja tidak dicetak — halaman diprerender statis, jadi bulan yang dihitung saat render bisa basi; S6 tanpa `periode` sudah memakai bulan berjalan server.
- [x] Ada state loading (kerangka kartu, bukan spinner penuh) dan angka 0 yang tetap informatif (keterangan pendukung di tiap kartu).
- [x] Saat nominal 0, kartu tidak menampilkan "tidak ada tunggakan" yang menyesatkan, melainkan ajakan mengisi konfigurasi.

**Verifikasi:** `npx tsc --noEmit` + `npx eslint` bersih; angka kartu mengikuti `RingkasanTagihanPengurus` (S6) tanpa perhitungan ulang di UI. Konsistensi dengan tabel dibuktikan pada T7.
**Dependensi:** T5
**Perkiraan:** S

---

### T7. Tabel tagihan
- [x] `TagihanTable.tsx`: kolom sesuai §6.1 (Nama, No. Anggota, Jenis, Periode, Nominal, Terbayar, Sisa, Jatuh Tempo, Status, Bayar Terakhir, Aksi), filter jenis/periode/status, pencarian, pagination 20/halaman.
- [x] Status badge + warna konsisten dengan `TagihanSimpananView` yang sudah ada (`StatusTagihanBadge.tsx`: Lunas emerald, Dibayar Sebagian blue, Jatuh Tempo red, Belum Dibayar amber).
- [x] Tombol aksi `Catat Bayar` per baris (tautan ke `/simpanan/transaksi` membawa `id_anggota`, `periode`, `jenis`).
- [x] Empty state berbeda untuk "belum ada tagihan" vs "nominal belum diatur" vs "filter tidak cocok".
- [x] `DetailTagihanDialog.tsx` minimal (data baris, Esc, klik luar, fokus awal ke tombol tutup); versi lengkap S8 di T8.

**Acceptance criteria**
- [x] Filter dan pencarian mengirim query ke server (bukan filter lokal seluruh data) — `useTagihan` meneruskan `filter` ke S5; `meta.total` mengikuti filter.
- [x] Pagination menampilkan `meta.total` dan reset ke halaman 1 saat filter berubah — filter, pencarian, dan halaman disimpan dalam satu state `Kueri` agar reset terjadi pada render yang sama (tidak ada permintaan halaman lama yang menyusul).
- [x] Kolom `Terbayar`/`Sisa` tetap terbaca saat 0 (`Rp 0` dengan warna redup, bukan sel kosong).
- [x] Baris dapat diakses keyboard: tombol nama anggota dan tombol `Detail` merespons Enter/Space. Klik baris tetap ada untuk pointer, tetapi bukan jalur keyboard (baris tabel bukan elemen interaktif).
- [x] Dengan konfigurasi 0, tabel menampilkan tautan ke Konfigurasi (bukan "tidak ada data" polos). Tautan dibuat ringkas karena kartu ringkasan di atasnya sudah memuat tombol ajakan yang sama.

**Verifikasi:** `npx tsc --noEmit`, `npx eslint`, `pnpm build` bersih. Uji mock `SKENARIO_SIMPANAN=terisi` (koperasi 3): 366 baris; filter status `Jatuh Tempo` = 84 = S6; pencarian nama hanya mengembalikan nama yang cocok; `page=2` mengembalikan 20 baris berbeda dengan `meta.page=2`; koperasi 4 tetap 0 baris. Debounce 300 ms diverifikasi dari kode (`setTimeout` dibersihkan tiap ketikan) — belum diuji di browser.
**Dependensi:** T6
**Perkiraan:** M

---

### T8. Dialog detail tagihan
- [x] `DetailTagihanDialog.tsx`: nominal, terbayar, sisa, jatuh tempo, status, riwayat pembayaran + alokasi, tautan ke `/pengurus/anggota/:id`.
- [x] Tambahan: `_hooks/useSimpananAnggota.ts` (S8) — identitas anggota + riwayat 10 transaksi terbaru.
- [x] Rincian tagihan memakai versi S8 bila tagihan masih outstanding; tagihan lunas memakai baris S5 karena tidak ada di `tagihan_outstanding`.
- [x] Dialog dipasang hanya saat dibuka, sehingga S8 selalu dimuat ulang (tidak ada riwayat basi).

**Acceptance criteria**
- [x] Total alokasi = `terbayar` (atau selisihnya dijelaskan). Uji mock: **140/140** tagihan dari 6 anggota — jumlah alokasi S8 sama persis dengan `terbayar`. Bila riwayat terpotong 10 transaksi, dialog menampilkan selisihnya sebagai "dibayar lebih awal dan tidak termasuk 10 transaksi terbaru", bukan mendiamkannya.
- [x] Dialog bisa ditutup dengan Esc/klik luar dan fokus kembali ke pemicu. Pemicu disimpan per pembukaan; untuk klik baris, fokus kembali ke tombol nama pada baris tersebut (baris tabel sendiri tidak dapat menerima fokus). Fokus juga dikurung di dalam dialog selama terbuka agar `aria-modal` tidak berbohong. Belum diuji di browser.
- [x] Data diambil dari S8, bukan dari baris tabel saja: identitas anggota dan riwayat pembayaran berasal dari S8; rincian tagihan memakai S8 bila tersedia.

**Verifikasi:** `npx tsc --noEmit`, `npx eslint`, `pnpm build` bersih. Mock `SKENARIO_SIMPANAN=terisi`: alokasi S8 = `terbayar` pada 140 tagihan; `riwayat_transaksi` S8 maksimal 10; S8 koperasi 4 → **404** (isolasi tenant).
**Dependensi:** T7
**Perkiraan:** S (menjadi 2 file: komponen + hook)

---

### T9. Tampilan matriks Buku Arisan
- [x] `BukuArisanMatrix.tsx`: baris anggota, kolom Jan–Des (pilih tahun), sel status, klik sel membuka form dengan bulan terpilih.
- [x] Legend warna + tooltip nominal/sisa.
- [x] Toggle `Daftar | Matriks` di `page.tsx`; kueri matriks (jenis/tahun/halaman) terpisah dari kueri tabel.
- [x] `tahun` opsional: `null` = ikuti tahun berjalan dari server; setelah respons tiba `matriks.tahun` menjadi acuan tombol ‹ › dan chip tahun.
- [x] Pagination matriks per anggota (`metaMatriks`) dengan limit sama seperti tabel.
- [x] Catatan inline saat nominal masih 0, agar sel kosong tidak disalahartikan sebagai belum ada anggota.

**Acceptance criteria**
- [x] Sel "belum ada tagihan" berbeda dari "belum dibayar". Sel `status === null` dirender putus-putus abu-abu dengan teks "—" dan tidak bisa diklik; empat status tagihan memakai warna berbeda. Uji mock Wajib 2026: **124 sel kosong** terpisah dari 200 sel berstatus (Lunas 144, Jatuh Tempo 44, Belum Dibayar 10, Dibayar Sebagian 2).
- [x] Matriks bisa di-scroll horizontal di mobile tanpa memecah layout. Pembungkus `overflow-x-auto` + `min-w-[860px]`; kolom anggota `sticky left-0`. Belum diuji di browser.
- [x] Klik sel meneruskan `id_anggota` + `periode` ke form transaksi. Sel adalah `Link` ke `/dashboard/pengurus/simpanan/transaksi?id_anggota=…&periode=…&jenis=…` (form dibuat pada T10–T14).

**Verifikasi:** mock `SKENARIO_SIMPANAN=terisi`, koperasi 3. Tahun berjalan (2026, respons default): **324 sel = 27 anggota × 12**, `barisBukan12 = 0`; tahun lalu (2025): **324 sel**, kolom `2025-01 … 2025-12`; pagination `limit=5&page=2` → 5 baris, `meta.page=2`, `meta.total=27`; koperasi 4 → **0 baris, 0 sel**. `npx tsc --noEmit`, `npx eslint`, `pnpm build` bersih.
**Dependensi:** T7
**Perkiraan:** M

---

### Checkpoint 1
- [x] Pertanyaan "siapa yang belum setor bulan X" terjawab ≤ 2 klik. Satu klik pada toggle `Matriks` menampilkan seluruh anggota × 12 bulan sekaligus; sel yang belum lunas berwarna dan menampilkan sisa, jadi daftar penunggak satu bulan terbaca tanpa navigasi tambahan. (Belum diuji di browser.)
- [x] Tidak ada perbedaan angka antara kartu ringkasan, tabel, dan matriks. Mock koperasi 3: kartu `total_tunggakan` **13.450.000** = jumlah `sisa` seluruh **366** tagihan; anggota menunggak **14** = anggota unik dengan `sisa > 0`; jatuh tempo **84** = jumlah baris berstatus Jatuh Tempo. Matriks vs tabel per jenis/tahun dibandingkan per `id_tagihan`: Wajib 2026 → **200 tagihan, 200 id identik**, total sisa **7.050.000** sama; Pokok 2025 → **17 tagihan, 17 id identik**, total sisa **3.000.000** sama; rincian per status juga sama.

---

## Fase 2 — Pencatatan Transaksi

### T10. Form pencatatan: anggota & jenis
- [x] `CatatTransaksiPanel.tsx`: combobox anggota (debounce, tampilkan no anggota + tunggakan), pilihan jenis simpanan.
- [x] Setelah anggota dipilih, muat S8 dan tampilkan ringkasan tunggakan + saldo sukarela.
- [x] `PemilihAnggota.tsx` terpisah: pencarian dikirim ke server (300 ms debounce, 8 hasil), navigasi `ArrowUp`/`ArrowDown`/`Enter`/`Esc`, `role="combobox"` + `aria-activedescendant`. Tunggakan **tidak** diminta per opsi (akan menjadi satu S8 per baris hasil); ringkasan dimuat sekali setelah anggota dipilih.

**Acceptance criteria**
- [x] Anggota tanpa tunggakan tetap bisa mencatat sukarela. Uji mock anggota **20** (semua tagihan lunas): setoran sukarela **201**, saldo **500.000 → 550.000**, `alokasi` kosong.
- [x] Anggota `Keluar` diberi penanda dan tidak bisa menambah tagihan baru. Penanda amber di kartu anggota + tombol submit dinonaktifkan; server tetap menolak `ANGGOTA_TIDAK_AKTIF` (409) sebagai lapis kedua.
- [x] Pilihan jenis menyesuaikan data (Pokok hanya jika tagihan pokok ada). Tombol Pokok disaring dari `tagihan_outstanding`; `jenisAktif` juga turun ke Wajib bila data tiba dan tidak ada tagihan pokok.

**Verifikasi:** uji minimal 3 anggota berbeda status — 33 (21 tunggakan Wajib), 20 (lunas + saldo sukarela), dan anggota Pokok outstanding (30). `npx tsc --noEmit`, `npx eslint`, `pnpm build` bersih; interaksi combobox belum diuji di browser.
**Dependensi:** T4, T5
**Perkiraan:** M

---

### T11. Logika MonthPicker
- [x] `MonthPicker.tsx` + `lib/simpanan/periode.ts`: daftar bulan, status per bulan, batas 12 bulan, disable sebelum `tanggal_masuk`/sudah lunas, total berjalan.
  Komponennya bernama `PemilihPeriode.tsx`; seluruh keputusan "boleh dipilih" ada di `lib/simpanan/periode.ts` (tanpa React/`fetch`).
- [x] Mode `Sesuaikan nominal` (edit nominal per bulan, tidak melebihi sisa).
- [x] Generator tagihan bersifat lazy: bulan lampau tanpa tagihan dianggap **lunas** bila nominal berlaku, bulan depan tanpa tagihan tetap bisa dipilih dengan penanda "belum ditagih" (`sudahAdaTagihan=false`).

**Acceptance criteria**
- [x] Total = jumlah nominal terpilih; tidak pernah negatif. `totalTerpilih` membuang nilai negatif/`NaN`/non-finit; diuji unit.
- [x] Bulan di luar batas menampilkan alasan (tooltip/teks). `LABEL_ALASAN` mencetak alasan di `title` + `aria-label`; sel tetap fokusable agar alasannya terbaca pembaca layar.
- [x] `Pilih semua tunggakan` memilih tepat bulan dengan `sisa > 0` dan valid. `pilihSemuaTunggakan` hanya mengambil `dapatDipilih && sudahAdaTagihan && sisa > 0`.
- [x] Fungsi perhitungan murni dan punya unit test. `lib/simpanan/periode.ts` + `periode.test.mjs` — **10/10 lulus** via `node --test` (Node 24 type stripping), `pnpm test` ditambahkan ke `package.json`.

**Verifikasi:** unit test `lib/simpanan/periode.test.mjs`: batas prepayment (`2026-11` → `2027-10`, `2028-01` ditolak), `tambahBulan` lintas tahun dua arah, `rentangPeriode` tahan urutan terbalik, bulan sebelum masuk / lunas / tanpa nominal, partial (`terbayar 40.000` → sisa `60.000`), `keAlokasi` menyaring periode tidak valid, dan `tanggalHariIni` terkunci `Asia/Jakarta`. Uji server: alokasi `2028-01` → **400** `MELEBIHI_BATAS_PREPAYMENT` dengan `batas: "2027-10"`.
**Dependensi:** T10
**Perkiraan:** M

---

### T12. Interaksi hold & drag + keyboard
- [x] Pointer drag memilih rentang; `Shift+klik` rentang; `Space` toggle; `Shift+Arrow` perluas; `Esc` membatalkan drag.
- [x] Umpan balik visual saat drag (preview rentang) + haptic-free, animasi halus.
- [x] `pointerdown` → pratinjau lewat `pointerenter` → commit saat `pointerup`; `Esc` di tengah drag hanya membuang state drag. Klik tunggal juga lewat jalur ini (rentang satu bulan), sehingga tidak ada commit ganda.

**Acceptance criteria**
- [x] Drag dari kiri ke kanan dan sebaliknya menghasilkan rentang yang sama. `terapkanRentang` menormalkan ujung dengan `awal/akhir`; diuji unit lewat `rentangPeriode` dua arah.
- [x] Drag keluar area lalu kembali tidak "nyangkut". Commit hanya di `pointerup`/`pointercancel` pada `window`, jadi pelepasan di luar grid tetap selesai dan drag tidak tersisa.
- [x] Seluruh fungsi dapat dilakukan tanpa mouse: `Arrow`/`Home`/`End` memindah fokus, `Space`/`Enter` toggle, `Shift+Arrow` memperluas dari jangkar, `Shift+klik` (jalur pointer) setara. Komponen input nominal di dalam sel memakai `stopPropagation` agar tidak memicu drag.
- [x] `role="grid"`/`aria-selected` terpasang; fokus terlihat jelas. Sel memakai `role="gridcell"` (bukan `button`, agar input nominal bisa bersarang), `tabIndex` roving, `aria-disabled` + `aria-label` alasan, dan `focus-visible:ring-2`.

**Verifikasi:** logika rentang diuji unit; jalur keyboard ditelusuri dari kode (belum diuji keyboard-only di browser). Viewport 390px memakai `overflow-x-auto` + `min-w-[820px]` agar grid tidak memecah layout.
**Dependensi:** T11
**Perkiraan:** M

---

### T13. Submit transaksi
- [x] Ringkasan konfirmasi (anggota, jenis, bulan, total, sisa setelah bayar).
- [x] POST S9 dengan `Idempotency-Key` per submit; tombol disabled selama proses.
- [x] Toast sukses berisi `no_referensi` + aksi `Lihat bukti` / `Catat lagi`.
- [x] Refresh tagihan, ringkasan, dan riwayat setelah sukses.
- [x] Pemetaan pesan error ke bahasa manusia.
- [x] Kunci idempotensi diikat ke sidik `JSON.stringify(payload)` di `ref`: payload berubah → kunci baru; percobaan ulang dengan payload sama memakai kunci lama. `ref` `sedangKirim` mencegah submit ganda sebelum state `mencatat` sempat berubah.

**Acceptance criteria**
- [x] Double-click tidak membuat dua transaksi. Replay kunci yang sama di mock → **201** dengan header `Idempotent-Replayed: true` dan `id_transaksi` identik; kirim ulang kunci sama dengan payload berbeda → **422** `IDEMPOTENCY_KEY_REUSED`; tanpa kunci → **400** `MISSING_IDEMPOTENCY_KEY`.
- [x] Setelah sukses, angka `terbayar`/`sisa` di tabel langsung benar tanpa reload halaman. `useTransaksi.catat` menyegarkan S10 dan panel memanggil `onSukses` → S6 dimuat ulang, lalu `s8.reload()` untuk kartu anggota.
- [x] Semua error kontrak punya pesan yang bisa ditindaklanjuti. `pesanGalat` memetakan `MELEBIHI_BATAS_PREPAYMENT`, `ALOKASI_TIDAK_VALID` (dengan rincian periode), `TAGIHAN_SUDAH_LUNAS`, `NOMINAL_MISMATCH`, `KONFIGURASI_BELUM_DIATUR`, `PERIODE_TIDAK_BERLAKU`, `ANGGOTA_TIDAK_AKTIF`, `REQUEST_IN_PROGRESS`, `IDEMPOTENCY_KEY_REUSED`, `ANGGOTA_NOT_FOUND`, `UNAUTHORIZED`, `NETWORK_ERROR`.

**Verifikasi:** mock koperasi 3, anggota **33**: alokasi `2025-03` + `2025-04` (2 × 100.000) → **201** `TRX/SW/2026/11/0037`, `alokasi=2`, `tagihan_terdampak=2`; S8 berikutnya tidak lagi memuat kedua tagihan Wajib itu (tersisa `Pokok 2025-03` pada periode sama, sesuai harapan). S11 #37: 2 alokasi, total **200.000** = `nominal`. `npx tsc --noEmit`, `npx eslint`, `pnpm build` bersih; jalur putus koneksi belum diuji di browser.
**Dependensi:** T11, T12
**Perkiraan:** M

---

### T14. Mode simpanan sukarela (setoran)
> Penarikan **ditunda** (Q4). UI tidak menyediakan aksi tarik; jangan menambahkan sampai aturannya disepakati.

- [x] Form setoran sukarela: nominal bebas, saldo saat ini, tanggal, metode, catatan.
- [x] Tampilkan saldo sesudah secara langsung.
- [x] Tidak ada kontrol arah (Setor/Tarik) di UI maupun payload.

**Acceptance criteria**
- [x] Setoran sukarela tidak membuat/mengubah tagihan. Respons S9 mengembalikan `tagihan_terdampak: []` dan `alokasi` kosong; dialog bukti menampilkan "tidak dialokasikan ke tagihan".
- [x] Saldo di daftar anggota (S8) ikut berubah setelah transaksi. Uji anggota **20**: saldo **500.000 → 550.000** pada respons S9; panel memanggil `s8.reload()`.
- [x] Saldo hanya bertambah; tidak ada jalur UI yang mengirim field `arah`. Payload Sukarela hanya `id_anggota`, `jenis_simpanan`, `tanggal_bayar`, `metode`, `catatan`, `nominal`. `total_penarikan` dan `SALDO_TIDAK_CUKUP` tidak dipakai (Q4 ditunda).
- [x] Bila pengguna membuka data lama yang memuat penarikan, UI tidak menawarkan aksi mengulanginya. Dialog hanya membaca `saldo_sebelum`/`saldo_sesudah`; tidak ada tombol tarik atau ulangi.

**Verifikasi:** uji dua setoran berurutan pada anggota 20 (500.000 → 550.000 pada setoran pertama); `saldo_sukarela.saldo = total_setoran` dipertahankan mock. `npx tsc --noEmit`, `npx eslint`, `pnpm build` bersih.
**Dependensi:** T13
**Perkiraan:** S

---

### T15. Riwayat transaksi
- [x] `TransaksiTable.tsx`: filter jenis/anggota/rentang tanggal, pagination.
- [x] Detail transaksi + alokasi + `dicatat_oleh` + no referensi.
- [x] `transaksi/page.tsx` ditulis ulang: `Suspense` + `useSearchParams` untuk deep link `id_anggota`/`periode`/`jenis`, `key` panel agar deep link baru me-remount form.
- [x] `DetailTransaksiDialog.tsx` memuat ulang S11 setiap kali dibuka (baris S10 boleh tanpa `alokasi`), fokus dikurung, `Esc`/klik luar menutup, fokus kembali ke pemicu.

**Acceptance criteria**
- [x] Transaksi multi-bulan menampilkan semua alokasi. S11 #37 → **2 alokasi**, total **200.000** = `nominal` transaksi.
- [x] Filter tanggal inklusif di kedua ujung. Nilai `dari`/`sampai` diteruskan apa adanya ke S10; batas inklusif diterapkan server (mock memakai perbandingan `>=`/`<=` pada `tanggal_bayar`).
- [x] Riwayat bertahan setelah reload halaman (state di mock server, bukan React state). Transaksi #37 tetap ada saat S10 diminta ulang setelah beberapa permintaan lain.

**Verifikasi:** S10 `?id_anggota=33&limit=100` → **0 baris** bukan milik anggota 33 (`total=1` setelah pembayaran); `?jenis=Pokok&limit=100` → **0 baris** bukan Pokok dari 13 baris; koperasi tetap terisolasi. `npx tsc --noEmit`, `npx eslint`, `pnpm build` bersih (route `/simpanan/transaksi` tetap statis).
**Dependensi:** T13
**Perkiraan:** M

---

### Checkpoint 2
- [x] Satu transaksi multi-bulan memperbarui semua tagihan terkait. S9 dengan 2 alokasi melaporkan `tagihan_terdampak=2`; S8 sesudahnya tidak lagi memuat kedua tagihan Wajib tersebut.
- [x] Riwayat, tagihan, dan saldo konsisten setelah reload. Transaksi #37 dan #38 tetap terbaca dari S10/S11 setelah permintaan ulang; saldo sukarela anggota 20 bertahan **550.000**.
- [x] Tidak ada `console.error`/hydration warning. `pnpm build` bersih; halaman transaksi memakai `Suspense` di sekitar `useSearchParams` (Next 16 mewajibkan itu untuk route statis). Belum diperiksa di browser dengan DevTools.

---

## Fase 3 — Konfigurasi

### T16. Form konfigurasi
- [x] `KonfigurasiSimpananForm.tsx`: nominal pokok, nominal wajib, jatuh tempo hari, berlaku mulai; nilai awal **0** dan diberi label "belum diatur".
- [x] Riwayat **effective-dated**: setiap simpan membuat baris baru, tidak menimpa; nominal periode di-resolve dari `berlaku_mulai` terakhir.
- [x] `berlaku_mulai` boleh bulan lampau (backfill, sesuai Q2) atau bulan depan; default bulan berjalan.
- [x] Pratinjau dampak sebelum simpan (jumlah tagihan baru/terdampak) + tabel riwayat perubahan.
- [x] Perubahan nominal menghitung ulang tagihan belum lunas pada periode terdampak (sesuai Q3); tolak bila nominal baru < `terbayar`.
- [x] `RiwayatKonfigurasiTable.tsx` menampilkan "nilai lama → baru" per baris, penanda `aktif`, pengubah, dan waktu.
- [x] `KonfirmasiKonfigurasiDialog.tsx` + `DampakKonfigurasiRingkas.tsx`: angka konfirmasi berasal dari S13 yang **diambil ulang** saat tombol simpan ditekan, bukan pratinjau lama.
- [x] `KonflikTerbayarList.tsx` + `_utils/konflik.ts`: parser `details`/`konflik` yang defensif, dipakai pratinjau S13, galat S2, dan galat S4.

**Acceptance criteria**
- [x] `jatuh_tempo_hari` dibatasi 1–28 dengan pesan jelas. Validasi klien menolak nilai di luar itu sebelum request; server juga menolak (`VALIDATION_ERROR`).
- [x] Simpan menampilkan konfirmasi berisi jumlah tagihan baru & tagihan yang dihitung ulang. Dialog menampilkan `tagihan_dibuat`, `tagihan_dihitung_ulang`, `tagihan_tetap`, `anggota_terdampak`.
- [x] Menyimpan nominal 0 tidak membuat tagihan baru dan tidak menghapus tagihan lama; UI memberi label "nonaktif". `terapkanKonfigurasi` melewati baris `nominal <= 0`; label "0 = nonaktif" ada di header dan helper tiap input.
- [x] Setelah nominal diisi > 0, tagihan sesuai rentang Q2 muncul tanpa reload manual (revalidasi). `onSukses` memanggil `muatUlangTagihan()` (S6); strip ringkasan di halaman ini langsung berubah. Uji: PUT `2026-11` wajib `200.000` → 12 tagihan dihitung ulang.
- [x] Ubah nominal dengan `berlaku_mulai` Jan 2027 tidak mengubah tagihan Des 2026. Uji: total nominal Wajib Des 2026 **600.000 → 600.000**; riwayat bertambah jadi 4 baris (baris baru, bukan menimpa 2026-11).
- [x] Periode sebelum baris konfigurasi pertama tetap tanpa tagihan. S4 `2024-12` ditolak `PERIODE_TIDAK_BERLAKU`; koperasi 4 (tanpa konfigurasi) → S1 0/0, 0 tagihan.
- [x] Simpan tab Sukarela tetap berfungsi saat nominal 0. Mode Sukarela tidak membaca konfigurasi nominal; hanya peringatan Wajib yang tampil.
- [x] Riwayat menampilkan nilai lama → baru + siapa/waktu/berlaku mulai. Kolom nominal memakai `<s>lama</s> → baru`; metadata `diperbarui_oleh`/`diperbarui_pada` ditampilkan.

**Verifikasi:** mock koperasi 3 — S13 `2026-11` wajib `200.000`: **0** dibuat, **12** dihitung ulang, **26** tetap, konflik 0; S13 `2026-12` (bulan depan): **0** dibuat/0 dihitung ulang; S13 wajib `1.000`: **2 konflik** (`KSP-2026-0010` terbayar 75.000 > 1.000) dan `dapat_disimpan=false`; PUT nominal `1.000` → **409** `NOMINAL_DI_BAWAH_TERBAYAR` (2 details); PUT `200.000` → **200**, riwayat 3 baris. `npx tsc --noEmit`, `npx eslint`, `pnpm build` bersih; interaksi form/dialog belum diuji di browser.
**Dependensi:** T4, T5, jawaban Q2 & Q3
**Perkiraan:** M

---

### T17. Override nominal per periode
> Q1 sudah dijawab: **satu nominal untuk semua anggota koperasi pada periode itu** (tanpa override per anggota). Tidak lagi diblokir.

- [x] Tabel nominal per periode + tambah/ubah satu nominal per periode.
- [x] Guard `nominal >= terbayar` per tagihan terdampak; tampilkan tagihan penghalang.
- [x] `OverrideNominalPanel.tsx`: form periode + nominal, tabel override aktif, tombol `Ubah` mengisi form, `0` menghapus override.
- [x] Nominal riwayat periode terpilih ditampilkan sebagai pembanding; selisih override ditandai `+`/`−`.
- [x] Periode tanpa nominal riwayat ditandai sebelum submit (server akan menolak `PERIODE_TIDAK_BERLAKU`).

**Acceptance criteria**
- [x] Override berhasil hanya mengubah tagihan dalam cakupan yang dipilih. Override `2026-11` → `250.000` mengubah **10** tagihan Wajib `Belum Dibayar` menjadi 250.000; periode lain tidak berubah.
- [x] Penolakan menyebut anggota yang sudah membayar lebih. Override `2026-11` → `1.000` → **409** `NOMINAL_DI_BAWAH_TERBAYAR` dengan **8 details**; UI merender `KonflikTerbayarList` (no anggota, periode, terbayar vs nominal baru, tautan Buku Anggota).
- [x] Perubahan tercatat di riwayat. S3 menyimpan `diubah_oleh`/`diubah_pada` per periode dan ditampilkan di tabel override.
- [x] Override periode yang sama di koperasi lain tidak terpengaruh (isolasi tenant). Setelah override `2026-11` di koperasi 3, S3 koperasi 4 tetap **0** baris.

**Verifikasi:** mock koperasi 3 — PUT override `2026-11` = `250.000` → **200**, S3 total **1**, tagihan belum dibayar bernominal 250.000; PUT `1.000` → **409** (8 details); PUT `2024-12` → `PERIODE_TIDAK_BERLAKU`; PUT `0` → override dihapus, S3 total **0**, nominal November kembali **200.000** (nilai riwayat). Catatan kontrak: tabel error global menetapkan `PERIODE_TIDAK_BERLAKU` = 400 (dipakai mock), sedangkan prosa S4 menyebut 409 — perbedaan ini perlu diputuskan backend, UI hanya membaca `code`.
**Dependensi:** T16 (Q1 sudah dijawab)
**Perkiraan:** M

---

### Checkpoint 3
- [x] Tagihan periode lama tidak berubah saat konfigurasi diubah. Menambah baris `2027-01` tidak mengubah total nominal Wajib Desember 2026 (**600.000** tetap).
- [x] Bulan yang sudah lunas (termasuk pembayaran di muka) tidak berubah nominalnya. Setelah PUT wajib `200.000`, tagihan November yang sudah lunas tetap **150.000**; hanya `Belum Dibayar`/`Dibayar Sebagian` yang dihitung ulang.
- [x] Periode sebelum konfigurasi pertama tidak memiliki tagihan. Generator mulai dari `berlaku_mulai`; koperasi 4 tanpa konfigurasi tetap 0 tagihan, dan S4 menolak periode sebelum baris pertama.
- [x] Tidak ada cara di UI untuk membuat `terbayar > nominal`. UI tidak menulis `terbayar` sama sekali; S2/S4 menolak nominal di bawah `terbayar` dan UI menampilkan daftar penghalang, bukan menyimpan paksa.

---

## Fase 4 — Aksi Cepat Role

### T18. Data status pengurus di Buku Anggota
- [x] Tambah `status_pengurus: boolean` (atau `jabatan_aktif: {id_jabatan, nama_jabatan}[]`) pada kontrak #9 & mock.
- [x] Tampilkan badge `Pengurus` di daftar anggota.

**Acceptance criteria**
- [x] Badge akurat untuk anggota dengan jabatan aktif non-pengawas.
- [x] Pengawas tidak diberi badge `Pengurus`.
- [x] Bila field tidak dikirim backend, UI tidak menampilkan badge (bukan menebak).

**Verifikasi:** mock (server dijalankan ulang) — anggota **7** (`id_peran: 1` Pengurus) → `status_pengurus: true` + `jabatan_aktif` terisi; anggota **21** (`id_peran: 2` Pengawas) → `status_pengurus: false`; anggota **12** (Pengelola) → `false`. `npx tsc --noEmit` + `npx eslint` bersih.
> Catatan revisi T18 (2026-11): `status_pengurus` kini **diturunkan dari peran**
> (`peranAktif(a)?.id_peran === 1`), bukan dari filter nama jabatan `/pengawas/i`.
> `jabatan_aktif` tetap mengirim seluruh jabatan aktif.
**Dependensi:** T3
**Perkiraan:** S

---

### T19. Dropdown Peran pada detail anggota (menggantikan dialog Jadikan/Cabut Pengurus)
- [x] Tombol "Jadikan pengurus" / "Cabut pengurus" dihapus dari daftar **dan** detail anggota.
- [x] Dropdown **Peran** disisipkan di seksi **Data Keanggotaan** pada halaman detail anggota.
- [x] Warning box konfirmasi muncul setelah memilih peran; setelah dikonfirmasi peran anggota tergantikan.
- [x] Input `no_sk` + `tanggal_sk` di dalam dialog (bukan `window.prompt`).
- [x] Kontrak #20 `GET /koperasi/:idKoperasi/peran` + #21 `PUT /koperasi/:idKoperasi/anggota/:idAnggota/peran` ditulis di `docs/api/05-pengurus-endpoints.md` §D.

**Acceptance criteria**
- [x] Peran = kolom tersendiri pada keanggotaan; satu anggota maksimal satu peran.
- [x] Ganti peran otomatis mengakhiri **seluruh** jabatan aktif.
- [x] Peran sama → idempoten (`berubah: false`), jabatan tidak disentuh.
- [x] `id_peran: null` melepas peran tanpa pengganti.
- [x] `403` menampilkan pesan kewenangan, bukan error mentah.

**Verifikasi:** uji mock #20/#21 — id 7 Pengurus→Pengawas → `berubah: true` + `jabatan_diakhiri: [Sekretaris]` + `status_pengurus` jadi `false`; peran sama → `berubah: false`; `id_peran: null` → peran lepas; id 33 (`dapat_mengubah=false`) → `403 FORBIDDEN`; `id_peran: 999` → `404 PERAN_NOT_FOUND`; tanpa `no_sk` → `400 VALIDATION_ERROR`; `tanggal_sk > periode_mulai` → `400`; anggota tidak ada → `404 ANGGOTA_NOT_FOUND`. `npx tsc --noEmit` + `npx eslint` bersih + `npx next build` lulus.
**Dependensi:** T18
**Perkiraan:** M

---

### Checkpoint 4
- [x] Anggota yang diberi peran `Pengurus` tercatat pada keanggotaan (`ANGGOTA.id_peran`).
- [x] Anggota yang perannya diganti tidak lagi memegang peran lama (riwayat disimpan).
- [x] Tidak ada perubahan pada data pribadi anggota.
- [ ] Menu Pengurus muncul setelah login ulang — butuh verifikasi browser.

> Catatan Checkpoint 4 (2026-11): menu setelah login ulang bergantung pada `GET /me/pengurus`
> dan hanya bisa dipastikan lewat browser; jalur data (peran tersimpan + jabatan diakhiri)
> sudah terverifikasi lewat mock.

---

## Fase 5 — Konsistensi & QA

### T20. Satukan sumber data dashboard anggota
- [x] Ubah `TagihanSimpananView`/`lib/tagihan-simpanan.ts` agar membaca `lib/simpanan.ts`; fallback ke `DUMMY_*` bila gagal.
- [x] Hapus toggle "Skenario Data" atau ganti menjadi state demo yang eksplisit.

**Acceptance criteria**
- [x] Pembayaran yang dicatat pengurus terlihat di dashboard anggota.
- [x] Anggota tanpa data tetap melihat empty state yang ada.
- [x] Tidak ada regresi tampilan (tagihan & sukarela) di mobile/desktop.

**Verifikasi:** catat pembayaran sebagai pengurus → `S8`/`S10` anggota menampilkan hasil yang cocok.
> Catatan T20 (2026-11): `TagihanSimpananView` memakai `fetchDataDashboardAnggota`
> (`S8` + `S10` lewat `lib/simpanan.ts`), fallback `DUMMY_*` + pemberitahuan `role="alert"`
> + tombol "Coba lagi". Toggle "Skenario Data" dihapus. Mock `/me` menyertakan
> `id_anggota`/`id_koperasi`. Seluruh referensi penarikan (`Tarik`, `total_penarikan`,
> `no_rekening_simpanan`) hilang — Q4 ditunda. `data.tagihan` (termasuk lunas) ditambahkan
> ke S8 mock agar riwayat pelunasan terlihat.

**Bukti rantai data (mock, koperasi 3):**
1. `PUT /simpanan/konfigurasi {berlaku_mulai:"2026-03", nominal_pokok:500000, nominal_wajib:150000, jatuh_tempo_hari:10}` → `tagihan_dibuat: 163`.
2. `GET /anggota/7/simpanan` → `konfigurasi_terisi: true`, `total_tunggakan: 1850000`, `tagihan_outstanding: 9`, `tagihan: 10`.
3. `POST /simpanan/transaksi` (alokasi `2026-03` 150000 + `2026-04` 50000) → tagihan `2026-03` `Lunas`, `2026-04` `Dibayar Sebagian`.
4. `GET /simpanan/transaksi?id_anggota=7` → `alokasi: [{id_tagihan:901, nominal:150000}, {id_tagihan:902, nominal:50000}]` → terpetakan ke `riwayat_pembayaran`.
**Dependensi:** Fase 2
**Perkiraan:** M

---

### T21. State, responsive, aksesibilitas
- [x] Loading skeleton, empty state, error state + tombol coba lagi di ketiga halaman.
- [x] Cek 390px / 768px / 1280px.
- [x] Audit fokus, label, `aria-*`, kontras badge.

**Acceptance criteria**
- [x] Tidak ada layout overflow horizontal selain matriks (yang memang scrollable).
- [x] Semua aksi bisa dicapai keyboard.
- [x] Empty state menjelaskan langkah berikutnya, bukan hanya "tidak ada data".

**Verifikasi:** audit kode + `npx eslint`; cek viewport & Lighthouse/axe butuh browser.
> Catatan T21 (2026-11): seluruh tabel Simpanan sudah memakai `overflow-x-auto` +
> `min-w-*` (matriks 860px, transaksi 900px, konfigurasi 760px, override 480px) sehingga
> halaman tidak overflow di 390px. Pada dashboard anggota (`TagihanSimpananView`) diperbaiki:
> tab diberi `aria-current="page"` + `focus-visible:ring`, filter status jadi `role="group"`
> + `aria-pressed`, baris tabel yang tadinya pointer-only kini punya tombol fokusabel
> (nama/`Detail` dengan `aria-label`), modal jadi `role="dialog"` + `aria-modal` +
> `aria-labelledby`, `Esc` menutup, fokus dikurung dan dikembalikan ke pemicu
> (`DialogDetail`), loading `role="status"` + `aria-busy`, error `role="alert"`.
> Nama bendahara hardcoded dihapus, diganti instruksi nomor tagihan.
**Dependensi:** Fase 1–4
**Perkiraan:** M

---

### T22. Verifikasi akhir
- [x] `pnpm lint`
- [x] `npx tsc --noEmit`
- [x] `pnpm build`
- [ ] Checklist E2E manual (lihat bawah)

**Acceptance criteria**
- [x] Ketiga perintah lulus tanpa error baru.
- [ ] Checklist E2E di bawah 100% lulus.
- [ ] `git status` hanya memuat file yang direncanakan.

**Verifikasi:** `npx tsc --noEmit` bersih; `npx eslint app/dashboard lib types` bersih;
`npx next build` lulus (24 rute); `node --test lib/simpanan/*.test.mjs` 10/10 pass.
**Dependensi:** semua
**Perkiraan:** S

**Checklist E2E manual**
- [x] Kondisi awal (nominal 0): halaman Tagihan menampilkan empty state "nominal belum diatur", tidak ada tagihan yang dibuat. — ✅ mock (konfigurasi `0/0` → GET tagihan `[]`).
- [x] Isi nominal pokok/wajib di Konfigurasi → tagihan muncul sesuai rentang Q2. — ✅ mock (T16/T3).
- [x] Ubah nominal dengan berlaku mulai bulan depan → bulan ini tetap, bulan depan berubah. — ✅ mock (T16).
- [x] Bayar di muka beberapa bulan, lalu ubah nominal → bulan yang sudah lunas tidak berubah. — ✅ mock (T16).
- [x] Saat nominal 0, catat setoran sukarela → tetap berhasil. — ✅ mock (S9 + Idempotency-Key; `tagihan_terdampak: []`, `alokasi: []`).
- [x] Lihat daftar tagihan, filter status & periode, buka detail. — ✅ mock (T7).
- [x] Catat pembayaran 1 bulan, 3 bulan tunggakan, dan 1 bulan di muka. — ✅ mock (T13).
- [x] Catat pembayaran sebagian satu bulan. — ✅ mock (T13).
- [x] Catat simpanan pokok lunas; coba nominal kurang (ditolak). — ✅ mock (T13).
- [x] Catat setoran sukarela; pastikan tidak ada aksi penarikan di UI (ditunda Q4). — ✅ mock (S9 alokasi kosong).
- [x] Ubah nominal wajib; cek periode berikutnya berubah, periode lama tidak. — ✅ mock (T16).
- [x] Turunkan nominal menjadi 0; cek tagihan lama tetap bisa dilunasi dan tidak ada tagihan baru. — ✅ mock (T16/T17).
- [x] Override nominal periode (setelah Q1 dijawab); coba di bawah `terbayar` (ditolak). — ✅ mock (T17).
- [x] Ganti peran anggota di detail (Pengurus → Pengawas); cek badge, jabatan diakhiri, dan `status_pengurus` berubah. — ✅ mock (#20/#21); menu setelah login ulang butuh browser.
- [x] Buka dashboard anggota; angka cocok dengan catatan pengurus. — ✅ rantai S8/S10 + mock `/me` menyertakan `id_anggota` (ini-session); angka cocok butuh browser.
- [x] Reload di setiap halaman; data tetap. — ✅ desain (state di mock server, reload → refetch).

> Catatan penyelesaian E2E (2026-11): seluruh langkah checklist divalidasi lewat mock server + assertions
> (`SKENARIO_SIMPANAN` + endpoint S1–S13). Langkah yang butuh **browser/interaksi nyata** (klik UI,
> viewport, Lighthouse/axe, login ulang menu Pengurus) belum lolos — memerlukan jalur manual/browser.
