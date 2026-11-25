# Spec: Pengelola Workspace

Module ID: `pengelola-workspace`
Capability map: [`SPEC-MAP-pengelola-access.md`](SPEC-MAP-pengelola-access.md)
Depends on: [`SPEC-pengelola-access-model.md`](SPEC-pengelola-access-model.md)

## Assumptions

1. `GET /me/pengelola` mengikuti kontrak `ManagerContext` pada spec model akses.
2. Satu Pengelola hanya memiliki satu unit assignment aktif.
3. Dashboard utama hanya menampilkan identitas unit, bukan ringkasan transaksi atau keuangan.
4. Menu dan aksi operasional berasal dari permission efektif dan modul aktif unit.
5. Halaman operasional yang sudah ada akan diekstrak menjadi workspace presentasional yang dapat dipakai shell Pengurus dan Pengelola; route Pengurus tidak dihapus.
6. UI yang disembunyikan berdasarkan permission tidak menggantikan enforcement backend.
7. Pengelola yang juga Anggota tetap memperoleh role `Anggota` secara terpisah dalam role switcher.

## Objective

Mengaktifkan area `/dashboard/pengelola` agar Pengelola dapat:

- memilih role Pengelola melalui role switcher bila assignment aktif tersedia;
- melihat identitas unit usaha yang ditugaskan pada dashboard utama;
- membuka menu operasional yang diizinkan oleh permission efektif dan modul unit;
- menjalankan aksi yang diizinkan tanpa melihat kontrol lain;
- menerima state yang jelas ketika assignment tidak ada, status tidak aktif, permission dicabut, atau endpoint menolak akses;
- kembali ke role Anggota apabila orang tersebut juga merupakan anggota.

Workspace tidak menyediakan akses ke anggota koperasi, simpanan, SHU, dana koperasi, pengaturan unit, pengaturan tim, atau administrasi internal koperasi.

## Verified Baseline

- Type role frontend sudah mencakup `Pengelola`. [VERIFY: clients/web/types/role.ts:8-16]
- Home Pengelola masih `null`, sehingga role switcher belum dapat menuju dashboard Pengelola. [VERIFY: clients/web/lib/roles.ts:5-10]
- Penurunan role dari `/me` belum menambahkan Pengelola. [VERIFY: clients/web/lib/roles.ts:64-90]
- Hook role saat ini hanya menggabungkan `/me` dengan `/me/pengurus`. [VERIFY: clients/web/app/dashboard/_hooks/useRoleTersedia.ts:10-55]
- Role switcher menonaktifkan role yang tidak memiliki `href`. [VERIFY: clients/web/app/dashboard/_components/RoleSwitcher.tsx:55-61] [VERIFY: clients/web/app/dashboard/_components/RoleSwitcher.tsx:93-131]
- Dashboard shell umum menerima navigation items sehingga pola shell dapat digunakan ulang. [VERIFY: clients/web/app/dashboard/_components/DashboardShell.tsx:9-18] [VERIFY: clients/web/app/dashboard/_components/DashboardShell.tsx:31-40]
- Halaman operasional unit yang ada masih terikat langsung pada `PengurusShell` dan `usePengurusSession`. [VERIFY: clients/web/app/dashboard/pengurus/unit-usaha/[id]/barang/page.tsx:7-22] [VERIFY: clients/web/app/dashboard/pengurus/unit-usaha/[id]/barang/page.tsx:24-34]

## Route Design

```text
/dashboard/pengelola
├── /transaksi
├── /barang
├── /pembelian
│   └── /baru
├── /penjualan
│   └── /baru
├── /stok
├── /buku-kas
└── /pemasok
```

Route Pengelola tidak membawa `idUnit` pada URL. API client selalu mengambil `id_unit_usaha` dari `ManagerContext`; backend tetap memvalidasi assignment. Ini mengurangi peluang pengguna mengganti unit melalui URL, tanpa menganggap URL sebagai kontrol keamanan.

Route Pengurus yang sudah ada tetap menggunakan `/:idUnit/*`. Keduanya memakai komponen workspace bersama dengan context berbeda.

## Dashboard Identity

