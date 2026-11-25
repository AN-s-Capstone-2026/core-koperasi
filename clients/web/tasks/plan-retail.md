# Implementation Plan: Retail Swalayan, Stok, Penjualan, dan Buku Kas

## 1. Status dan Approval Gate

Dokumen ini adalah rencana implementasi untuk menutup seluruh gap G1–G12 pada `docs/api/08-gap-analysis-retail.md`, berdasarkan kontrak `docs/api/09-retail-endpoints.md`.

**Belum ada implementasi yang boleh dimulai sebelum rencana ini disetujui.**

Backend Go dan migrasi database tetap di luar scope. Implementasi memakai kontrak TypeScript, API client, mock server, UI Next.js, dan pengujian frontend sebagai handoff yang dapat dijalankan tim backend kemudian.

## 2. Objective

Menyediakan alur retail Swalayan yang lengkap dan dapat diuji tanpa backend produksi:

1. Pengelola/Pengurus dapat mengelola master barang dan harga jual.
2. Pembelian dapat memuat banyak item, pemasok, faktur, harga beli, dan harga jual opsional.
3. Pembelian menambah stok dan mencatat Kredit Buku Kas secara atomik.
4. Penjualan mengurangi stok, mencatat Debit Buku Kas, dan menampilkan HPP/laba server-authoritative.
5. Reversal menjaga histori serta membalik stok dan Buku Kas.
6. Pengurus dan Pengawas dapat mengaudit Buku Kas sesuai batas akses.
7. Seluruh aturan isolasi unit, idempotency, faktur ganda, saldo, dan stok dibuktikan oleh mock contract tests.

## 3. Capability Map

| Module ID | Responsibility | Depends on |
|---|---|---|
| `retail-contracts` | Tipe, API client, query builder, permission/access contract | Kontrak API 09 |
| `product-catalog` | Master barang, klasifikasi, harga jual, status | `retail-contracts` |
| `supplier-catalog` | Master pemasok opsional dan input pemasok bebas | `retail-contracts` |
| `purchase-stock` | Pembelian multi-item, saldo kas, stok masuk, mutasi, reversal | `product-catalog`, `supplier-catalog` |
| `cashbook-audit` | Ringkasan/ledger/detail Buku Kas, Pengurus/Pengawas | `purchase-stock`, Simpanan existing |
| `sales-profit` | Penjualan, stok keluar, HPP/laba, reversal | `product-catalog`, `purchase-stock`, `cashbook-audit` |
| `pengelola-adapter` | Mount fitur bersama pada workspace Pengelola milik tim lain | Seluruh modul retail + interface kolega |
| `retail-quality-gate` | Aksesibilitas, responsive, regresi, handoff | Seluruh modul |

**Build order:** `retail-contracts` → `product-catalog` + `supplier-catalog` → `purchase-stock` → `cashbook-audit` → `sales-profit` → `pengelola-adapter` → `retail-quality-gate`.

## 4. Gap Coverage Matrix

| Gap | Penyelesaian yang direncanakan |
|---|---|
| G1 Master barang | Tipe, mock contract, API client, dan layar katalog barang |
| G2 Stok | Saldo stok read-only + ledger mutasi otomatis |
| G3 Pemasok | Master pemasok opsional dan fallback nama bebas |
| G4 Nomor faktur | Field pembelian, pencarian, dan deteksi duplikat |
| G5 Detail multi-item | Form purchase line items dan detail transaksi |
| G6 Harga beli/jual | Harga beli per detail; harga jual aktif + histori mock |
| G7 Subtotal/total | Pratinjau client; nilai otoritatif dihitung mock API |
| G8 Gerbang saldo | Lock semantics di mock; pembelian ditolak tanpa side effect |
| G9 Buku Kas | Ringkasan, ledger append-only, saldo berjalan, source detail |
| G10 Pengawas | Read-only, tanpa ekspor, metadata watermark |
| G11 Detail pembatalan | `sumber.jenis = Pembalikan` dan tautan transaksi asal |
| G12 Faktur ganda | Policy + mock contract test untuk duplicate invoice |

## 5. Architecture Decisions

### A1. Additive contracts

Tambahkan `types/retail.ts`, `lib/retail.ts`, dan helper/test baru. Jangan memperbesar `types/unit-usaha.ts` dan `lib/unit-usaha.ts` yang sudah menangani domain unit/ledger generik.

### A2. Shared feature UI, not role-aware internals

Komponen retail menerima objek akses eksplisit:

```ts
interface RetailAccess {
  mode: "pengurus" | "pengelola" | "pengawas";
  unitId: number | null;
  canView: boolean;
  canManageCatalog: boolean;
  canPurchase: boolean;
  canSell: boolean;
  canReverse: boolean;
  canExportCashbook: boolean;
}
```

Komponen tidak menebak peran dari label UI. Backend/mock tetap menjadi batas otorisasi utama.

### A3. Route composition instead of another monolith

