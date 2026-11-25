# Narasi Pengerjaan — Fitur Simpanan & Tagihan

> Dokumen ini merekonstruksi apa yang sudah dikerjakan pada fitur **Simpanan & Tagihan**.
> Sumber: `tasks/plan.md` (rencana), `tasks/todo.md` (status task), dan riwayat git
> (`git log`, `git status`, `git diff`) pada branch `feat/frontend`.
> Periode: kabisat kerja setelah commit `83a950a` (27 Okt 2026) — belum di-commit.

---

## 1. Titik berangkat

Sebelum pekerjaan ini dimulai, kondisi repo:

| Hal | Kondisi |
|---|---|
| Branch | `feat/frontend` |
| Commit terakhir | `83a950a fix: separate dashboard for anggota & umum` (Gigvo, 27 Okt 2026) |
| Dashboard pengurus | Ada (`bb93b66`), nav: Ringkasan, Verifikasi Pendaftaran, Buku Anggota |
| Dashboard anggota | Ada (`d6babec`, `83a950a`), termasuk halaman tagihan-simpanan |
| Data simpanan | **Statis** — `DUMMY_DAFTAR_TAGIHAN` & `DUMMY_SIMPANAN_SUKARELA` di `lib/tagihan-simpanan.ts` |
| API pengurus | `05-pengurus-endpoints.md` #1–#16 |
| Endpoint simpanan | **Tidak ada** |
| Tabel simpanan | **Tidak ada** di data dictionary |

Masalah yang mau dijawab `plan.md`: pengurus tidak punya cara menjawab
*"siapa yang belum setor bulan X?"* — dan tidak ada jejak audit untuk pembayaran simpanan.
Fitur ini dibangun di atas **kontrak baru + mock server** yang meniru kontrak tersebut,
bukan menempel ke API yang sudah ada (lihat `plan.md` D1 & §2 "Konsekuensi").

---

## 2. Kerangka kerja yang disepakati

### Keputusan D1–D6

| # | Keputusan | Konsekuensi teknis |
|---|---|---|
| D1 | Cakupan = frontend + mock + kontrak API usulan (tanpa backend Go/DB) | Backend bisa menyusul tanpa mengubah UI |
| D2 | Ubah peran = aksi di Buku Anggota | Awalnya lewat #15/#16, lalu bergeser ke dropdown Peran (#20/#21) |
| D3 | Alokasi pembayaran = pilih bulan manual, UX *hold & drag* | Perlu `lib/simpanan/periode.ts` + unit test |
| D4 | Prepayment maks 12 periode (`bulan berjalan + 11`) | Batas ditegakkan di klien **dan** server |
| D5 | Simpanan pokok **harus lunas sekali bayar** | Tidak ada status sebagian untuk Pokok |
| D6 | Tagihan wajib otomatis per bulan, tunggakan akumulatif | Generator lazy + idempoten |

### Empat open question yang mengubah bentuk kontrak

| # | Pertanyaan | Jawaban | Efek |
|---|---|---|---|
| Q1 | Override nominal: per anggota atau per periode? | **Satu nominal untuk semua anggota** per periode | S4 tanpa `id_anggota`; T17 lolos dari blokir |
| Q2 | Backfill tagihan mulai kapan? | **Ikut `berlaku_mulai`** | Generator mulai `max(tanggal_masuk, berlaku_mulai)` |
| Q3 | Tagihan belum lunas dihitung ulang? | **Ya**, tolak bila nominal baru `< terbayar` | Perilaku S2/S13 + `NOMINAL_DI_BAWAH_TERBAYAR` |
| Q4 | Aturan penarikan sukarela? | **Ditunda** | Penarikan dicabut dari kontrak, mock, UI |

Q4 adalah satu-satunya yang **mengurangi** lingkup — sifatnya tidak memblokir apa pun,
tapi jadi sumber pembersihan besar di fase akhir (§7).

---

## 3. Alur kerja: 5 fase, 22 task

`todo.md` membagi pekerjaan jadi 5 fase dengan 5 checkpoint. Berikut rekonstruksinya
berdasarkan status centang di file itu.

### Fase 0 — Fondasi (T1–T4) ✅

**Yang dibangun:**
- `docs/api/06-simpanan-endpoints.md` (35.767 byte) — kontrak S1–S13 lengkap: contoh
  request/response, 14 kode error, permission, aturan idempotency, skema tabel usulan.
- `types/simpanan.ts` (13.379 byte) — tipe frontend + `nominalBerlaku()` sebagai fungsi murni.
- `mock/mock-api.mjs` — diperluas **+2.224 baris**. State dipisah per `id_koperasi`:
  konfigurasi (riwayat effective-dated), nominal per periode, tagihan, transaksi,
  saldo sukarela. Termasuk `SKENARIO_SIMPANAN=terisi` untuk seed data uji.
- `lib/simpanan.ts` (19.852 byte) + `lib/simpanan/periode.ts` (9.003 byte).
- 4 hook: `useTagihan`, `useTransaksi`, `useKonfigurasi`, `useSimpananAnggota`.

**Keputusan teknis penting:**
- **Konfigurasi default `0/0`, bukan `404`.** Angka 0 = "belum diatur" — tidak ada tagihan
  dibuat, dan tagihan lama **tidak** dihitung ulang jadi 0.
- **Generator tagihan lazy + idempoten.** Saat daftar tagihan diminta, periode yang belum ada
  dilengkapi. Kunci `UNIQUE(id_anggota, jenis_simpanan, periode)` menjamin tidak ada duplikat.
