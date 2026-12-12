# Spec: Pengurus Access Management

Module ID: `pengurus-access-management`
Capability map: [`SPEC-MAP-pengelola-access.md`](SPEC-MAP-pengelola-access.md)
Depends on: [`SPEC-pengelola-access-model.md`](SPEC-pengelola-access-model.md)

## Assumptions

1. Spec `pengelola-access-model` beserta katalog permission dan kontrak A1–A8 telah disetujui.
2. Pengaturan template tingkat koperasi ditempatkan sebagai subhalaman area Unit Usaha, bukan menu utama dashboard Pengurus.
3. Penetapan template kepada Pengelola dilakukan dari detail unit tempat Pengelola tersebut ditugaskan.
4. Perubahan template khusus yang sedang dipakai berlaku kepada seluruh Pengelola pemakainya setelah konfirmasi dampak.
5. Frontend tidak menyediakan override permission individual.
6. Mock API digunakan untuk menguji alur sebelum backend tersedia.

## Objective

Menyediakan antarmuka bagi Pengurus untuk:

- melihat dua template sistem dan template khusus milik koperasi aktif;
- melihat permission setiap template;
- menduplikasi template sistem atau template khusus;
- membuat, mengubah, dan menghapus template khusus;
- melihat jumlah Pengelola yang memakai template;
- menetapkan atau mengganti template seorang Pengelola dari detail Unit Usaha;
- memahami dampak perubahan sebelum menyimpan.

Fitur harus berada di dalam konteks **Unit Usaha** dan tidak menambah item navigasi utama dashboard Pengurus.

## Verified Baseline

- Navigasi Pengurus sudah memiliki item utama `Unit Usaha`. [VERIFY: clients/web/app/dashboard/pengurus/_config/nav.ts:45-50]
- Detail Unit Usaha sudah menampilkan `PengelolaAssignmentCard` di bawah konteks unit tertentu. [VERIFY: clients/web/app/dashboard/pengurus/unit-usaha/[id]/page.tsx:84-87]
- Kartu tersebut saat ini meng-hardcode lima role dan mengirim `role_unit` saat assignment. [VERIFY: clients/web/app/dashboard/pengurus/unit-usaha/[id]/_components/PengelolaAssignmentCard.tsx:6-12] [VERIFY: clients/web/app/dashboard/pengurus/unit-usaha/[id]/_components/PengelolaAssignmentCard.tsx:31-36]
- Informasi Pengelola pada unit sudah memuat role dan jumlah permission efektif. [VERIFY: clients/web/app/dashboard/pengurus/unit-usaha/[id]/_components/PengelolaAssignmentCard.tsx:46-59]
- API client assignment saat ini menggabungkan perubahan unit dan `role_unit` dalam satu request. [VERIFY: clients/web/lib/unit-usaha.ts:193-211]

## Information Architecture

```text
/dashboard/pengurus/unit-usaha
├── direktori unit (existing)
├── /hak-akses
│   ├── daftar template sistem dan khusus
│   ├── detail permission
│   ├── buat/duplikasi template
│   └── ubah/hapus template khusus
└── /:idUnit
    └── Tim Pengelola
        ├── tambah/lepas Pengelola
        └── tetapkan/ganti template akses
```

Halaman direktori Unit Usaha menyediakan navigasi lokal `Daftar Unit | Template Hak Akses`. Item `Unit Usaha` pada sidebar Pengurus tetap menjadi satu-satunya item navigasi utama untuk fitur ini.

## User Flows

### 1. Melihat template

1. Pengurus membuka `Unit Usaha` lalu memilih `Template Hak Akses`.
2. Frontend memuat katalog permission dan daftar template untuk koperasi aktif.
3. Template sistem ditampilkan lebih dahulu dengan badge `Bawaan` dan status terkunci.
4. Template khusus ditampilkan setelahnya dengan badge `Khusus` dan jumlah Pengelola pemakai.
5. Pengurus dapat membuka rincian permission setiap template.

### 2. Membuat atau menduplikasi template

1. Pengurus memilih `Buat template` atau `Duplikasi` pada template sumber.
2. Form berisi nama, deskripsi, dan checklist permission yang dikelompokkan per resource.
3. Pada mode duplikasi, permission sumber disalin tetapi nama harus diisi sebagai nama baru.
4. Ringkasan menampilkan jumlah permission terpilih dan peringatan bahwa template berlaku untuk seluruh koperasi.
5. Setelah sukses, daftar dimuat ulang dan template baru ditandai sebagai `Khusus`.

### 3. Mengubah template khusus

1. Pengurus membuka template khusus.
2. Form menampilkan nama, deskripsi, permission, dan jumlah Pengelola terdampak.
3. Bila template sedang dipakai, konfirmasi menyebut jumlah Pengelola yang permission efektifnya berubah.
4. Setelah sukses, daftar dan detail unit yang memakai template akan mengambil ulang data saat dibuka/reload.

### 4. Menghapus template khusus

