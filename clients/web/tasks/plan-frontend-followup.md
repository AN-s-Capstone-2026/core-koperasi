# Implementation Plan: Frontend Follow-up Lintas Modul

## 1. Tujuan

Menyelesaikan perbaikan frontend yang sudah disepakati untuk Simpanan, Dana Koperasi, Unit Usaha, Buku Kas, dan SHU tanpa menunggu implementasi backend Go atau migrasi database.

Rencana ini adalah lapisan koordinasi di atas backlog aktif berikut dan tidak menggantikannya:

- `tasks/plan.md` / `tasks/todo.md` — Simpanan;
- `tasks/plan-unit-usaha.md` / `tasks/todo-unit-usaha.md` — Unit Usaha dan Dana;
- `tasks/plan-retail.md` / `tasks/todo-retail.md` — operasional Toko;
- `tasks/plan-shu.md` / `tasks/todo-shu.md` — informasi dasar SHU.

Task eksekusi rinci berada di [`todo-frontend-followup.md`](todo-frontend-followup.md).

## 2. Batasan

### Termasuk

- `clients/web` (mock API, tipe TypeScript, client/helper, hooks, komponen, dan tests);
- dokumen kontrak API yang dikonsumsi frontend;
- perbaikan UX kecil yang telah teridentifikasi;
- katalog lima jenis utama unit usaha;
- modul/kapabilitas aktif yang terpisah dari jenis utama;
- satu unit usaha dengan banyak pengelola;
- role template dan hak akses efektif per pengelola/unit;
- pembayaran sebagian Simpanan Wajib dengan progressive disclosure.

### Tidak termasuk

- handler/repository Go;
- perubahan atau migrasi database;
- enforcement authorization server-side;
- CRUD layanan dan `akses_layanan` lengkap;
- permission override individual yang granular;
- implementasi operasional penuh Simpan Pinjam, Pemasaran, Produksi/Pengolahan, dan Jasa;
- formula atau agregasi kontribusi SHU lintas jenis usaha.

## 3. Keputusan Kontrak yang Mengikat

### 3.1 Simpanan

- Hitung ulang tagihan memakai `sisa = nominal_efektif_baru - terbayar`.
- `terbayar` tidak pernah diubah oleh konfigurasi atau override.
- Tagihan yang sebelumnya `Lunas` tetap ikut dihitung ulang dan dapat terbuka kembali bila nominal efektif meningkat.
- Bila nominal efektif baru lebih kecil daripada `terbayar`, seluruh mutasi ditolak secara atomik dengan `NOMINAL_DI_BAWAH_TERBAYAR`.
- `nominal_wajib: 0` berarti menghapus override. Pembandingnya adalah nominal efektif dari riwayat setelah override dihapus, bukan angka mentah `0`.
- Simpanan Wajib boleh dibayar sebagian; Simpanan Pokok tetap wajib lunas penuh.

Dokumen lama yang menyatakan “tagihan lunas tidak disentuh” harus direvisi bersama implementasi mock agar kontrak dan perilaku tidak berbeda.

### 3.2 Unit usaha

- `unit_kerja = unit_usaha`; `id_unit_usaha` pada API frontend dipetakan ke `unit_kerja.id_unit_kerja`.
- Jenis utama:
  - `TOKO_BARANG`;
  - `SIMPAN_PINJAM`;
  - `PEMASARAN`;
  - `PRODUKSI_PENGOLAHAN`;
  - `JASA`.
- `jenis_utama` adalah klasifikasi bisnis, sedangkan `modul_aktif` menentukan fitur/menu yang tersedia.
- Satu unit dapat memiliki banyak pengelola; satu pengelola tetap memiliki maksimal satu unit pada kontrak saat ini.
- Role template dipilih lebih dahulu dan menghasilkan permission efektif. UI bukan security boundary.

### 3.3 Layanan

- `layanan` adalah katalog layanan milik unit.
- `akses_layanan` adalah status eligibility/keikutsertaan anggota terhadap layanan.
- Keduanya bukan pengganti `jenis_utama`, `modul_aktif`, atau transaksi operasional.

### 3.4 SHU

- Arah pengurutan harus terlihat dan dapat dibalik dari UI.
- Kontribusi dari Toko, Simpan Pinjam, Pemasaran, Produksi, dan Jasa tetap merupakan sumber terpisah. Rencana ini tidak menjumlahkannya menjadi satu skor.

## 4. Strategi Implementasi

Pekerjaan dibagi menjadi irisan yang dapat diuji dan direview secara mandiri:

