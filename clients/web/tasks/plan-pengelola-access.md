# Implementation Plan: Dashboard dan Hak Akses Pengelola

## Overview

Membangun fondasi permission/template, UI pengaturan akses Pengelola di area Unit Usaha, dan workspace Pengelola yang hanya menampilkan unit serta fitur operasional yang diizinkan. Cakupan implementasi adalah frontend, mock API, pengujian frontend, dan dokumentasi kontrak endpoint; tidak ada perubahan backend Go atau database.

## Approved Sources

- Capability map: `SPEC-MAP-pengelola-access.md`
- Model akses: `SPEC-pengelola-access-model.md`
- UI Pengurus: `SPEC-pengurus-access-management.md`
- Workspace Pengelola: `SPEC-pengelola-workspace.md`
- Detail tugas: `tasks/todo-pengelola-access.md`

## Baseline

- Role `Pengelola` sudah dikenal tipe frontend, tetapi home route masih `null`. [VERIFY: clients/web/types/role.ts:8-16] [VERIFY: clients/web/lib/roles.ts:5-10]
- Penugasan Pengelola sudah berada di detail Unit Usaha, tetapi lima role masih hardcoded. [VERIFY: clients/web/app/dashboard/pengurus/unit-usaha/[id]/page.tsx:84-87] [VERIFY: clients/web/app/dashboard/pengurus/unit-usaha/[id]/_components/PengelolaAssignmentCard.tsx:6-12]
- Konteks satu unit dan permission Pengelola sudah memiliki tipe awal. [VERIFY: clients/web/types/unit-usaha.ts:150-156]
- Halaman operasional unit sudah tersedia, tetapi masih terikat pada shell/session Pengurus. [VERIFY: clients/web/app/dashboard/pengurus/unit-usaha/[id]/barang/page.tsx:7-34]

## Architecture Decisions

1. **Contract first:** permission union, template model, endpoint documentation, API client, dan mock diselesaikan sebelum UI.
2. **Permission, not role name:** menu dan aksi bergantung pada `PermissionCode`, tidak pada nama template.
3. **One assignment context:** route Pengelola tidak membawa `idUnit`; konteks unit berasal dari `/me/pengelola`.
4. **Two-layer gating:** frontend menghilangkan menu/aksi tanpa izin dan tetap menangani `403`; backend enforcement hanya didokumentasikan.
5. **Shared workspaces:** container Pengurus dan Pengelola menggunakan workspace operasional bersama dengan context eksplisit.
6. **System templates immutable:** dua template bawaan dapat diduplikasi tetapi tidak diubah/dihapus.
7. **Feature-specific planning files:** plan default tidak ditimpa karena masih memuat pekerjaan lain.

## Dependency Graph

```text
API contract + types
        │
        ├── permission helpers + tests
        ├── API client
        └── mock contract
                │
                ├── Pengurus template management
                │       └── manager template assignment
                │
                └── Pengelola role/session/shell
                        └── operational workspace slices
                                └── regression + browser QA
```

## Implementation Phases

### Phase 0 — Access-model foundation

- T1. Tulis kontrak endpoint A1–A8 dan tipe frontend.
- T2. Buat permission/template helpers beserta unit tests.
- T3. Buat API client access model.
- T4. Implementasikan executable contract pada mock dan contract test script.

**Checkpoint 0:** katalog, template system/custom, tenant isolation, assignment, dan `/me/pengelola` tervalidasi tanpa UI.

### Phase 1 — Pengurus access management

- T5. Tambahkan local navigation Unit Usaha dan kerangka halaman hak akses.
- T6. Implementasikan daftar/detail template.
- T7. Implementasikan buat, duplikasi, dan ubah template.
- T8. Implementasikan hapus template dan penanganan konflik.
- T9. Migrasikan kontrak assignment dari `role_unit` ke `id_template`.
- T10. Implementasikan assignment dan penggantian template pada Tim Pengelola.

**Checkpoint 1:** Pengurus dapat mengelola template koperasi dan menetapkannya tanpa memindahkan unit Pengelola.

### Phase 2 — Pengelola workspace foundation