Halaman detail unit saat ini sudah monolitik. Retail ditambahkan sebagai subroute, bukan dijejalkan ke `[id]/page.tsx`:

```text
/dashboard/pengurus/unit-usaha/[id]
  /barang
  /pembelian
  /pembelian/baru
  /stok
  /penjualan
  /penjualan/baru
/dashboard/pengurus/buku-kas
```

Ringkasan unit hanya mendapat tautan masuk ke subroute tersebut.

### A4. Mock as executable backend contract

`mock/mock-api.mjs` akan menjadi fake backend dengan tenant/unit isolation, atomic state changes, idempotency, reversal, dan calculated responses. Contract test memeriksa state akhir, bukan detail implementasi mock.

### A5. Atomic business effects

Satu pembelian berhasil harus menghasilkan secara bersamaan:

- header + detail pembelian;
- stok bertambah dan mutasi per item;
- harga jual aktif diperbarui bila diminta;
- baris Kredit Buku Kas;
- audit record.

Jika salah satu validasi gagal, tidak ada state yang berubah. Penjualan dan reversal mengikuti prinsip yang sama.

### A6. Money and quantity invariants

- Rupiah dan kuantitas disimpan sebagai integer aman.
- Frontend boleh menghitung pratinjau subtotal untuk UX, tetapi tidak mengirim total sebagai nilai otoritatif.
- Mock/API response selalu menjadi sumber total, saldo, HPP, laba, dan stok.

### A7. Buku Kas remains append-only

Tidak ada create/edit/delete langsung untuk Buku Kas. Baris hanya muncul dari transaksi sumber. Koreksi memakai reversal tertaut.

### A8. No new dependency by default

Gunakan Node test runner, React/Next, native `<dialog>`, dan utilitas yang sudah tersedia. Penambahan form/test library harus meminta persetujuan terpisah.

## 6. Assumptions Proposed for Approval

Persetujuan rencana ini juga menyetujui default berikut, kecuali pengguna meminta perubahan:

1. **Faktur ganda:** `nomor_faktur` non-kosong unik per kombinasi koperasi + unit + nama/ID pemasok. Faktur kosong boleh berulang.
2. **Saldo tidak cukup:** MVP menolak pembelian tanpa side effect. Workflow persetujuan Pengurus tidak dibuat sampai status/aturan approval ditentukan.
3. **HPP:** mock memakai rata-rata tertimbang bergerak; response API menyimpan nilai HPP saat penjualan agar histori tidak berubah.
4. **Harga jual:** form menggunakan harga aktif sebagai default; pengguna berpermission dapat mengubah harga transaksi tanpa otomatis mengubah master.
5. **Pemasok:** master pemasok tersedia, tetapi pembelian tetap menerima `nama_pemasok` bebas.
6. **Pengawas:** read-only, tidak dapat ekspor, dan melihat watermark sesuai Flow 24.
7. **Reversal pembelian:** ditolak bila stok tidak cukup; stok tidak pernah negatif.
8. **Reversal penjualan:** mengembalikan stok dan membuat Kredit Buku Kas sebesar penjualan asli.

## 7. Project Structure

File baru direncanakan sebagai berikut:

```text
clients/web/
  types/retail.ts
  lib/retail.ts
  lib/retail-helpers.ts
  lib/retail.test.mjs
  tasks/test-retail.ps1
  app/dashboard/pengurus/
    buku-kas/page.tsx
    unit-usaha/[id]/
      _components/         shared retail components
      _hooks/              retail data/action hooks
      barang/page.tsx
      pembelian/page.tsx
      pembelian/baru/page.tsx
      stok/page.tsx
      penjualan/page.tsx
      penjualan/baru/page.tsx
```

Exact component files mengikuti task list agar setiap increment maksimum sekitar lima file.

## 8. Commands and Verification

Semua command dijalankan dari `clients/web`:

```powershell
pnpm test
pnpm lint
npx tsc --noEmit
pnpm build
node --check mock/mock-api.mjs
powershell -ExecutionPolicy Bypass -File tasks/test-retail.ps1
```

Sebelum menulis komponen Next.js, baca panduan lokal yang relevan di `node_modules/next/dist/docs/` sesuai `clients/web/AGENTS.md`.

Strategi pengujian:

- **Unit tests:** query serialization, subtotal preview, access derivation, invoice key normalization, and reconciliation guards.
- **Mock contract tests:** isolation, atomicity, idempotency, stock/cash effects, duplicate invoice, reversal, weighted-average HPP, Pengawas restrictions.
- **Build gates:** lint, TypeScript, dan production build pada setiap checkpoint.
- **Browser verification:** alur keyboard, dialog focus, breakpoints 320/768/1024/1440, network requests, dan console errors.

## 9. Delivery Phases

### Phase 1 — Contract and mock foundation

- Task 1: typed contracts, helpers, and RED unit tests.
- Task 2: mock product/supplier catalog and contract tests.
- Task 3: mock purchase, stock, and cashbook atomic behavior.