1. Tombol hapus hanya muncul untuk template `CUSTOM` yang `is_deletable`.
2. Pengurus harus mengonfirmasi nama template.
3. Bila template masih dipakai, frontend menampilkan `TEMPLATE_IN_USE` dan mengarahkan Pengurus untuk mengganti assignment terlebih dahulu.
4. Frontend tidak menawarkan force delete atau fallback template otomatis.

### 5. Menetapkan template kepada Pengelola

1. Pengurus membuka detail unit dan bagian `Tim Pengelola`.
2. Saat menambah Pengelola, Pengurus memilih satu template akses bersama assignment unit.
3. Untuk Pengelola yang sudah ditugaskan, Pengurus dapat memilih `Ubah hak akses` tanpa memindahkan unit.
4. Dialog menampilkan template lama, template baru, serta perbedaan permission ditambah/dicabut.
5. Setelah konfirmasi, hanya template assignment yang berubah.

## UI Requirements

### Local navigation

- `Daftar Unit` menuju `/dashboard/pengurus/unit-usaha`.
- `Template Hak Akses` menuju `/dashboard/pengurus/unit-usaha/hak-akses`.
- State aktif ditentukan dari pathname dan tersedia pada desktop/mobile.

### Template list

Setiap kartu/baris menampilkan:

- nama dan deskripsi;
- badge `Bawaan` atau `Khusus`;
- jumlah permission;
- jumlah Pengelola pemakai;
- grouped summary singkat;
- aksi `Lihat`, `Duplikasi`, serta `Ubah`/`Hapus` hanya bila diizinkan kontrak.

Template sistem tidak menampilkan kontrol edit/hapus dalam keadaan disabled; kontrol tersebut tidak dirender.

### Template form

- Nama wajib, trim, panjang 3–80 karakter.
- Deskripsi opsional, maksimal 240 karakter.
- Minimal satu permission harus dipilih.
- Permission ditampilkan dalam fieldset per grup dengan `legend` yang jelas.
- Tombol `Pilih semua grup` hanya memengaruhi grup tersebut.
- Reversal dan export diberi label risiko tinggi.
- Permission khusus Pengurus tidak pernah diterima atau ditampilkan sebagai opsi.
- Unsaved changes memunculkan konfirmasi sebelum navigasi keluar.

### Assignment card

- Dropdown lima role hardcoded diganti dengan template yang berasal dari A2.
- Dua template sistem selalu tersedia; template khusus mengikuti koperasi aktif.
- Baris Pengelola menampilkan nama template dan jumlah permission efektif.
- `Lihat hak akses` membuka dialog read-only.
- `Ubah hak akses` membuka diff dan konfirmasi.
- Melepas Pengelola tetap merupakan aksi terpisah dari mengganti template.

## Component and State Boundaries

```text
app/dashboard/pengurus/unit-usaha/
├── _components/UnitUsahaTabs.tsx
├── hak-akses/page.tsx
├── hak-akses/_components/AccessTemplateList.tsx
├── hak-akses/_components/AccessTemplateFormDialog.tsx
├── hak-akses/_components/AccessTemplateDetailDialog.tsx
├── hak-akses/_components/DeleteTemplateDialog.tsx
├── hak-akses/_hooks/useAccessTemplates.ts
└── [id]/_components/
    ├── PengelolaAssignmentCard.tsx
    ├── ManagerTemplateDialog.tsx
    └── PermissionDiff.tsx
```

- Hook menangani token, loading, error, reload, dan mutasi.
- Komponen form menerima data/handler melalui props dan tidak melakukan `fetch`.
- Helper diff permission berada pada modul murni agar dapat diuji tanpa React.
- State dialog dibuang setelah ditutup; data dibaca ulang saat dialog berikutnya dibuka.

## API Usage

| UI | Endpoint model |
|---|---|
| Muat katalog | A1 `GET /permissions/pengelola` |
| Muat daftar template | A2 `GET /koperasi/:idKoperasi/access-templates` |
| Buat/duplikasi | A3 `POST /koperasi/:idKoperasi/access-templates` |
| Muat detail | A4 `GET /koperasi/:idKoperasi/access-templates/:idTemplate` |
| Ubah template | A5 `PATCH /koperasi/:idKoperasi/access-templates/:idTemplate` |
| Hapus template | A6 `DELETE /koperasi/:idKoperasi/access-templates/:idTemplate` |
| Ganti template Pengelola | A7 `PATCH /koperasi/:idKoperasi/pengelola/:idPengelola/access-template` |
| Assignment unit awal | Endpoint assignment Unit Usaha existing, direvisi agar menerima `id_template` dan tidak lagi `role_unit` |

Perubahan kontrak assignment harus aditif selama masa transisi mock: response boleh tetap mengirim `role_unit` deprecated, tetapi UI baru hanya membaca `access_template` dan `permissions_efektif`.

## Tech Stack

- Next.js `16.3.5`
- React `19.2.8`
- TypeScript `^5`
- Tailwind CSS `^4`
- API client dan mock dari module `pengelola-access-model`