- T11. Aktifkan discovery role Pengelola dan role switcher.
- T12. Buat session state, shell, states, dan navigation builder Pengelola.
- T13. Buat dashboard identitas unit.

**Checkpoint 2:** akun dengan assignment aktif dapat membuka dashboard; akun unassigned/inactive tidak memperoleh menu operasional.

### Phase 3 — Operational vertical slices

- T14. Transaksi unit: shared workspace + route Pengelola + action gating.
- T15. Barang: shared workspace + route Pengelola + create/update gating.
- T16. Pembelian: shared workspace + list/create/reversal gating.
- T17. Penjualan: shared workspace + list/create/reversal gating.
- T18. Stok: shared read-only workspace + route Pengelola.
- T19. Buku Kas: shared workspace + view/export gating.
- T20. Pemasok: shared workspace + view/create/update gating.

Setiap slice mempertahankan route Pengurus existing dan menambahkan route Pengelola menggunakan context assignment.

**Checkpoint 3:** dua template sistem dan satu template khusus menghasilkan menu/aksi yang tepat pada semua fitur operasional.

### Phase 4 — Hardening and verification

- T21. Audit permission/forbidden state, session switching, dan stale-data cleanup.
- T22. Dokumentasi akhir, static checks, browser matrix, dan regression test.

**Checkpoint akhir:** seluruh acceptance criteria empat spec terpenuhi dan tidak ada perubahan backend.

## Sequencing and Parallelization

### Harus berurutan

- T1 → T2/T3 → T4.
- T5 → T6 → T7/T8.
- T9 → T10.
- T11 → T12 → T13.
- T12 harus selesai sebelum T14–T20.
- T21/T22 setelah seluruh slice.

### Aman diparalelkan setelah fondasi stabil

- T2 dan T3.
- T7 dan T8 setelah list/detail stabil.
- T14–T20 dapat dibagi per capability selama interface `UnitWorkspaceContext` tidak berubah.
- Contract tests dan unit tests dapat ditambah paralel terhadap UI yang memakai kontrak final.

## Verification Commands

Jalankan dari `clients/web`:

```powershell
pnpm test
pnpm exec tsc --noEmit
pnpm lint
pnpm build
node --check mock/mock-api.mjs
```

Focused checks dan browser scenario tercantum pada setiap task.

## Risks and Mitigations

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Refactor shared workspace merusak route Pengurus | Tinggi | Satu capability per slice; uji kedua route sebelum lanjut |
| Permission hanya diterapkan pada menu, tidak pada tombol | Tinggi | Action matrix terpusat + test DOM untuk setiap aksi |
| Data unit lama terlihat setelah role/session berubah | Tinggi | State diikat ke user/context key dan dibersihkan sebelum refetch |
| Template tenant lain terakses melalui ID | Tinggi | Mock contract tenant isolation + dokumentasi backend 404 non-disclosing |
| Edit template mengubah banyak Pengelola tanpa disadari | Sedang | Tampilkan `assigned_manager_count` dan confirmation diff |
| Hardcoded role lama tetap hidup berdampingan | Sedang | Migrasi aditif singkat, lalu UI hanya membaca template; regression grep |
| Route Pengelola meniru `idUnit` route Pengurus | Sedang | Route tanpa ID dan satu sumber context dari `/me/pengelola` |
| File mock menjadi semakin besar | Sedang | Helper state/validation dikelompokkan jelas; contract test terpisah |
| Permission baru tidak dikenal frontend | Rendah | Fail closed: tidak membuka menu/aksi; data mentah tetap dapat didiagnosis |

## Out of Scope

- backend Go, database, migration, middleware, dan seed production;
- dashboard Pengawas;
- multi-unit assignment;
- override permission individual;
- bulk assignment/import/export template;
- metrik atau grafik dashboard Pengelola;
- akses Pengelola ke anggota, simpanan, SHU, dana, atau administrasi koperasi.

## Definition of Complete

- Semua task T1–T22 dan checkpoint selesai.
- Kriteria sukses pada ketiga spec modul terpenuhi.
- Dua template sistem dan template khusus tervalidasi melalui mock/browser.
- Route Pengurus tidak mengalami regresi.
- Kontrak endpoint tersedia di `docs/api`.
- `git diff` tidak memuat perubahan backend.