1. betulkan kontrak dan mock finansial sebelum mengubah UI;
2. tutup bug UX kecil yang tidak bergantung pada generalisasi kontrak;
3. generalisasi tipe dan mock Unit Usaha sebelum merender UI baru;
4. tambahkan multi-pengelola dan role template setelah kontrak unit stabil;
5. ubah navigasi/detail berdasarkan `modul_aktif`;
6. tambahkan dialog alokasi pembayaran sebagian;
7. lakukan regresi lintas modul dan sinkronisasi dokumentasi.

Setiap irisan harus menjaga kompatibilitas fitur Toko yang sudah ada. Jangan mengubah semua kode sekaligus hanya untuk mengganti nama field.

## 5. Capability Map dan Dependensi

| Irisan | Hasil | Dependensi |
|---|---|---|
| F1 — Override Simpanan | Kontrak, mock, copy UI, dan tests sesuai rumus final | Tidak ada |
| F2 — Dana `as_of` | Ringkasan mock mengikuti tanggal yang diminta | Tidak ada |
| F3 — Quick UX fixes | Filter jenis, Buku Kas, encoding, sorting SHU, detail unit | Tidak ada; dapat dikerjakan terpisah |
| F4 — Kontrak Unit Usaha generik | Lima jenis, katalog modul, `modul_aktif`, `pengelola[]` | Baseline Unit Usaha/retail tersedia |
| F5 — Tim dan role mock | Banyak pengelola dan role template per unit | F4 |
| F6 — UI Unit Usaha generik | Form/filter/detail/menu/tim berdasarkan kontrak baru | F4–F5 |
| F7 — Alokasi Simpanan compact | Pembayaran sebagian tanpa memperbesar form utama | F1 |
| F8 — Regression/handoff | Quality gates, browser QA, dan docs konsisten | F1–F7 |

F1, F2, dan subtask F3 boleh berjalan independen. F4–F6 harus berurutan agar tidak membangun UI di atas kontrak sementara.

## 6. Bentuk Kontrak Frontend Target

Nama final dapat mengikuti konvensi file saat implementasi, tetapi semantiknya harus setara dengan bentuk berikut:

```ts
type JenisUnitUsahaKode =
  | "TOKO_BARANG"
  | "SIMPAN_PINJAM"
  | "PEMASARAN"
  | "PRODUKSI_PENGOLAHAN"
  | "JASA";

type ModulUnitUsahaKode =
  | "BUKU_KAS"
  | "TIM_PENGELOLA"
  | "LAPORAN"
  | "KATALOG_BARANG"
  | "PEMBELIAN"
  | "PENJUALAN"
  | "INVENTARIS"
  | "HARGA_ANGGOTA"
  | "PRODUK_SIMPANAN"
  | "PINJAMAN"
  | "ANALISIS_PINJAMAN"
  | "ANGSURAN"
  | "PENAGIHAN"
  | "PENERIMAAN_HASIL"
  | "GRADING"
  | "PACKAGING"
  | "OFFTAKER"
  | "DISTRIBUSI_HASIL"
  | "BAHAN_BAKU"
  | "BATCH_PRODUKSI"
  | "HASIL_PRODUKSI"
  | "QUALITY_CONTROL"
  | "ASET_PRODUKSI"
  | "KATALOG_LAYANAN"
  | "BOOKING"
  | "PENYEWAAN_ASET"
  | "PPOB"
  | "PEMELIHARAAN";

interface JenisUnitUsaha {
  kode: JenisUnitUsahaKode;
  nama: string;
  deskripsi: string;
  modul_default: ModulUnitUsahaKode[];
  status: "Aktif" | "Nonaktif";
}

interface PengelolaUnit {
  id_pengelola: number;
  nip: string;
  nama: string;
  posisi_fungsional: string;
  role_unit: string;
  permissions_efektif: string[];
  status: "Aktif" | "Nonaktif" | "Cuti";
}

interface UnitUsaha {
  id_unit_usaha: number;
  nama_unit: string;
  jenis_utama: JenisUnitUsahaKode;
  modul_aktif: ModulUnitUsahaKode[];
  pengelola: PengelolaUnit[];
}
```

Aturan kompatibilitas:

- endpoint boleh tetap menggunakan istilah `unit-usaha`;
- jangan membuat entity kedua yang terpisah dari `unit_kerja`;
- adapter sementara untuk data seed lama boleh digunakan dalam satu boundary, tetapi komponen baru tidak boleh terus bergantung pada `jenis: string` atau `pengelola` tunggal;
- menu Toko/retail harus muncul karena modul aktif, bukan karena perbandingan string nama jenis.

## 7. UX Target

### 7.1 Pembayaran sebagian

Form utama hanya menampilkan nominal, ringkasan alokasi otomatis, dan aksi `Ubah alokasi`. Detail per bulan dibuka di dialog agar ruang utama tetap ringkas. Alokasi otomatis memprioritaskan tunggakan tertua.