Halaman `/dashboard/pengelola` hanya menampilkan:

- nama unit;
- jenis unit;
- alamat;
- status unit;
- nama template akses aktif;
- identitas koperasi bila disediakan kontrak;
- pesan singkat bahwa menu yang tersedia mengikuti hak akses.

Dashboard tidak menampilkan saldo, jumlah transaksi, pemasukan, pengeluaran, stok, grafik, aktivitas terbaru, atau shortcut operasional. Informasi tersebut hanya muncul pada halaman yang memiliki permission terkait.

## Navigation Model

### Rule evaluasi

Sebuah item menu tampil hanya jika:

1. Pengelola memiliki permission `view` yang dibutuhkan; dan
2. modul terkait aktif pada unit bila capability bergantung pada `modul_aktif`.

| Menu | Permission | Modul unit |
|---|---|---|
| Dashboard | `unit.view` | selalu |
| Transaksi Unit | `unit.transaction.view` | `BUKU_KAS` |
| Barang | `unit.item.view` | `KATALOG_BARANG` |
| Pembelian | `unit.purchase.view` | `PEMBELIAN` |
| Penjualan | `unit.sale.view` | `PENJUALAN` |
| Stok | `unit.stock.view` | `INVENTARIS` |
| Buku Kas | `unit.cashbook.view` | `BUKU_KAS` |
| Pemasok | `supplier.view` | `PEMBELIAN` |

Menu tidak dirender dalam keadaan disabled ketika permission tidak tersedia. Jika tidak ada menu operasional, dashboard identitas tetap dapat dibuka selama `unit.view` tersedia.

## Action Matrix

| UI action | Permission |
|---|---|
| Lihat transaksi | `unit.transaction.view` |
| Catat transaksi | `unit.transaction.create` |
| Balikkan transaksi | `unit.transaction.reverse` |
| Lihat barang | `unit.item.view` |
| Tambah barang | `unit.item.create` |
| Ubah barang/harga | `unit.item.update` |
| Lihat pembelian | `unit.purchase.view` |
| Catat pembelian | `unit.purchase.create` |
| Balikkan pembelian | `unit.purchase.reverse` |
| Lihat penjualan | `unit.sale.view` |
| Catat penjualan | `unit.sale.create` |
| Balikkan penjualan | `unit.sale.reverse` |
| Lihat stok/mutasi | `unit.stock.view` |
| Lihat Buku Kas | `unit.cashbook.view` |
| Ekspor Buku Kas | `unit.cashbook.export` |
| Lihat pemasok | `supplier.view` |
| Tambah pemasok | `supplier.create` |
| Ubah/nonaktifkan pemasok | `supplier.update` |

Kontrol mutasi yang tidak diizinkan tidak dirender. Bila permission berubah saat halaman terbuka dan server mengembalikan `403`, UI membuang data sensitif dari state dan menampilkan forbidden state dengan tautan kembali ke dashboard.

## Session and Role Resolution

### Role discovery

`useRoleTersedia` diperluas untuk mengambil `/me/pengelola` bersama sumber role yang sudah ada:

- respons sukses dengan `status: "Aktif"` dan unit assignment menambahkan `{ role: "Pengelola", href: "/dashboard/pengelola" }`;
- `404`, assignment `null`, atau status selain aktif tidak menambahkan role Pengelola;
- kegagalan jaringan tidak menghapus role Anggota/Pengurus yang sudah dapat dibuktikan sumber lain;
- hasil async diikat pada user key agar data akun sebelumnya tidak bocor setelah pergantian sesi.

### Workspace session

`usePengelolaSession` bertanggung jawab atas:

- sesi user umum;
- context `/me/pengelola`;
- loading/error/forbidden state;
- unit ID dan koperasi ID yang berasal dari context;
- permission helper;
- navigation items yang sudah difilter;
- logout dan daftar role switcher.

Tidak ada pilihan koperasi atau pilihan unit dalam workspace Pengelola.

## Shared Workspace Refactor

Halaman operasional saat ini tidak dipanggil langsung dari route Pengelola karena terikat pada shell/session Pengurus. Setiap capability diekstrak menjadi komponen workspace yang menerima context eksplisit:

