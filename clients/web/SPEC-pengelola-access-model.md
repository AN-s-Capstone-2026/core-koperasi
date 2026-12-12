# Spec: Pengelola Access Model

Module ID: `pengelola-access-model`
Capability map: [`SPEC-MAP-pengelola-access.md`](SPEC-MAP-pengelola-access.md)
Depends on: —

## Assumptions

1. Mock API tetap menjadi executable contract selama backend belum menyediakan endpoint baru.
2. Satu Pengelola memiliki tepat nol atau satu assignment unit aktif; satu unit dapat memiliki banyak Pengelola.
3. Setiap Pengelola memiliki tepat satu template akses aktif dalam assignment-nya.
4. Permission efektif berasal dari template; override permission per Pengelola tidak didukung pada versi ini.
5. Template khusus dapat dipakai ulang oleh semua unit dalam satu koperasi, tetapi tidak dapat dipakai koperasi lain.
6. Menghapus template khusus yang masih dipakai harus ditolak, bukan memindahkan assignment secara diam-diam.
7. Permission reversal dan export tersedia dalam katalog agar model lengkap, tetapi tidak diberikan kepada dua template sistem.

## Objective

Menyediakan satu model akses frontend yang stabil untuk:

- dua template sistem yang tidak dapat diubah/dihapus: **Petugas Operasional** dan **Administrasi Unit**;
- template khusus yang dibuat Pengurus dan hanya berlaku dalam satu koperasi;
- permission granular berbentuk `resource.action`;
- respons konteks Pengelola yang membawa unit assignment, template, dan permission efektif;
- mock API serta dokumentasi endpoint yang memungkinkan modul pengaturan Pengurus dan workspace Pengelola dikembangkan terhadap kontrak yang sama.

Keberhasilan modul ini diukur dari konsistensi kode permission, sifat immutable template sistem, isolasi koperasi, serta kemampuan dua modul konsumen untuk menentukan menu dan aksi tanpa meng-hardcode nama role.

## Verified Baseline

- Frontend mengenal role `Pengelola`, tetapi tujuan dashboard-nya masih `null`. [VERIFY: clients/web/types/role.ts:8-16] [VERIFY: clients/web/lib/roles.ts:5-10]
- Penurunan role saat ini tidak menghasilkan role Pengelola. [VERIFY: clients/web/lib/roles.ts:64-90]
- Lima role unit masih didefinisikan langsung dalam komponen penugasan. [VERIFY: clients/web/app/dashboard/pengurus/unit-usaha/[id]/_components/PengelolaAssignmentCard.tsx:6-12]
- Tipe konteks Pengelola saat ini sudah memiliki satu `unit_usaha` dan array `permissions`, tetapi belum membawa identitas template. [VERIFY: clients/web/types/unit-usaha.ts:150-156]
- Dokumen Unit Usaha memakai permission transaksi dan aturan satu unit aktif per Pengelola. [VERIFY: docs/api/07-unit-usaha-endpoints.md:27-38] [VERIFY: docs/api/07-unit-usaha-endpoints.md:153-194]
- Frontend retail yang sudah ada mencakup barang, pembelian, stok, penjualan, Buku Kas, dan pemasok. [VERIFY: clients/web/lib/retail.ts:97-188] [VERIFY: clients/web/lib/retail.ts:202-374]

## Permission Model

### Format dan aturan

- Kode permission memakai lowercase `resource.action`.
- Permission mengevaluasi kemampuan, bukan nama halaman atau nama role.
- Permission `view` tidak menyiratkan permission mutasi.
- Permission `create`, `update`, `reverse`, dan `export` tidak saling menyiratkan.
- Semua permission operasional tetap dibatasi oleh assignment unit pada backend.
- Frontend menggunakan permission untuk menyusun navigasi dan menghilangkan aksi yang tidak tersedia, bukan sebagai pengganti otorisasi backend.

### Katalog permission yang dapat diberikan kepada Pengelola