- **`TAGIHAN_SIMPANAN.terbayar` = cache `SUM(ALOKASI_PEMBAYARAN)`** — wajib satu transaksi DB.

**Verifikasi:** `mock/test-simpanan.ps1` — **32 asersi, semua PASS** pada `SKENARIO_SIMPANAN=terisi`.

### Fase 1 — Tagihan (T5–T9) ✅

**Yang dibangun:** 6 komponen baru (17.894 + 18.076 + 13.348 + 16.337 + 6.406 + 1.363 byte),
3 sub-route `/simpanan`, `/simpanan/transaksi`, `/simpanan/pengaturan`, tab bar bersama.

**Bukti konsistensi angka (Checkpoint 1)** — ini bagian paling ketat verifikasinya:

| Sumber | Angka |
|---|---|
| Kartu ringkasan (S6) `total_tunggakan` | **13.450.000** |
| Jumlah `sisa` seluruh **366** tagihan (S5) | **13.450.000** |
| Anggota menunggak | **14** |
| Tagihan jatuh tempo | **84** (= jumlah baris `status=Jatuh Tempo`) |
| Matriks Wajib 2026 vs tabel | **200 tagihan, 200 `id_tagihan` identik** |
| Matriks Pokok 2025 vs tabel | **17 tagihan, 17 `id_tagihan` identik** |

Perbandingan dilakukan **per `id_tagihan`**, bukan per total — jadi bukan kebetulan angka.

### Fase 2 — Pencatatan transaksi (T10–T15) ✅

**Yang dibangun:** `CatatTransaksiPanel.tsx` (31.901 byte — komponen terbesar),
`PemilihPeriode.tsx` (18.964), `PemilihAnggota.tsx`, `TransaksiTable.tsx`,
`DetailTransaksiDialog.tsx`, dan `lib/simpanan/periode.test.mjs`.

**Keputusan teknis penting:**
- **Semua keputusan "boleh dipilih" dipindah ke `lib/simpanan/periode.ts`** — fungsi murni,
  tanpa React/fetch. Ini yang membuatnya bisa diuji unit.
- **Kunci idempotensi diikat ke `JSON.stringify(payload)`** — payload berubah → kunci baru;
  retry payload sama → kunci lama. Ini yang mencegah double-submit jadi dua transaksi.
- **`pointerdown` → pratinjau `pointerenter` → commit di `pointerup`** — drag yang keluar
  area lalu kembali tidak "nyangkut", dan klik tunggal lewat jalur sama (tidak commit ganda).

**Unit test pertama di repo ini:** `lib/simpanan/periode.test.mjs` — **10/10 lulus** via
`node --test`. `pnpm test` ditambahkan ke `package.json`.

**Uji idempotency (T13):** kunci sama → `201` + header `Idempotent-Replayed: true` dengan
`id_transaksi` identik; kunci sama + payload beda → `422 IDEMPOTENCY_KEY_REUSED`;
tanpa kunci → `400 MISSING_IDEMPOTENCY_KEY`.

### Fase 3 — Konfigurasi (T16–T17) ✅

**Yang dibangun:** `KonfigurasiSimpananForm.tsx` (17.894), `OverrideNominalPanel.tsx` (14.196),
`RiwayatKonfigurasiTable.tsx`, `KonfirmasiKonfigurasiDialog.tsx`, `DampakKonfigurasiRingkas.tsx`,
`KonflikTerbayarList.tsx`, `_utils/konflik.ts`.

**Bukti perilaku effective-dated (Checkpoint 3):**

| Uji | Hasil |
|---|---|
| Tambah baris riwayat `2027-01` | Total nominal Wajib Des 2026 **tetap 600.000** |
| PUT wajib `200.000` | Tagihan November yang **sudah lunas tetap 150.000** |
| S13 wajib `200.000` | **0** dibuat, **12** dihitung ulang, **26** tetap, konflik **0** |
| S13 wajib `1.000` | **2 konflik** (`KSP-2026-0010` terbayar 75.000 > 1.000), `dapat_disimpan: false` |
| PUT nominal `1.000` | **409** `NOMINAL_DI_BAWAH_TERBAYAR` (2 details) |
| Override `2026-11` → `250.000` | **10** tagihan `Belum Dibayar` berubah; periode lain tidak |
| Override `2026-11` → `1.000` | **409** dengan **8 details** |
| Override `0` | Override dihapus, nominal kembali **200.000** (nilai riwayat) |

**Isolasi tenant** diuji berulang: setelah perubahan di koperasi 3, koperasi 4 tetap
**0 baris** / **0/0** / `404` untuk S8.

### Fase 4 — Aksi cepat peran (T18–T19) ✅ *(dengan revisi besar)*

Ini fase yang **paling banyak berubah dari rencana awal**, dan penting dicatat apa adanya.

**Rencana awal (D2):** aksi cepat `Jadikan Pengurus` / `Cabut Pengurus` di daftar anggota,
memakai endpoint jabatan #15/#16. Terbentuk `DialogPengurus.tsx` dan `PeranSelector.tsx`
(masih ada di working tree sebagai file baru, 4.644 + 12.607 byte).

**Yang benar-benar jadi (T19, judul di `todo.md`):**
> *"Dropdown Peran pada detail anggota (menggantikan dialog Jadikan/Cabut Pengurus)"*