Dialog wajib:

- menampilkan setiap periode, sisa, dan nominal alokasi;
- mencegah alokasi negatif, kosong, duplikat, atau melebihi sisa;
- menjaga total alokasi sama dengan nominal transaksi;
- mendukung keyboard, Escape, fokus terperangkap, dan pengembalian fokus;
- menggunakan layout mobile hampir layar penuh tanpa tabel lebar minimum sebagai satu-satunya cara interaksi.

### 7.2 Tim pengelola

Detail unit menampilkan daftar anggota tim, role, status, dan ringkasan permission efektif. Aksi utama adalah `Tambah Pengelola` dan `Ubah Role`; perpindahan pengelola ke unit lain memerlukan konfirmasi.

Versi awal memakai role template. Checkbox permission individual tidak menjadi syarat penyelesaian fase ini.

### 7.3 Modul unit

Form pembuatan unit memilih `jenis_utama` dan mengisi `modul_aktif` dari preset. Pengurus dapat meninjau pilihan modul, tetapi UI harus membedakan modul yang benar-benar sudah memiliki layar dari modul yang baru tercatat di kontrak. Modul tanpa implementasi tidak boleh menghasilkan tautan rusak.

## 8. Testing dan Quality Gates

### Tests wajib

- regression tests untuk override Simpanan, termasuk tagihan sebelumnya lunas dan penghapusan override;
- focused mock tests Dana untuk beberapa nilai `as_of`;
- tests katalog jenis/modul, filter, tenant isolation, dan kompatibilitas Toko;
- tests multi-pengelola yang membuktikan assignment tidak melepas pengelola lain;
- tests role template dan permission efektif per unit;
- tests helper alokasi otomatis/manual pembayaran sebagian;
- tests arah sorting SHU bila logika sorting berada pada helper.

### Perintah verifikasi dari `clients/web`

```powershell
pnpm test
pnpm lint
pnpm exec tsc --noEmit
pnpm build
node --check mock/mock-api.mjs
powershell -ExecutionPolicy Bypass -File tasks/test-unit-usaha.ps1
powershell -ExecutionPolicy Bypass -File tasks/test-retail.ps1
```

Focused PowerShell scripts dijalankan ketika mock server aktif sesuai instruksi script. Jika perubahan Simpanan belum memiliki script kontrak terpisah, tambahkan test Node terfokus atau script kecil sebagai bagian F1, bukan verifikasi manual saja.

### Browser QA

- ukuran 320px, 768px, 1024px, dan 1440px;
- alur keyboard dan fokus dialog;
- state loading, empty, filtered-empty, error, forbidden, dan not-found;
- pergantian koperasi tidak menampilkan data tenant sebelumnya;
- tidak ada console error atau request tak terduga.

## 9. Risiko dan Mitigasi

| Risiko | Mitigasi |
|---|---|
| Mock besar menimbulkan regresi lintas fitur | Tambahkan test sebelum perubahan perilaku dan kerjakan satu irisan per commit |
| Penggantian `jenis` mematahkan retail | Sediakan normalisasi pada boundary dan migrasikan consumer secara bertahap |
| Modul katalog dianggap sudah tersedia | Bedakan katalog/aktif dari route yang benar-benar implemented; jangan render dead link |
| UI role dianggap authorization | Tampilkan permission efektif untuk UX, tetapi dokumentasikan bahwa backend wajib enforce unit scope |
| Data seed lama hanya punya satu pengelola | Normalisasikan menjadi array dan tambah fixture dua pengelola pada satu unit |
| Perubahan override mengubah status historis | Lindungi `terbayar`, gunakan transaksi atomik mock, dan uji seluruh cabang status |
| Plan lintas modul bertabrakan dengan backlog aktif | Gunakan file follow-up ini sebagai urutan koordinasi dan tautkan task asal tanpa menulis ulang histori |

## 10. Definition of Done

- Semua task di `todo-frontend-followup.md` selesai dan buktinya dicatat.
- Docs Simpanan tidak lagi menyatakan tagihan lunas selalu dikecualikan dari hitung ulang.
- Mock dan UI memakai rumus override final.
- Dana mock menghormati `as_of`.
- Unit Usaha memakai jenis utama, modul aktif, dan banyak pengelola.
- Pengurus dapat menetapkan role template per pengelola/unit di mock UI.
- Pembayaran sebagian Wajib dapat diatur melalui UI compact.
- Quick UX fixes terverifikasi.
- Seluruh quality gate lulus.
- Tidak ada file Go atau database yang diubah.
- CRUD layanan lengkap dan perluasan SHU lintas jenis tetap ditandai deferred, bukan diam-diam diimplementasikan.