| Kode | Kemampuan frontend | Scope |
|---|---|---|
| `unit.view` | Melihat identitas unit sendiri | Unit assignment |
| `unit.transaction.view` | Melihat transaksi operasional unit | Unit assignment |
| `unit.transaction.create` | Mencatat pemasukan/pengeluaran unit | Unit assignment |
| `unit.transaction.reverse` | Membalik transaksi unit | Unit assignment |
| `unit.item.view` | Melihat katalog barang | Unit assignment |
| `unit.item.create` | Menambah barang | Unit assignment |
| `unit.item.update` | Mengubah barang/harga aktif | Unit assignment |
| `unit.purchase.view` | Melihat pembelian | Unit assignment |
| `unit.purchase.create` | Mencatat pembelian | Unit assignment |
| `unit.purchase.reverse` | Membalik pembelian | Unit assignment |
| `unit.sale.view` | Melihat penjualan | Unit assignment |
| `unit.sale.create` | Mencatat penjualan | Unit assignment |
| `unit.sale.reverse` | Membalik penjualan | Unit assignment |
| `unit.stock.view` | Melihat saldo dan mutasi stok | Unit assignment |
| `unit.cashbook.view` | Melihat Buku Kas unit | Unit assignment |
| `unit.cashbook.export` | Mengekspor Buku Kas unit | Unit assignment |
| `supplier.view` | Melihat master pemasok koperasi | Koperasi assignment |
| `supplier.create` | Menambah pemasok | Koperasi assignment |
| `supplier.update` | Mengubah/nonaktifkan pemasok | Koperasi assignment |

Permission berikut khusus Pengurus dan tidak boleh muncul sebagai pilihan dalam template Pengelola:

- `unit.manage` — membuat/mengubah/menonaktifkan unit;
- `unit.manager.view` dan `unit.manager.assign` — melihat serta menetapkan Pengelola;
- `access_template.view`, `access_template.create`, `access_template.update`, `access_template.delete` — mengelola template koperasi;
- permission administrasi koperasi, anggota, simpanan, SHU, dan laporan lintas unit.

### Template sistem

| Permission | Petugas Operasional | Administrasi Unit |
|---|:---:|:---:|
| `unit.view` | ✓ | ✓ |
| `unit.transaction.view` | ✓ | ✓ |
| `unit.transaction.create` | ✓ | — |
| `unit.item.view` | ✓ | ✓ |
| `unit.item.create` | — | ✓ |
| `unit.item.update` | — | ✓ |
| `unit.purchase.view` | ✓ | ✓ |
| `unit.purchase.create` | ✓ | ✓ |
| `unit.sale.view` | ✓ | ✓ |
| `unit.sale.create` | ✓ | — |
| `unit.stock.view` | ✓ | ✓ |
| `unit.cashbook.view` | ✓ | ✓ |
| `supplier.view` | — | ✓ |
| `supplier.create` | — | ✓ |
| `supplier.update` | — | ✓ |

Tidak satu pun template sistem memperoleh permission reversal, export, pengaturan unit, pengaturan tim, atau pengaturan template.

Rasional:

- Petugas Operasional berfokus pada pencatatan transaksi yang terjadi dalam aktivitas unit: transaksi umum, pembelian, dan penjualan.
- Administrasi Unit berfokus pada data pendukung, pembelian, pemasok, serta visibilitas operasional untuk menghubungkan unit dengan Pengurus.
- Administrasi Unit tidak otomatis dapat mencatat penjualan/transaksi kas, sedangkan Petugas Operasional tidak otomatis dapat mengubah master barang atau pemasok.

## Data Contracts

```ts
export type PermissionCode =
  | "unit.view"
  | "unit.transaction.view"
  | "unit.transaction.create"
  | "unit.transaction.reverse"
  | "unit.item.view"
  | "unit.item.create"
  | "unit.item.update"
  | "unit.purchase.view"
  | "unit.purchase.create"
  | "unit.purchase.reverse"
  | "unit.sale.view"
  | "unit.sale.create"
  | "unit.sale.reverse"
  | "unit.stock.view"
  | "unit.cashbook.view"
  | "unit.cashbook.export"
  | "supplier.view"
  | "supplier.create"
  | "supplier.update";

export interface PermissionDefinition {
  code: PermissionCode;
  resource: string;
  action: string;
  label: string;
  description: string;
  group: "Unit" | "Transaksi" | "Barang" | "Pembelian" | "Penjualan" | "Stok" | "Buku Kas" | "Pemasok";
}

export interface AccessTemplate {
  id_template: string;
  id_koperasi: number | null;
  code: string;
  name: string;
  description: string | null;
  source: "SYSTEM" | "CUSTOM";
  is_editable: boolean;
  is_deletable: boolean;
  permissions: PermissionCode[];
  assigned_manager_count: number;
  created_at: string;
  updated_at: string;
}

export interface CreateAccessTemplateInput {
  name: string;
  description?: string | null;
  permissions: PermissionCode[];
  duplicate_from?: string;
}

export interface UpdateAccessTemplateInput {
  name?: string;
  description?: string | null;
  permissions?: PermissionCode[];
}

export interface ManagerContext {
  id_pengelola: number;
  id_koperasi: number;
  status: "Aktif" | "Nonaktif" | "Cuti" | "Resign";
  unit_usaha: {
    id_unit_usaha: number;
    nama_unit: string;
    jenis_label: string;
    alamat: string | null;
    status: "Aktif" | "Nonaktif";
    modul_aktif: string[];
  } | null;
  access_template: Pick<AccessTemplate, "id_template" | "code" | "name" | "source"> | null;
  permissions: PermissionCode[];
}
```