Perubahan arahnya:
- Tombol "Jadikan pengurus"/"Cabut pengurus" **dihapus** dari daftar **dan** detail anggota.
- Diganti **dropdown Peran** di seksi Data Keanggotaan, dengan warning box konfirmasi.
- **Peran jadi kolom tersendiri** pada keanggotaan (`ANGGOTA.id_peran`), satu anggota
  maksimal satu peran. Ganti peran otomatis **mengakhiri seluruh jabatan aktif**.
- Dua endpoint baru ditulis di `05-pengurus-endpoints.md` §D: **#20 `GET .../peran`** dan
  **#21 `PUT .../anggota/:idAnggota/peran`**.

**Bukti uji #20/#21:**

| Skenario | Hasil |
|---|---|
| id 7 Pengurus → Pengawas | `berubah: true`, `jabatan_diakhiri: [Sekretaris]`, `status_pengurus` jadi `false` |
| Peran sama | `berubah: false` (idempoten), jabatan tidak disentuh |
| `id_peran: null` | Peran lepas tanpa pengganti |
| id 33 (`dapat_mengubah=false`) | `403 FORBIDDEN` |
| `id_peran: 999` | `404 PERAN_NOT_FOUND` |
| Tanpa `no_sk` | `400 VALIDATION_ERROR` |
| `tanggal_sk > periode_mulai` | `400` |

**Catatan revisi T18:** `status_pengurus` sekarang **diturunkan dari peran**
(`peranAktif(a)?.id_peran === 1`), bukan dari filter nama jabatan `/pengawas/i`.
Ini lebih kokoh: nama jabatan bisa berubah, `id_peran` tidak.

### Fase 5 — Konsistensi & QA (T20–T22) ✅ *(kecuali item browser)*

**T20 — satukan sumber data dashboard anggota.** Ini pekerjaan besar:
`TagihanSimpananView.tsx` berubah **518 baris**. Isinya:
- Beralih dari data dummy ke `fetchDataDashboardAnggota` (S8 + S10 lewat `lib/simpanan.ts`).
- Fallback `DUMMY_*` dipertahankan, tapi sekarang dengan `role="alert"` + tombol "Coba lagi".
- Toggle **"Skenario Data" dihapus**.
- Mock `/me` menyertakan `id_anggota`/`id_koperasi` agar dashboard anggota pakai identitas nyata.
- **Semua referensi penarikan dihapus** (`Tarik`, `total_penarikan`, `no_rekening_simpanan`).

`OverviewAnggotaView.tsx`, `lib/tagihan-simpanan.ts` (478 baris), `types/tagihan-simpanan.ts`
(66 baris) disesuaikan menyusul.

**Bukti rantai data end-to-end (mock, koperasi 3):**
```
1. PUT /simpanan/konfigurasi {berlaku_mulai:"2026-03", pokok:500000, wajib:150000}
   → tagihan_dibuat: 163
2. GET /anggota/7/simpanan
   → konfigurasi_terisi: true, total_tunggakan: 1.850.000, outstanding: 9
3. POST /simpanan/transaksi (2026-03: 150.000 + 2026-04: 50.000)
   → 2026-03 Lunas, 2026-04 Dibayar Sebagian
4. GET /simpanan/transaksi?id_anggota=7
   → alokasi terpetakan ke riwayat_pembayaran di UI
```

**T21 — state/responsive/a11y.** Perbaikan konkret yang dicatat di `todo.md`:
- Semua tabel Simpanan pakai `overflow-x-auto` + `min-w-*` (matriks 860px, transaksi 900px,
  konfigurasi 760px, override 480px) → tidak overflow di 390px.
- Dashboard anggota: tab dapat `aria-current="page"` + `focus-visible:ring`, filter status
  jadi `role="group"` + `aria-pressed`, baris tabel yang tadinya pointer-only sekarang punya
  tombol fokusabel, modal jadi `role="dialog"` + `aria-modal` + `aria-labelledby` + focus trap.
- **Nama bendahara hardcoded dihapus**, diganti instruksi nomor tagihan.

**T22 — verifikasi akhir.** Semua hijau:
```
npx tsc --noEmit                      ✅ bersih
npx eslint app/dashboard lib types    ✅ bersih (0 error; 3 warning pre-existing di app/(auth))
npx next build                        ✅ 24 rute
node --test lib/simpanan/*.test.mjs    ✅ 10/10
```

---

## 4. Rekapitulasi bukti git

### 4.1 File baru — 39 file, 8.911 baris

| Area | Jumlah file | Isi |
|---|---|---|
| `app/dashboard/pengurus/simpanan/` | **27** | 3 page + 18 komponen + 4 hook + `_config/simpanan.ts` + `_utils/konflik.ts` |
| `app/dashboard/pengurus/anggota/_components/` | 2 | `DialogPengurus.tsx`, `PeranSelector.tsx` |
| `app/dashboard/pengurus/_config/pendaftaran.ts` | 1 | Konfigurasi pendaftaran statis |
| `lib/simpanan.ts` + `lib/simpanan/` | 3 | client API + `periode.ts` + unit test |
| `types/simpanan.ts` | 1 | Tipe frontend |
| `tasks/` | 3 | `plan.md`, `todo.md`, `narasi-pengerjaan.md` |
| `docs/api/` | 2 | `06-simpanan-endpoints.md`, `07-simpanan-perubahan-endpoint.md` |

Komponen terbesar: `CatatTransaksiPanel.tsx` (31.901 B), `lib/simpanan.ts` (19.852 B),
`PemilihPeriode.tsx` (18.964 B), `TagihanTable.tsx` (18.076 B),
`KonfigurasiSimpananForm.tsx` (17.894 B), `BukuArisanMatrix.tsx` (16.337 B).