Versi stack mengikuti manifest frontend. [VERIFY: clients/web/package.json:12-25]

## Commands

Jalankan dari `clients/web`:

```powershell
pnpm test
pnpm exec tsc --noEmit
pnpm lint
pnpm build
```

## Project Structure

Sumber frontend berada di `clients/web/app`, kontrak tipe di `clients/web/types`, client/helper di `clients/web/lib`, dan mock di `clients/web/mock`. Pola ini konsisten dengan fitur Unit Usaha yang ada. [VERIFY: clients/web/app/dashboard/pengurus/unit-usaha/[id]/page.tsx:1-23] [VERIFY: clients/web/lib/unit-usaha.ts:1-16]

## Code Style

```ts
interface PermissionDiffResult {
  added: PermissionCode[];
  removed: PermissionCode[];
  unchanged: PermissionCode[];
}

function diffPermissions(
  current: readonly PermissionCode[],
  next: readonly PermissionCode[],
): PermissionDiffResult {
  const currentSet = new Set(current);
  const nextSet = new Set(next);
  return {
    added: next.filter((code) => !currentSet.has(code)),
    removed: current.filter((code) => !nextSet.has(code)),
    unchanged: current.filter((code) => nextSet.has(code)),
  };
}
```

Gunakan nama Indonesia untuk komponen/teks produk dan nama kontrak Inggris yang sudah ditetapkan pada module provider. Jangan membuat keputusan akses dari label terjemahan.

## Testing Strategy

### Unit

- diff permission menghasilkan `added`, `removed`, dan `unchanged` secara deterministik;
- grouping permission stabil;
- validasi form menolak nama/permission invalid;
- local navigation menentukan tab aktif dengan benar.

### Component behavior

- template sistem tidak menampilkan edit/hapus;
- duplikasi membuka form dengan permission sumber dan identitas baru;
- konfirmasi edit menampilkan jumlah Pengelola terdampak;
- error `TEMPLATE_IN_USE`, `SYSTEM_TEMPLATE_IMMUTABLE`, `FORBIDDEN`, dan `NETWORK_ERROR` memiliki pesan yang dapat ditindaklanjuti;
- fokus dialog dikurung dan kembali ke pemicu;
- semua fieldset/checklist dapat digunakan keyboard.

### Integration with mock

- buat, ubah, duplikasi, dan hapus template khusus;
- template koperasi lain tidak muncul;
- template yang dipakai tidak dapat dihapus;
- ganti template Pengelola mempertahankan `id_unit_usaha`;
- permission efektif pada detail unit berubah setelah assignment;
- perubahan koperasi aktif membuang data template koperasi sebelumnya.

### Static and browser verification

- `pnpm test`, typecheck, lint, dan build lulus;
- viewport 390, 768, 1024, dan 1440 px;
- keyboard-only untuk daftar, form, dialog, dan assignment;
- tidak ada error console atau hydration warning.

## Boundaries

### Always do

- menempatkan fitur di area Unit Usaha;
- menggunakan flag `source`, `is_editable`, dan `is_deletable` dari kontrak;
- menampilkan dampak perubahan permission sebelum mutasi;
- memisahkan assignment unit dari penggantian template;
- memuat ulang data setelah mutasi;
- menjaga isolasi data saat koperasi aktif berubah.

### Ask first

- menambah bulk assignment;
- menambahkan import/export template;
- menambahkan override individual;
- mengubah template sistem;
- memindahkan fitur menjadi menu utama Pengurus;
- menambah dependency UI/form.

### Never do

- meng-hardcode daftar template pada komponen;
- merender kontrol edit/hapus untuk template sistem;
- force delete template yang dipakai;
- memindahkan unit saat hanya mengganti template;
- menampilkan template koperasi lain;
- mengubah backend Go atau database.

## Success Criteria

- [ ] Fitur dapat ditemukan melalui local navigation dalam menu Unit Usaha.
- [ ] Pengurus dapat melihat detail dan menduplikasi semua template yang tersedia.
- [ ] Pengurus dapat membuat, mengubah, dan menghapus template khusus sesuai kontrak.
- [ ] Template sistem tidak menampilkan aksi edit/hapus.
- [ ] Template yang masih dipakai tidak dapat dihapus dan error menjelaskan langkah perbaikan.
- [ ] Pengurus dapat menetapkan template saat menambah Pengelola ke unit.
- [ ] Pengurus dapat mengganti template Pengelola tanpa mengubah unit assignment.
- [ ] Diff permission dan jumlah Pengelola terdampak tampil sebelum konfirmasi.
- [ ] Seluruh alur memakai mock/API client, bukan data hardcoded di komponen.
- [ ] Unit test, typecheck, lint, build, dan pemeriksaan browser lulus.
- [ ] Tidak ada perubahan backend.

## Open Questions

Tidak ada pertanyaan yang memblokir. Bulk assignment, import/export template, dan override individual sengaja berada di luar cakupan.