`id_template` menggunakan string opaque agar frontend tidak bergantung pada strategi ID backend. `id_koperasi: null` hanya berlaku untuk template sistem global; template khusus selalu membawa ID koperasi pemilik.

## Required API Contract

Kontrak lengkap, contoh JSON, error, dan aturan otorisasi akan ditulis di `docs/api/11-pengelola-access-endpoints.md` pada implementasi modul ini.

| # | Method & path | Tujuan |
|---|---|---|
| A1 | `GET /permissions/pengelola` | Katalog permission yang boleh dimasukkan ke template Pengelola |
| A2 | `GET /koperasi/:idKoperasi/access-templates` | Daftar dua template sistem + template khusus koperasi |
| A3 | `POST /koperasi/:idKoperasi/access-templates` | Membuat template khusus, termasuk duplikasi template sumber |
| A4 | `GET /koperasi/:idKoperasi/access-templates/:idTemplate` | Detail satu template yang terlihat oleh koperasi |
| A5 | `PATCH /koperasi/:idKoperasi/access-templates/:idTemplate` | Mengubah template khusus |
| A6 | `DELETE /koperasi/:idKoperasi/access-templates/:idTemplate` | Menghapus template khusus yang tidak sedang dipakai |
| A7 | `PATCH /koperasi/:idKoperasi/pengelola/:idPengelola/access-template` | Menetapkan template kepada Pengelola tanpa mengubah unitnya |
| A8 | `GET /me/pengelola` | Mengambil konteks unit, template, dan permission efektif Pengelola login |

### Semantik penting

- A1 hanya mengembalikan permission yang assignable kepada Pengelola.
- A2 mengembalikan template sistem lebih dahulu, lalu template khusus dengan urutan nama stabil.
- A3 tidak menyalin hubungan ke Pengelola dari template sumber.
- A5/A6 pada template sistem menghasilkan `403 SYSTEM_TEMPLATE_IMMUTABLE`.
- A6 pada template yang masih dipakai menghasilkan `409 TEMPLATE_IN_USE` beserta `assigned_manager_count`.
- A7 hanya mengganti template; assignment unit tetap utuh.
- A7 menolak template khusus dari koperasi lain dengan `404 ACCESS_TEMPLATE_NOT_FOUND` agar tidak membocorkan tenant.
- A8 tidak menerima `idUnit` dari klien. Unit ditentukan oleh assignment aktif di server.
- Mutasi A3/A5/A6/A7 menerima `Idempotency-Key`; key yang sama dengan payload berbeda ditolak `422 IDEMPOTENCY_KEY_REUSED`.
- Seluruh respons mengikuti format proyek `{ success, data | error }`.

## Tech Stack

- Next.js `16.3.5`
- React `19.2.8`
- TypeScript `^5`
- Tailwind CSS `^4`
- Node test runner untuk helper murni
- Mock HTTP server proyek di `clients/web/mock/mock-api.mjs`

Versi tersebut berasal dari manifest frontend saat ini. [VERIFY: clients/web/package.json:5-25]

## Commands

Jalankan dari `clients/web`:

```powershell
pnpm test
pnpm exec tsc --noEmit
pnpm lint
pnpm build
node --check mock/mock-api.mjs
```

Perintah test, lint, dan build mengikuti script manifest frontend. [VERIFY: clients/web/package.json:5-10]

## Project Structure

```text
clients/web/
├── types/pengelola-access.ts             # kontrak tipe permission/template/context
├── lib/pengelola-access.ts               # API client
├── lib/pengelola-access-helpers.ts       # hasPermission, validasi template, grouping
├── lib/pengelola-access.test.mjs         # unit test helper murni
├── mock/mock-api.mjs                      # executable contract A1–A8
└── SPEC-pengelola-access-model.md

docs/api/
└── 11-pengelola-access-endpoints.md       # kontrak backend yang dibutuhkan frontend
```