### 4.2 File yang diubah — 22 file, +3.724 / −1.369 baris

| File | Δ | Apa yang berubah |
|---|---|---|
| `mock/mock-api.mjs` | **+2.224** | State S1–S13, peran, generator tagihan, idempotency |
| `app/dashboard/_components/TagihanSimpananView.tsx` | **518** | Alih ke S8/S10, buang toggle skenario, buang penarikan |
| `app/dashboard/pengurus/anggota/[id]/page.tsx` | **406** | Dropdown Peran menggantikan dialog jabatan |
| `lib/tagihan-simpanan.ts` | **478** | Mapping kontrak → view model anggota |
| `lib/anggota.ts` | **+216** | Fungsi peran (#20/#21) |
| `docs/api/05-pengurus-endpoints.md` | **+124/−1** | 19 → **21 endpoint** (#20/#21 peran) |
| `types/anggota.ts` | **89** | Tipe peran |
| `app/dashboard/pengurus/page.tsx` | **68** | Ringkasan pengurus |
| `types/tagihan-simpanan.ts` | **66** | `saldo_sebelum` ditambah; `no_rekening_simpanan`/`total_penarikan`/`waktu` dihapus |
| `app/dashboard/individu/page.tsx` | **44** | Pecah jadi `FormIndividuContent` + `Suspense` |
| `app/dashboard/pengurus/anggota/page.tsx` | **40** | Badge + aksi peran |
| `app/dashboard/pengurus/_components/PengurusStates.tsx` | **29** | State shell |
| `app/dashboard/pengurus/pendaftaran/page.tsx` | **26** | Rapikan |
| `types/pendaftaran.ts` | **20** | Sinkron kontrak |
| `app/dashboard/pengurus/_config/nav.ts` | **12** | Item nav `simpanan` |
| `app/dashboard/pengurus/_utils/format.ts` | **+11** | Helper format |
| `app/dashboard/pengurus/pendaftaran/[id]/page.tsx` | **125** | Identitas tanpa masking |
| `types/auth.ts` | **9** | Field sesi |
| `app/dashboard/anggota/tagihan-simpanan/page.tsx` | **5** | Teruskan identitas sesi |
| `app/dashboard/anggota/_components/OverviewAnggotaView.tsx` | **2** | `no_rekening_simpanan` → `no_anggota` |
| `package.json` | **3** | `pnpm test` |
| `app/dashboard/pengurus/pendaftaran/pengaturan/page.tsx` | **−577 (dihapus)** | Menu "Pengaturan Pendaftaran" dihapus |

**Total:** ~8.911 baris baru + ~3.724 baris perubahan = **±12.600 baris** disentuh.

### 4.3 Yang belum masuk git

Seluruh pekerjaan di atas masih **uncommitted**. Status working tree:
- `M` / `MM` pada 22 file (beberapa sudah ada di index dari pekerjaan sebelumnya)
- `D` pada 1 file (halaman pengaturan pendaftaran)
- `??` pada 39 file baru
- Branch: `feat/frontend`, HEAD: `83a950a`

---

## 5. Satu kejadian yang perlu dicatat

Saat pemisahan dokumen kontrak, sempat ada kekeliruan arah: penambahan field
`status_pengurus`/`jabatan_aktif` **disisipkan ke `05-pengurus-endpoints.md`**, padahal
file itu sedang dikerjakan tim backend (endpoint #1–#16). Kalau dibiarkan, mereka akan
melihat kontrak berubah di tengah jalan.

Koreksinya:
1. `05-pengurus-endpoints.md` **dikembalikan bersih** (`git diff HEAD` kosong untuk field
   itu — verifikasi: `status_pengurus=False`, `jabatan_aktif=False`).
2. `06-simpanan-endpoints.md` juga **dikembalikan bersih** (tidak ditempeli §G).
3. Dibuat **satu file baru**: `docs/api/07-simpanan-perubahan-endpoint.md` (20.054 byte)
   yang memuat seluruh perubahan/tambahan endpoint, lengkap dengan:
   - klasifikasi 13 endpoint baru per area,
   - satu-satunya endpoint yang berubah (#9) beserta aturan pengawas,
   - jawaban Q1–Q4 dan efeknya ke kontrak,
   - 13 aturan rawan salah implementasi,
   - **urutan implementasi L1–L7** (perubahan #9 ditaruh paling akhir),
   - instruksi merge balik ke `05`/`06` setelah backend selesai.

Prinsipnya: **dokumen yang sedang dipegang orang lain tidak disentuh**; perubahan
dikumpulkan di dokumen aditif sampai aman untuk digabung.

---

## 6. Yang selesai vs yang belum

### Sudah selesai & terverifikasi

| Hal | Bukti |
|---|---|
| 13 endpoint simpanan (S1–S13) | Kontrak + mock, 32 asersi mock PASS |
| 2 endpoint peran (#20/#21) | Kontrak + mock, 7 skenario uji PASS |
| Tipe + client + hook | `tsc --noEmit` bersih |
| Generator tagihan lazy & idempoten | Uji multi-periode + replay idempotency |
| Konfigurasi effective-dated | Riwayat 3→4 baris, periode lama tidak berubah |
| Override nominal per periode (Q1) | `UNIQUE(id_koperasi, periode)`, isolasi tenant teruji |
| Prepayment 12 bulan (D4) | `2028-01` ditolak `400` dengan `batas: "2027-10"` |
| Pokok harus lunas (D5) | `400 NOMINAL_MISMATCH` |
| Idempotency S9 | Replay + `422` + `400 MISSING_IDEMPOTENCY_KEY` |
| Penarikan dicabut (Q4) | Tidak ada `arah`, `total_penarikan`, `SALDO_TIDAK_CUKUP` di kode/UI |
| Konsistensi angka 3 tampilan | Perbandingan per `id_tagihan`, bukan total |
| Unit test | 10/10 (`lib/simpanan/periode.test.mjs`) |
| Build & lint & typecheck | 24 rute, 0 error |

### Belum selesai — semuanya butuh browser

Ini yang jujur masih terbuka, sesuai catatan penutup di `todo.md`:

| # | Item | Kenapa belum |
|---|---|---|
| 1 | Checklist E2E manual **100%** | Langkah interaksi nyata (klik UI, keyboard-only) belum |
| 2 | Menu Pengurus muncul setelah login ulang | Butuh `GET /me/pengurus` + browser |
| 3 | Viewport 390/768/1280 | Analisis kode selesai, pengukuran browser belum |
| 4 | Lighthouse / axe | Butuh browser |
| 5 | `console.error` / hydration warning | Build bersih, tapi DevTools belum diperiksa |
| 6 | `git status` hanya file terencana | 39 file baru + 22 modifikasi belum dirapikan/di-commit |

Karena tidak ada Chrome DevTools MCP maupun Playwright/Puppeteer di environment ini,
semua verifikasi dijalankan lewat **mock server + assertion HTTP** (PowerShell/`node`),
yang menjangkau lapisan API sampai lengkap tapi tidak menjangkau lapisan interaksi.

### Satu perbedaan kontrak yang belum diputuskan

Ditemukan saat T17 dan dicatat di `todo.md`: kode error `PERIODE_TIDAK_BERLAKU` di
**tabel error global bernilai 400** (dipakai mock), sedangkan **prosa S4 menyebut 409**.
UI hanya membaca `code`, jadi tidak terpengaruh — tapi backend perlu memutuskan satu nilai.

---

## 7. Pola kerja yang terlihat dari riwayat

Beberapa hal yang konsisten muncul di `todo.md` dan layak dipertahankan:

1. **Verifikasi pakai angka konkret, bukan "berhasil".** Contoh: "366 baris", "200 `id_tagihan`
   identik", "13.450.000 sama dengan S6", "8 details". Ini membuat klaim bisa diperiksa ulang.
2. **Membedakan "terverifikasi mock" dari "belum diuji di browser".** Hampir setiap task
   menutup dengan catatan itu secara eksplisit — tidak ada klaim berlebihan.
3. **Fungsi keputusan dipisah jadi fungsi murni.** `lib/simpanan/periode.ts` tanpa React/fetch
   → satu-satunya alasan 10 unit test bisa jalan.
4. **Isolasi tenant diuji di setiap fase.** Koperasi 4 dipakai konsisten sebagai kontrol negatif.
5. **Menolak menebak.** Bila backend tidak mengirim field, UI tidak dirender — bukan
   menyimpulkan dari data lain (T18 acceptance criteria).

---

## 8. Ringkasan satu paragraf

Fitur Simpanan & Tagihan dibangun dari nol di atas kontrak API baru: **13 endpoint** (S1–S13)
plus **2 endpoint peran** (#20/#21), dengan **39 file baru (±8.900 baris)** dan **22 file
diubah (+3.724/−1.369 baris)** — total sekitar **12.600 baris** disentuh, semuanya masih
uncommitted di branch `feat/frontend`. Pekerjaan menempuh 5 fase: fondasi kontrak & mock,
tampilan tagihan (tabel + matriks buku arisan), pencatatan transaksi dengan month picker
hold-drag dan idempotency, konfigurasi nominal effective-dated dengan override per periode,
lalu konsolidasi data dashboard anggota dan QA. Sepanjang jalan empat open question dijawab
dan mengubah bentuk kontrak — terutama Q1 (override seragam per periode) dan Q4 (penarikan
sukarela ditunda, dicabut dari kontrak, mock, dan UI). Arah fase 4 juga bergeser dari
"dialog Jadikan/Cabut Pengurus" menjadi "dropdown Peran" yang mengakhiri seluruh jabatan
aktif. Semua verifikasi yang bisa dilakukan lewat mock server sudah lulus
(**32 asersi mock + 10 unit test + build 24 rute + lint bersih**); yang tersisa hanya
verifikasi browser (viewport, Lighthouse/axe, menu setelah login ulang) yang tidak bisa
dijangkau di environment ini.

---

## 9. Hasil frontend yang dikeluarkan

Bagian ini memuat **output nyata** dari kode yang dibangun: rute yang terdaftar, pohon file,
hasil unit test, dan antarmuka publik modul inti. Semuanya direproduksi langsung dari
working tree, bukan disusun ulang dari ingatan.

### 9.1 Rute yang dihasilkan `pnpm build`

```
✓ Compiled successfully in 1583ms
  Running TypeScript ...      Finished TypeScript in 2.9s
  Generating static pages using 15 workers (24/24) in 1029ms
```

| Route | Status | Sumber |
|---|---|---|
| `/dashboard/pengurus/simpanan` | ○ Static | **Baru** — T5, halaman Tagihan (default) |
| `/dashboard/pengurus/simpanan/transaksi` | ○ Static | **Baru** — T5/T10–T15 |
| `/dashboard/pengurus/simpanan/pengaturan` | ○ Static | **Baru** — T5/T16–T17 |
| `/dashboard/anggota/tagihan-simpanan` | ○ Static | Diubah — T20 (alih ke S8/S10) |
| `/dashboard/pengurus/anggota` | ○ Static | Diubah — T18 badge peran |
| `/dashboard/pengurus/anggota/[id]` | ƒ Dynamic | Diubah — T19 dropdown Peran |
| `/dashboard/pengurus/pendaftaran` | ○ Static | Diubah — rapikan |
| `/dashboard/pengurus/pendaftaran/[id]` | ƒ Dynamic | Diubah — identitas tanpa masking |
| *(+ 16 rute lain tidak berubah)* | | |

Tiga rute simpanan semuanya **Static (○)** — konsekuensi dari pilihan arsitektur: seluruh
keputusan periode/bulan dipindah ke `lib/simpanan/periode.ts` yang memakai waktu Jakarta
saat *request*, bukan saat render, sehingga halaman tidak perlu dirender ulang di server.
Ini juga alasan nama bulan tidak dicetak di kartu ringkasan (dicatat di T6).

**Catatan:** `pendaftaran/pengaturan` sekarang **tidak ada** di daftar rute — halaman itu
dihapus (`−577` baris), sesuai keputusan "Pengaturan Pendaftaran" yang dihapus karena
syarat pendaftaran bersifat statis.

### 9.2 Pohon file area Simpanan

27 file di `app/dashboard/pengurus/simpanan/` (8.911 B dan seterusnya):

```
simpanan/
├── page.tsx                          9.579 B   Halaman Tagihan (default)
├── pengaturan/page.tsx               6.484 B   Halaman Konfigurasi Nominal
├── transaksi/page.tsx                7.949 B   Halaman Catat Transaksi
│
├── _config/
│   └── simpanan.ts                   1.366 B   Definisi 3 tab + adalahTabAktif()
│
├── _hooks/                                    Loading, error, reload, guard unmount
│   ├── useKonfigurasi.ts             7.613 B
│   ├── useSimpananAnggota.ts         2.608 B
│   ├── useTagihan.ts                 6.215 B
│   └── useTransaksi.ts               6.799 B
│
├── _utils/
│   └── konflik.ts                    1.889 B   Parser defensif details/konflik
│
└── _components/                               18 komponen
    ├── CatatTransaksiPanel.tsx      31.901 B   ◄ terbesar — form utama
    ├── PemilihPeriode.tsx           18.964 B   ◄ month picker + hold-drag
    ├── TagihanTable.tsx             18.076 B   Tabel + filter + pagination
    ├── KonfigurasiSimpananForm.tsx  17.894 B   Form nominal + riwayat
    ├── BukuArisanMatrix.tsx         16.337 B   Matriks anggota × 12 bulan
    ├── OverrideNominalPanel.tsx     14.196 B   Override per periode (Q1)
    ├── DetailTagihanDialog.tsx      13.348 B   Detail + riwayat pembayaran
    ├── TransaksiTable.tsx           13.139 B   Riwayat transaksi
    ├── DetailTransaksiDialog.tsx    11.584 B   Detail + alokasi (bukti)
    ├── PemilihAnggota.tsx            8.893 B   Combobox anggota
    ├── RingkasanTagihan.tsx          6.406 B   4 kartu ringkasan (S6)
    ├── KonfirmasiKonfigurasiDialog   6.373 B   Konfirmasi dari S13
    ├── RiwayatKonfigurasiTable.tsx   4.259 B   "nilai lama → baru"
    ├── DampakKonfigurasiRingkas.tsx  2.492 B   Angka dampak
    ├── KonflikTerbayarList.tsx       2.405 B   Daftar tagihan penghalang
    ├── SimpananPageShell.tsx         1.992 B   Guard sesi + tab bersama
    ├── SimpananTabs.tsx              1.538 B   Tab bar
    └── StatusTagihanBadge.tsx        1.363 B   Badge 4 status
```

Modul pendukung di luar area itu:

```
lib/simpanan.ts                    19.852 B   Client API (13 endpoint) + helper periode
lib/simpanan/periode.ts             9.003 B   Fungsi murni — inti logika pemilihan bulan
lib/simpanan/periode.test.mjs       6.063 B   Unit test (10 kasus)
types/simpanan.ts                  13.379 B   Tipe frontend + nominalBerlaku()
```

### 9.3 Antarmuka publik modul inti

Dua modul ini yang menanggung sebagian besar keputusan. Daftar ekspornya memperlihatkan
pembagian tanggung jawabnya:

**`lib/simpanan/periode.ts`** — tanpa React, tanpa `fetch`; 100% fungsi murni
```ts
export type AlasanTidakDipilih = ...
export const LABEL_ALASAN: Record<AlasanTidakDipilih, string>

// Aritmetika periode (string YYYY-MM, bukan Date)
export function tambahBulan(periode: string, jumlah: number): string
export function selisihBulan(a: string, b: string): number
export function rentangPeriode(dari: string, sampai: string): string[]
export const periodeMaksPrepayment = (bulanBerjalan: string): string
export const bulanDariTanggal = (tanggal: string): string
export const adalahPeriode = (periode: string): boolean
export function tanggalHariIni(sekarang?: Date): string      // terkunci Asia/Jakarta

// Keputusan UI
export function bangunBulanPilihan(input: InputBulanPilihan): BulanPilihan[]
export function kelompokkanPerTahun(...): TahunBulan[]
export function totalTerpilih(...): number
export function pilihSemuaTunggakan(...): string[]
export function sisaSetelahBayar(...): number
export function keAlokasi(...): AlokasiRequest[]
```

Inilah yang membuat `pnpm test` bisa ada sama sekali — komponen React tidak bisa diuji
dengan `node --test`, tapi modul murni ini bisa.

**`lib/simpanan.ts`** — satu fungsi per endpoint, plus helper tampilan
```ts
// 13 endpoint, satu fungsi masing-masing
fetchKonfigurasiSimpanan   simpanKonfigurasiSimpanan   pratinjauKonfigurasiSimpanan
fetchNominalPeriode        simpanNominalPeriode
fetchTagihan               fetchRingkasanTagihan       fetchMatriksTagihan
generateTagihan            fetchSimpananAnggota
catatTransaksi             fetchRiwayatTransaksi       fetchDetailTransaksi

// Helper tampilan & periode
labelPeriode  labelPeriodeSingkat  formatNominalRingkas
tambahBulan   tanggalHariIniJakarta  periodeHariIniJakarta
daftarPeriode  periodeMaksPrepayment  dalamBatasPrepayment
buatIdempotencyKey

// 13 normalizer respons → tipe view model (keHasil*)
```

Pola `keHasil*` inilah yang membuat komponen tidak pernah menyentuh bentuk mentah respons
API: setiap respons kontrak dipetakan sekali di sini, lalu komponen hanya melihat tipe view
model. Ini yang dimaksud "API-shaped UI" di `plan.md` §5 — mengganti base URL ke backend
asli tidak menyentuh komponen.

### 9.4 Hasil unit test

```
$ pnpm test
✔ tambahBulan melewati batas tahun ke dua arah                      (1.2432ms)
✔ batas prepayment = bulan berjalan + 11 (12 periode)               (0.3039ms)
✔ rentangPeriode inklusif dan tahan urutan terbalik                 (1.0912ms)
✔ bangunBulanPilihan memetakan lunas, tunggakan, depan, dan batas  (13.5576ms)
✔ bulan tanpa nominal tidak bisa dipilih walau di dalam jendela     (0.4382ms)
✔ pilihSemuaTunggakan hanya mengambil outstanding yang valid        (0.6336ms)
✔ totalTerpilih menjumlahkan nominal valid dan tidak pernah negatif (0.2813ms)
✔ sisaSetelahBayar menghitung pembayaran sebagian dengan benar      (0.3071ms)
✔ keAlokasi mengurutkan, menyaring periode tidak valid, membulatkan (0.3286ms)
✔ tanggalHariIni memakai zona Asia/Jakarta                         (11.7527ms)

ℹ tests 10    ℹ pass 10    ℹ fail 0    ℹ duration_ms 209.9526
```

Nama tesnya sendiri sudah jadi dokumentasi perilaku: batas 12 periode, urutan rentang
terbalik, bulan tanpa nominal, pembayaran sebagian, dan zona waktu Jakarta.

### 9.5 Hasil lint & typecheck

```
$ npx tsc --noEmit
(bersih — tanpa output)

$ npx eslint .
app/(auth)/login/page.tsx         71:14  warning  'err' is defined but never used
app/(auth)/register/page.tsx       6:15  warning  'RegisterApiResponse' is defined but never used
app/(auth)/verify-email/page.tsx   6:15  warning  'VerifyEmailApiResponse' is defined but never used

✖ 3 problems (0 errors, 3 warnings)
```

Ketiga warning berada di halaman **auth** — di luar scope fitur ini dan sudah ada sebelum
pekerjaan dimulai. Tidak ada error di `app/dashboard`, `lib`, maupun `types`.

### 9.6 Potongan konfigurasi yang menjelaskan keputusan

**Sub-route, bukan tab berstate** (`_config/simpanan.ts`) — alasannya tertulis di komentar kode:

```ts
/**
 * Ketiga bagiannya adalah **sub-route**, bukan tab yang menyimpan state, agar
 * setiap bagian bisa di-deep-link dan di-bookmark (mis. pengaturan nominal
 * dikirim ke pengurus lain lewat tautan langsung).
 */

/**
 * Tab "Tagihan" memakai path dasar, sehingga **harus** dicocokkan persis —
 * kalau memakai `startsWith`, tab itu akan selalu aktif di semua sub-route.
 */
export function adalahTabAktif(pathname: string, tab: SimpananTab): boolean {
  if (tab.href === SIMPANAN_BASE) return pathname === SIMPANAN_BASE;
  return pathname === tab.href || pathname.startsWith(`${tab.href}/`);
}
```

Fungsi kecil ini menangani bug yang mudah lolos: kalau tab "Tagihan" memakai
`startsWith`, ia akan menyala di `/simpanan/transaksi` juga.

**Item nav pengurus** (`_config/nav.ts`):
```ts
{
  id: "simpanan",
  label: "Simpanan & Tagihan",
  href: "/dashboard/pengurus/simpanan",
  badge: null,
},
```

### 9.7 Tangkapan layar UI

Folder `docs/api/img/` sudah dibuat untuk aset ini. Tangkapan layar **belum ada** di repo
(diperiksa: tidak ada satu pun `.png`/`.jpg` di luar `node_modules`) — jadi tabel di bawah
masih menunggu gambar. Gambar tidak diblokir `.gitignore`, jadi bisa di-commit langsung.

#### Cara mereproduksi (agar gambar bisa diverifikasi ulang)

```powershell
# 1. Mock server — data contoh terisi (bukan 0/0, supaya tabel & matriks tidak kosong)
cd clients/web
$env:SKENARIO_SIMPANAN = "terisi"
node mock/mock-api.mjs            # http://localhost:8787

# 2. Frontend (terminal kedua)
pnpm dev                           # http://localhost:3000
```

Login memakai akun pengurus di koperasi 3 (mock menyediakan identitas sesi). Pilih tahun
berjalan yang punya data: **2026**.

#### Daftar tangkapan layar

| # | Halaman | URL | Yang perlu terlihat |
|---|---|---|---|
| 1 | Tagihan (tabel) | `/dashboard/pengurus/simpanan` | 4 kartu ringkasan + tabel + filter + pagination |
| 2 | Tagihan — matriks | `/dashboard/pengurus/simpanan` → toggle `Matriks` | Grid anggota × 12 bulan + legend warna |
| 3 | Dialog detail tagihan | klik baris tabel (1) | Rincian nominal/terbayar/sisa + riwayat pembayaran |
| 4 | Catat Transaksi — Wajib | `/dashboard/pengurus/simpanan/transaksi` | Combobox anggota + month picker 12 bulan |
| 5 | Catat Transaksi — bulan terpilih | idem, setelah pilih beberapa bulan | Preview rentang drag + footer total |
| 6 | Catat Transaksi — Sukarela | idem, pilih jenis `Sukarela` | Nominal bebas + saldo sesudah, **tanpa** kontrol arah |
| 7 | Riwayat transaksi | scroll bawah `/simpanan/transaksi` | Tabel riwayat + filter tanggal |
| 8 | Dialog detail transaksi | klik baris riwayat | Alokasi per bulan + `no_referensi` + `dicatat_oleh` |
| 9 | Konfigurasi nominal | `/dashboard/pengurus/simpanan/pengaturan` | Form + riwayat effective-dated |
| 10 | Override per periode | scroll bawah `/simpanan/pengaturan` | Tabel override + selisih `+`/`−` |
| 11 | Konflik `terbayar` | form override → nominal kecil (mis. `1.000`) | Daftar tagihan penghalang |
| 12 | Buku Anggota | `/dashboard/pengurus/anggota` | Kolom peran + badge |
| 13 | Dropdown Peran | klik nama anggota → seksi Data Keanggotaan | Dropdown peran + warning box |
| 14 | Dashboard anggota | `/dashboard/anggota/tagihan-simpanan` | Tab Tagihan + Sukarela, **tanpa** aksi tarik |
| 15 | Empty state nominal 0 | jalankan **tanpa** `SKENARIO_SIMPANAN` | "Nominal simpanan belum diatur" + tautan Konfigurasi |

#### Tangkapan layar responsif (T21)

| # | Viewport | Halaman | Yang dibuktikan |
|---|---|---|---|
| 16 | 390px | `/simpanan` (matriks) | `overflow-x-auto` — grid scroll, layout tidak pecah |
| 17 | 390px | `/simpanan/transaksi` | Satu kolom, grid bulan scroll horizontal |
| 18 | 768px | `/simpanan` | Tabel tablet |
| 19 | 1280px | `/simpanan` | Desktop penuh |

#### Sisipan gambar

Gambar letakkan di `docs/api/img/` dengan nama sesuai tabel di atas, lalu ganti baris
placeholder berikut:

```markdown
![Tagihan — tabel + kartu ringkasan](img/simpanan-tagihan-tabel.png)
![Tagihan — matriks buku arisan](img/simpanan-tagihan-matriks.png)
![Dialog detail tagihan](img/simpanan-detail-tagihan.png)
![Catat Transaksi — Wajib](img/simpanan-transaksi-wajib.png)
![Catat Transaksi — rentang terpilih](img/simpanan-transaksi-rentang.png)
![Catat Transaksi — Sukarela tanpa penarikan](img/simpanan-transaksi-sukarela.png)
![Riwayat transaksi](img/simpanan-riwayat.png)
![Dialog detail transaksi + alokasi](img/simpanan-detail-transaksi.png)
![Konfigurasi nominal + riwayat](img/simpanan-konfigurasi.png)
![Override nominal per periode](img/simpanan-override.png)
![Konflik terbayar](img/simpanan-konflik.png)
![Buku Anggota + badge peran](img/anggota-daftar.png)
![Dropdown Peran](img/anggota-dropdown-peran.png)
![Dashboard anggota — tagihan & sukarela](img/anggota-tagihan-simpanan.png)
![Empty state nominal 0](img/simpanan-empty-nominal.png)
![390px — matriks](img/responsive-390-matriks.png)
![390px — form transaksi](img/responsive-390-transaksi.png)
![768px](img/responsive-768.png)
![1280px](img/responsive-1280.png)
```

Saat gambar-gambar ini masuk, **butir Checkpoint 4** ("menu Pengurus muncul setelah login
ulang") dan **butir T21** ("cek 390/768/1280") di `todo.md` bisa ikut ditutup dengan bukti
visual, bukan lagi catatan "butuh browser".

### 9.8 Yang **tidak** bisa saya keluarkan, dan kenapa

| Artefak | Alasan |
|---|---|
| Tangkapan layar UI | Tidak ada Chrome DevTools MCP, Playwright, maupun Puppeteer terpasang di environment ini (diperiksa: `node_modules` bersih dari ketiganya) — lihat §9.7 untuk cara melengkapinya |
| Ukuran bundle per route | Next.js **16.3.5** dengan Turbopack tidak mencetak kolom Size/First Load JS seperti versi lama — output build hanya daftar rute (lihat §9.1) |
| Hasil Lighthouse / axe | Butuh browser sungguhan |
| Rekaman interaksi keyboard-only | Butuh browser |

Ketiganya sudah tercatat sebagai belum selesai di §6, bukan diklaim lulus.