```ts
export interface UnitWorkspaceContext {
  mode: "pengurus" | "pengelola";
  idKoperasi: number;
  idUnit: number;
  permissions: readonly PermissionCode[];
  backHref: string;
}

export interface BarangWorkspaceProps {
  context: UnitWorkspaceContext;
}
```

Container route Pengurus memberi seluruh permission yang memang dimiliki Pengurus dari sesi/API; container Pengelola memberi permission efektif dari `ManagerContext`. Komponen workspace tidak membaca role, local storage, pathname, atau assignment secara langsung.

## State Design

State utama menggunakan discriminated union agar loading, ready, unassigned, inactive, forbidden, dan error tidak tumpang tindih:

```ts
export type PengelolaSessionState =
  | { status: "loading" }
  | { status: "ready"; context: ManagerContext }
  | { status: "unassigned"; context: ManagerContext }
  | { status: "inactive"; context: ManagerContext }
  | { status: "forbidden"; message: string }
  | { status: "error"; code: string; message: string };
```

`ready` hanya valid ketika status Pengelola aktif, unit tersedia, dan `unit.view` dimiliki.

## Error and Empty States

| Kondisi | Perilaku UI |
|---|---|
| Belum memiliki unit | Identitas akun + pesan untuk menghubungi Pengurus; tanpa menu operasional |
| Status Cuti/Nonaktif/Resign | Pesan status; tanpa menu operasional |
| Unit nonaktif | Identitas unit tetap tampil, mutasi tidak dirender; halaman view mengikuti respons API |
| Permission menu hilang | Item menu tidak dirender |
| URL route tanpa permission | Forbidden state, tidak redirect loop |
| Backend `403` | Hapus data halaman dari state, tampilkan forbidden state |
| Network error | Error state + tombol coba lagi |
| Session `401` | Gunakan alur sesi/logout yang sudah berlaku |

## API Usage

- Context dan role discovery: A8 `GET /me/pengelola`.
- Fitur operasional menggunakan endpoint Unit Usaha/retail existing dengan ID dari context.
- Tidak ada endpoint agregat dashboard tambahan.
- Kontrak backend harus mengembalikan data yang sudah dibatasi assignment; frontend tidak menerima data lintas unit untuk difilter.

## Tech Stack

- Next.js `16.3.5`
- React `19.2.8`
- TypeScript `^5`
- Tailwind CSS `^4`
- API client, types, permission helper, dan mock dari `pengelola-access-model`

Versi stack mengikuti manifest frontend. [VERIFY: clients/web/package.json:12-25]

## Commands

Jalankan dari `clients/web`:

```powershell
pnpm test
pnpm exec tsc --noEmit
pnpm lint
pnpm build
```

Sebelum implementasi route/komponen, baca panduan Next.js yang relevan dari `clients/web/node_modules/next/dist/docs/` sesuai aturan proyek.

## Project Structure

```text
clients/web/app/dashboard/
├── _hooks/useRoleTersedia.ts
├── _components/RoleSwitcher.tsx
├── _components/unit-workspaces/
│   ├── BarangWorkspace.tsx
│   ├── PembelianWorkspace.tsx
│   ├── PenjualanWorkspace.tsx
│   ├── StokWorkspace.tsx
│   ├── BukuKasWorkspace.tsx
│   ├── TransaksiUnitWorkspace.tsx
│   └── PemasokWorkspace.tsx
└── pengelola/
    ├── _components/PengelolaShell.tsx
    ├── _components/PengelolaStates.tsx
    ├── _config/nav.ts
    ├── _hooks/usePengelolaSession.ts
    ├── page.tsx
    └── [operational routes]/page.tsx
```

Lokasi final shared workspace dapat menyesuaikan pola reuse yang paling kecil diff-nya, tetapi komponen tidak boleh tetap bergantung pada `PengurusShell`.

## Code Style

```ts
export function buildPengelolaNavigation(
  context: ManagerContext,
): PengelolaNavItem[] {
  return PENGELOLA_NAV.filter((item) =>
    hasPermission(context.permissions, item.permission),
  ).filter((item) =>
    item.module === null || context.unit_usaha?.modul_aktif.includes(item.module),
  );
}
```