## Code Style

Ikuti pola union type dan API response yang sudah dipakai frontend. Contoh yang diharapkan:

```ts
export function hasPermission(
  permissions: readonly PermissionCode[],
  required: PermissionCode,
): boolean {
  return permissions.includes(required);
}

export function canEditTemplate(template: AccessTemplate): boolean {
  return template.source === "CUSTOM" && template.is_editable;
}
```

Aturan tambahan:

- tidak membandingkan nama tampilan template untuk keputusan akses;
- tidak memakai `string[]` bila `PermissionCode[]` dapat digunakan;
- komponen tidak melakukan `fetch` langsung;
- urutan permission di UI mengikuti `PermissionDefinition.group`, bukan urutan respons jaringan;
- permission yang tidak dikenal dipertahankan dalam data mentah untuk observabilitas, tetapi tidak membuka menu atau aksi.

## Testing Strategy

### Unit tests

- `hasPermission` hanya cocok secara eksak;
- grouping permission stabil;
- template sistem selalu dilaporkan immutable;
- validasi template menolak nama kosong, permission duplikat, dan permission tidak dikenal;
- dua template sistem menghasilkan permission matrix yang ditentukan spec.

### Mock contract tests

- A2 mengisolasi template khusus antar-koperasi;
- A3 dapat menduplikasi template sistem tanpa mengubah sumber;
- A5/A6 menolak template sistem;
- A6 menolak template yang masih dipakai;
- A7 mempertahankan unit assignment dan mengganti permission efektif;
- A7 menolak template tenant lain tanpa membocorkan keberadaannya;
- A8 mengembalikan satu unit assignment dan permission efektif yang konsisten dengan template;
- mutasi idempoten dan payload mismatch menghasilkan error terstruktur.

### Static verification

- TypeScript memastikan hanya `PermissionCode` yang dapat dipakai oleh helper dan client;
- lint dan build lulus;
- tidak ada perubahan Go, SQL, migration, atau middleware backend.

## Boundaries

### Always do

- menjaga template sistem immutable;
- mengisolasi template khusus berdasarkan `idKoperasi`;
- memakai permission code, bukan nama role, untuk keputusan menu/aksi;
- mempertahankan unit assignment saat template diganti;
- mendokumentasikan enforcement backend yang diperlukan;
- menyediakan loading, empty, error, dan forbidden semantics untuk konsumen API.

### Ask first

- menambah permission baru di luar katalog spec;
- memberi template sistem permission reversal/export;
- memperbolehkan override per Pengelola;
- mengubah assignment Pengelola menjadi multi-unit;
- mengizinkan penghapusan template yang sedang dipakai;
- menambahkan dependency frontend.

### Never do

- mengimplementasikan backend Go atau migration;
- mengirim seluruh data lintas unit lalu memfilternya di browser;
- menganggap hidden menu sebagai enforcement otorisasi;
- memberi permission administrasi koperasi kepada template Pengelola;
- mengubah atau menghapus template sistem;
- memakai ID unit dari query/path sebagai bukti akses Pengelola.

## Success Criteria

- [ ] Katalog permission assignable terdokumentasi dan direpresentasikan sebagai union type.
- [ ] Dua template sistem memiliki matrix permission persis seperti spec.
- [ ] Template sistem tidak dapat diubah/dihapus tetapi dapat diduplikasi.
- [ ] Template khusus terisolasi per koperasi dan dapat dipakai seluruh unit dalam koperasi tersebut.
- [ ] Assignment satu template kepada Pengelola tidak mengubah assignment unit.
- [ ] `GET /me/pengelola` menyediakan identitas unit, template, dan permission efektif tanpa menerima unit pilihan klien.
- [ ] A1–A8 tersedia pada mock dan terdokumentasi di `docs/api/11-pengelola-access-endpoints.md`.
- [ ] Unit test, typecheck, lint, build, dan syntax check mock lulus.
- [ ] Tidak ada file backend yang diubah.

## Open Questions

Tidak ada pertanyaan yang memblokir modul ini. Permission matrix dua template sistem merupakan keputusan usulan dalam spec ini dan harus dianggap final hanya setelah spec disetujui.