**Checkpoint 1:** seluruh contract test dasar hijau; existing Simpanan/Unit Usaha tests tetap hijau; typecheck/lint/build lolos.

### Phase 2 — Product and purchase UI

- Task 4: API client/hooks and product catalog screen.
- Task 5: multi-item purchase form with confirmation.
- Task 6: purchase history/detail and reversal.
- Task 7: stock balance and mutation ledger.

**Checkpoint 2:** Flow 23 berjalan end-to-end terhadap mock, termasuk insufficient balance, duplicate invoice, idempotency, dan reversal.

### Phase 3 — Cashbook audit

- Task 8: cashbook API/hooks, summary, and ledger.
- Task 9: source detail, Pengawas access, watermark, and reversal detail.

**Checkpoint 3:** Flow 22/24 berjalan untuk sumber Simpanan, Pembelian, Pembalikan; tidak ada direct mutation Buku Kas.

### Phase 4 — Sales and profit

- Task 10: sales mock contract and weighted-average HPP tests.
- Task 11: sales form/list/detail and reversal UI.

**Checkpoint 4:** penjualan menurunkan stok, menambah Debit Buku Kas, menyimpan HPP/laba, dan reversal memulihkan keduanya.

### Phase 5 — Role integration and completion

- Task 12: supplier management UI.
- Task 13: shared access adapter and Pengelola integration (blocked until colleague interface is confirmed).
- Task 14: cross-feature accessibility, responsive, regression, and documentation reconciliation.

**Completion checkpoint:** seluruh G1–G12 tertutup, seluruh command hijau, browser smoke test bersih, dan backend handoff sesuai mock behavior.

## 10. Dependencies and Parallel Work

Safe after Task 3:

- Product catalog UI and Buku Kas read-only UI can progress independently.
- Supplier UI can progress independently from sales.
- Browser accessibility review can begin per completed route.

Must remain sequential:

- Contract/types before mock/client/UI.
- Purchase atomic behavior before stock UI.
- Purchase + cashbook behavior before sales/HPP.
- Shared retail feature before Pengelola adapter.

No parallel agent work is assumed unless explicitly requested.

## 11. Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Existing Unit Usaha pages are uncommitted and checklist status is stale | Merge conflicts / duplicated work | Reconcile actual files and git diff before Task 1; touch only retail-owned paths |
| `mock-api.mjs` is already large | Regression and hard review | Add focused contract script first; isolate retail state helpers where possible without broad refactor |
| Money/stok race differs from in-memory mock | Backend may implement unsafe behavior | Document atomic invariants explicitly; contract tests assert outcomes, backend checklist calls out locks |
| HPP method disputed | Profit values become incompatible | Approval fixes weighted-average method before implementation; version calculation response |
| Pengelola workspace owned by colleague | Integration conflict | Shared component + one adapter only; Task 13 remains blocked until interface confirmation |
| Native dialog behavior differs by browser | Accessibility defects | Keyboard/focus browser verification at each UI checkpoint |
| Frontend preview diverges from server total | Misleading confirmation | Label preview; always replace with response totals after submit |
| Reversal after subsequent sales can make stock negative | Financial inconsistency | Reject purchase reversal when stock is insufficient; test no partial side effects |

## 12. Out of Scope

- Go handlers, repositories, services, routes, and SQL migrations.
- Payment gateway, barcode scanner hardware, receipt printer, offline POS, and multi-warehouse stock transfer.
- Approval workflow for insufficient balance until its statuses and authority are specified.
- Real export file generation until CSV/PDF format is approved.
- Replacing the colleague-owned Pengelola shell/session/navigation architecture.
- Menambah/mengubah Anggota atau Pengelola, termasuk konversi Anggota menjadi Pengelola maupun sebaliknya; area tersebut dimiliki rekan tim.

## 13. Definition of Done

- G1–G12 each have implementation and automated evidence.
- Existing Unit Usaha, Simpanan, auth, and member flows remain compatible.
- No direct Buku Kas or stok mutation endpoint is introduced.
- State-changing requests are idempotent and atomic in the mock contract.
- All role and tenant boundaries are tested.
- `pnpm test`, `pnpm lint`, `npx tsc --noEmit`, and `pnpm build` pass.
- Browser smoke test passes with no unexpected console/network errors.
- Backend handoff documentation matches the executable mock behavior.

## 14. Task Index

Detailed acceptance criteria and verification are recorded in `tasks/todo-retail.md`:

1. Retail contract, helper, and unit-test foundation
2. Product and supplier mock contracts
3. Atomic purchase, stock, and cashbook mock contracts
4. Product catalog client, hook, and screen
5. Multi-item purchase entry flow
6. Purchase history, detail, and reversal
7. Stock balance and mutation ledger
8. Cashbook summary and ledger
9. Cashbook source detail and Pengawas mode
10. Sales/HPP mock contract
11. Sales UI and reversal
12. Supplier management UI
13. Pengelola adapter integration
14. Accessibility, responsive, regression, and handoff completion