Aturan:

- filtering menu dilakukan melalui fungsi murni yang diuji;
- route container menyediakan context, workspace merender data/aksi;
- tidak ada pembacaan token di komponen presentasional;
- tidak ada conditional berbasis nama template;
- gunakan semantic navigation, heading hierarchy, dialog focus management, dan pesan status yang dapat dibaca screen reader.

## Testing Strategy

### Unit

- role Pengelola muncul hanya untuk assignment aktif;
- menu memerlukan permission dan modul aktif;
- action matrix cocok persis dengan permission;
- unknown permission tidak membuka menu;
- context berubah membersihkan navigation/data lama;
- state union memilih ready/unassigned/inactive secara benar.

### Component/integration

- dashboard hanya menampilkan identitas unit;
- Petugas Operasional melihat menu/aksi sesuai matrix template sistem;
- Administrasi Unit melihat pemasok/master barang tetapi tidak melihat aksi penjualan/transaksi umum;
- template khusus menghasilkan menu dan aksi sesuai kombinasi permission;
- kontrol tanpa permission tidak ada di DOM;
- membuka route langsung tanpa permission menampilkan forbidden state;
- backend `403` membersihkan data lama;
- role switcher berpindah Anggota ↔ Pengelola bila kedua role tersedia.

### Regression

- seluruh route Pengurus yang memakai workspace bersama tetap berfungsi;
- Pengurus tetap dapat membuka unit mana pun dalam koperasi aktif sesuai kewenangannya;
- route Anggota dan role switcher existing tidak berubah perilakunya;
- tidak ada menu koperasi internal pada workspace Pengelola.

### Browser and accessibility

- viewport 390, 768, 1024, dan 1440 px;
- keyboard-only navigation dan action dialogs;
- landmark sidebar/header/main dan aria-current benar;
- tidak ada console error, hydration warning, atau request lintas unit;
- pemeriksaan URL langsung untuk setiap route permission.

## Boundaries

### Always do

- mengambil unit dari context assignment;
- memerlukan permission dan modul aktif untuk menu terkait;
- menghilangkan kontrol mutasi yang tidak diizinkan;
- mempertahankan pemeriksaan error `403` dari API;
- memisahkan route container dari shared workspace;
- menjaga role Anggota tetap terpisah bila Pengelola juga anggota.

### Ask first

- menampilkan ringkasan transaksi/keuangan pada dashboard;
- menambahkan pemilih unit atau koperasi;
- memberi akses administrasi koperasi;
- menggabungkan shell Pengurus dan Pengelola;
- mengubah route Pengurus existing;
- menambahkan dependency.

### Never do

- memakai nama template untuk menentukan menu;
- mengizinkan Pengelola memilih/mengubah `idUnit`;
- memfilter data lintas unit hanya di browser;
- menganggap hidden UI sebagai otorisasi backend;
- menampilkan menu anggota, simpanan, SHU, dana, tim, atau template akses;
- mengubah backend Go/database.

## Success Criteria

- [ ] Role Pengelola muncul pada role switcher hanya untuk assignment aktif.
- [ ] `/dashboard/pengelola` menampilkan identitas unit tanpa metrik operasional.
- [ ] Navigasi memerlukan permission efektif dan modul unit terkait.
- [ ] Seluruh aksi operasional mengikuti action matrix.
- [ ] Route langsung tanpa permission menampilkan forbidden state dan tidak merender data lama.
- [ ] Pengelola tidak dapat memilih atau mengganti unit melalui UI/URL workspace.
- [ ] Pengelola yang juga Anggota dapat berpindah role tanpa mencampur kewenangan.
- [ ] Shared workspace mempertahankan perilaku route Pengurus existing.
- [ ] Loading, unassigned, inactive, forbidden, error, dan ready dibedakan.
- [ ] Unit test, typecheck, lint, build, dan browser checks lulus.
- [ ] Tidak ada implementasi backend.

## Open Questions

Tidak ada pertanyaan yang memblokir. Dashboard metrik, multi-unit assignment, dan administrasi koperasi sengaja berada di luar cakupan.
