# Task List: Dashboard dan Hak Akses Pengelola

Rencana: `tasks/plan-pengelola-access.md`
Specs: `SPEC-MAP-pengelola-access.md`, `SPEC-pengelola-access-model.md`, `SPEC-pengurus-access-management.md`, `SPEC-pengelola-workspace.md`

## Phase 0 — Access-model foundation

### T1. API contract and frontend types

**Description:** Dokumentasikan A1–A8 dan buat kontrak TypeScript untuk permission, template, input mutasi, serta context Pengelola.

**Acceptance criteria:**
- [ ] `docs/api/11-pengelola-access-endpoints.md` memuat method/path, auth, request, response, error, tenant scope, idempotency, dan aturan immutable.
- [ ] `types/pengelola-access.ts` mendefinisikan `PermissionCode`, `PermissionDefinition`, `AccessTemplate`, input, response, dan `ManagerContext` sesuai spec.
- [ ] Kontrak assignment existing direvisi secara aditif dari `role_unit` ke `id_template`.

**Verification:** review kontrak; `pnpm exec tsc --noEmit`.
**Dependencies:** none.
**Files likely touched:** `docs/api/11-pengelola-access-endpoints.md`, `types/pengelola-access.ts`, `types/unit-usaha.ts`.
**Scope:** M (3 files).

### T2. Permission and template helpers

**Description:** Buat fungsi murni untuk permission check, grouping, form validation, template mutability, navigation predicates, dan permission diff.

**Acceptance criteria:**
- [ ] Matching permission eksak dan unknown permission fail closed.
- [ ] Matrix dua template sistem sama persis dengan spec.
- [ ] Diff deterministik; validator menolak duplicate/unknown/empty permission.

**Verification:** `node --test lib/pengelola-access.test.mjs`; `pnpm test`.
**Dependencies:** T1.
**Files likely touched:** `lib/pengelola-access-helpers.ts`, `lib/pengelola-access.test.mjs`.
**Scope:** S (2 files).

### T3. Access-model API client

**Description:** Implementasikan client A1–A8 dengan normalisasi error dan tanpa menyimpan token.

**Acceptance criteria:**
- [ ] Semua endpoint memiliki fungsi typed.
- [ ] Mutasi menerima intent-stable `Idempotency-Key`.
- [ ] Network error mengikuti response error proyek.

**Verification:** `pnpm exec tsc --noEmit`; focused lint file.
**Dependencies:** T1.
**Files likely touched:** `lib/pengelola-access.ts`, opsional satu test helper.
**Scope:** S (1–2 files).

### T4. Mock executable contract

**Description:** Tambahkan state per koperasi, dua template sistem, custom templates, assignment template, A1–A8, dan contract test.

**Acceptance criteria:**
- [ ] Template sistem immutable tetapi dapat diduplikasi.
- [ ] Custom template terisolasi antar-koperasi dan template in-use tidak dapat dihapus.
- [ ] A7 mengganti template tanpa mengubah unit; A8 mengembalikan permission efektif yang cocok.
- [ ] Idempotent replay, payload mismatch, dan in-flight semantics diuji.

**Verification:** `node --check mock/mock-api.mjs`; jalankan `tasks/test-pengelola-access.ps1`.
**Dependencies:** T1, T2, T3.
**Files likely touched:** `mock/mock-api.mjs`, `tasks/test-pengelola-access.ps1`.
**Scope:** S–M (2 files; mock besar).

### Checkpoint 0

- [ ] A1–A8 lulus contract test.
- [ ] Tenant isolation, immutable templates, dan assignment invariants terbukti.
- [ ] Test, typecheck, dan syntax check lulus.

## Phase 1 — Pengurus access management

### T5. Unit Usaha local navigation and page shell

**Description:** Tambahkan tab lokal `Daftar Unit | Template Hak Akses` dan route kerangka hak akses tanpa menambah sidebar utama.

**Acceptance criteria:**
- [ ] Kedua tab memiliki active state yang benar dan keyboard accessible.
- [ ] Route `/dashboard/pengurus/unit-usaha/hak-akses` memakai context koperasi aktif.
- [ ] Loading/no-koperasi/error state konsisten dengan area Pengurus.

**Verification:** typecheck, lint, build; buka kedua URL.
**Dependencies:** T3, T4.
**Files likely touched:** `unit-usaha/_components/UnitUsahaTabs.tsx`, `unit-usaha/page.tsx`, `unit-usaha/hak-akses/page.tsx`, satu page shell/helper.
**Scope:** M (3–4 files).

### T6. Template list and detail

**Description:** Muat A1/A2 dan tampilkan template system/custom beserta grouped permission dan usage count.

**Acceptance criteria:**
- [ ] Template sistem muncul lebih dahulu dan tidak memiliki edit/delete control.
- [ ] Detail permission dapat dibuka dengan keyboard dan fokus kembali ke pemicu.
- [ ] Pergantian koperasi membersihkan data lama.

**Verification:** mock integration, typecheck, lint, browser keyboard check.
**Dependencies:** T5.
**Files likely touched:** hook template, list, detail dialog, hak-akses page.
**Scope:** M (4 files).

### T7. Create, duplicate, and edit template

**Description:** Implementasikan form grouped permission untuk A3/A5 termasuk impact confirmation.

**Acceptance criteria:**
- [ ] Create dan duplicate menghasilkan template custom baru tanpa memodifikasi sumber.
- [ ] Edit hanya tersedia untuk custom template.
- [ ] Form validation, unsaved warning, high-risk labels, dan affected manager count tampil benar.

**Verification:** unit form helper, mock flow, keyboard-only dialog, typecheck/lint/build.
**Dependencies:** T6.
**Files likely touched:** form dialog, confirmation/diff component, hook/page integration, opsional test.
**Scope:** M (3–4 files).

### T8. Delete template and conflict handling

**Description:** Implementasikan A6 dengan explicit confirmation dan actionable conflict state.

**Acceptance criteria:**
- [ ] Delete hanya dirender untuk custom deletable template.
- [ ] `TEMPLATE_IN_USE` menampilkan jumlah pemakai dan arahan mengganti assignment.
- [ ] Tidak ada force delete atau fallback diam-diam.

**Verification:** mock delete unused/in-use/system; focus management; lint/typecheck.
**Dependencies:** T6.
**Files likely touched:** delete dialog, hook/list integration.
**Scope:** S (2–3 files).

### T9. Assignment contract migration

**Description:** Ubah typed client assignment agar memakai `id_template`, mempertahankan compatibility field hanya pada mock response bila perlu.

**Acceptance criteria:**
- [ ] Create/move assignment menerima unit + template.
- [ ] A7 mengganti template tanpa mengirim perubahan unit.
- [ ] UI/client baru tidak membuat keputusan dari `role_unit`.

**Verification:** typecheck; contract script; grep penggunaan `role_unit` pada UI assignment baru.
**Dependencies:** T1, T4.
**Files likely touched:** `types/unit-usaha.ts`, `lib/unit-usaha.ts`, `lib/pengelola-access.ts`.
**Scope:** M (3 files).

### T10. Manager template assignment UI

**Description:** Ganti dropdown lima role dengan template API dan tambahkan dialog read-only/diff untuk Pengelola existing.

**Acceptance criteria:**
- [ ] Menambah Pengelola mewajibkan satu template.
- [ ] Mengganti template mempertahankan unit assignment.
- [ ] Baris Pengelola menampilkan template dan permission count; hardcoded five-role list hilang.

**Verification:** mock add/change/release flows; DOM/accessibility check; typecheck/lint/build.
**Dependencies:** T6, T9.
**Files likely touched:** `PengelolaAssignmentCard.tsx`, manager template dialog, permission diff, detail unit integration.
**Scope:** M (3–4 files).

### Checkpoint 1

- [ ] CRUD/duplicate template custom bekerja dalam satu koperasi.
- [ ] System templates tetap immutable.
- [ ] Assignment/ganti template tidak memindahkan unit.
- [ ] Fitur hanya muncul dalam area Unit Usaha.

## Phase 2 — Pengelola workspace foundation

### T11. Pengelola role discovery

**Description:** Aktifkan `ROLE_HOME.Pengelola` dan gabungkan A8 ke role discovery.

**Acceptance criteria:**
- [ ] Assignment aktif menambahkan role Pengelola dengan href aktif.
- [ ] Unassigned/inactive tidak menambahkan role.
- [ ] Pengelola yang juga Anggota melihat kedua role tanpa kewenangan tercampur.

**Verification:** unit tests role derivation; role switch browser flow; typecheck/lint.
**Dependencies:** T3, T4.
**Files likely touched:** `lib/roles.ts`, `useRoleTersedia.ts`, tests role.
**Scope:** M (3 files).

### T12. Pengelola session, navigation, shell, and states

**Description:** Buat state machine session, nav builder permission+module, shell responsive, dan state components.

**Acceptance criteria:**
- [ ] State loading/ready/unassigned/inactive/forbidden/error eksklusif.
- [ ] Menu memerlukan permission dan module aktif; unknown permission fail closed.
- [ ] Tidak ada pemilih unit/koperasi atau menu administrasi koperasi.

**Verification:** unit nav/state tests; keyboard/responsive shell check; typecheck/lint/build.
**Dependencies:** T2, T11.
**Files likely touched:** hook session, nav config/helper, shell, states, tests.
**Scope:** M (5 files).

### T13. Identity-only dashboard

**Description:** Implementasikan `/dashboard/pengelola` dengan identitas unit dan template tanpa metrik.

**Acceptance criteria:**
- [ ] Menampilkan nama, jenis, alamat, status unit, dan template.
- [ ] Tidak menampilkan saldo/transaksi/grafik/shortcut operasional.
- [ ] State unassigned/inactive/error memiliki langkah berikutnya yang jelas.

**Verification:** browser scenarios A8; snapshot/DOM assertions; build.
**Dependencies:** T12.
**Files likely touched:** `app/dashboard/pengelola/page.tsx`, opsional identity component.
**Scope:** S (1–2 files).

### Checkpoint 2

- [ ] Role switch membuka workspace Pengelola aktif.
- [ ] Dashboard hanya memuat identitas.
- [ ] Context unit tidak dapat dipilih dari UI/URL.

## Phase 3 — Operational vertical slices

### T14. Unit transaction slice

**Acceptance criteria:** view/create/reverse masing-masing mengikuti permission; Pengurus tetap berfungsi; `403` membersihkan data.
**Verification:** tiga kombinasi permission + direct URL + route Pengurus regression.
**Dependencies:** T12.
**Files likely touched:** shared transaction workspace, Pengurus wrapper, Pengelola route, hook/action component.
**Scope:** M (≤5 files).

### T15. Item slice

**Acceptance criteria:** menu memerlukan `unit.item.view`; create/update controls terpisah; route Pengurus tidak regresi.
**Verification:** view-only/create/update combinations, direct URL, build.
**Dependencies:** T12.
**Files likely touched:** shared barang workspace, two route wrappers, form/table props.
**Scope:** M (≤5 files).

### T16. Purchase slice

**Acceptance criteria:** list/create/reverse mengikuti permission; supplier lookup tidak membuka supplier management; route Pengurus tetap bekerja.
**Verification:** permission matrix, idempotent submit, direct URL, regression.
**Dependencies:** T12, T15.
**Files likely touched:** shared purchase workspace, list/new wrappers, action components.
**Scope:** M (≤5 files).

### T17. Sales slice

**Acceptance criteria:** list/create/reverse mengikuti permission; customer/member data hanya sesuai response endpoint; route Pengurus tetap bekerja.
**Verification:** permission matrix, direct URL, idempotent submit, regression.
**Dependencies:** T12, T15.
**Files likely touched:** shared sales workspace, list/new wrappers, action components.
**Scope:** M (≤5 files).

### T18. Stock slice

**Acceptance criteria:** hanya view permission; stok/mutasi read-only; module `INVENTARIS` diperlukan.
**Verification:** permission/module combinations, direct URL, Pengurus regression.
**Dependencies:** T12.
**Files likely touched:** shared stock workspace, two wrappers, hook props.
**Scope:** S–M (3–4 files).

### T19. Cashbook slice

**Acceptance criteria:** view dan export dipisah; Pengelola hanya unit sendiri; `BUKU_KAS` diperlukan.
**Verification:** view-only/export combination, direct URL, no cross-unit request, Pengurus regression.
**Dependencies:** T12.
**Files likely touched:** shared cashbook workspace, wrappers, export/action props.
**Scope:** M (≤5 files).

### T20. Supplier slice

**Acceptance criteria:** view/create/update terpisah; menu memerlukan `PEMBELIAN`; template Operasional tidak melihat menu, Administrasi Unit melihat sesuai matrix.
**Verification:** both system templates + custom combination, direct URL, Pengurus regression.
**Dependencies:** T12.
**Files likely touched:** shared supplier workspace, wrappers, dialog/table props.
**Scope:** M (≤5 files).

### Checkpoint 3

- [ ] Petugas Operasional cocok dengan approved matrix.
- [ ] Administrasi Unit cocok dengan approved matrix.
- [ ] Custom template menghasilkan exact menu/action set.
- [ ] Seluruh route Pengurus existing tetap bekerja.

## Phase 4 — Hardening and final verification

### T21. Permission and session hardening

**Description:** Audit direct URL, stale data, role switch, tenant switch, permission revocation, and 401/403 behavior.

**Acceptance criteria:**
- [ ] Tidak ada data lama setelah context/user berubah.
- [ ] Kontrol tanpa permission tidak ada di DOM.
- [ ] Direct URL tanpa permission selalu forbidden; tidak ada redirect loop.
- [ ] Unknown permission tidak membuka capability.

**Verification:** focused tests + browser network/console inspection.
**Dependencies:** T14–T20.
**Files likely touched:** session/nav helpers and focused tests only.
**Scope:** M (≤5 files).

### T22. Final documentation and QA

**Description:** Sinkronkan docs/spec status dan jalankan seluruh quality gates serta browser matrix.

**Acceptance criteria:**
- [ ] `pnpm test`, typecheck, lint, build, dan mock syntax check lulus.
- [ ] Viewport 390/768/1024/1440 dan keyboard flows lulus.
- [ ] Tidak ada console error/hydration warning/request lintas unit.
- [ ] `git diff` tidak menyentuh backend Go/SQL/migration.

**Verification:** seluruh command plan + browser checklist terdokumentasi.
**Dependencies:** T21.
**Files likely touched:** docs/task status dan perbaikan kecil hasil QA (maksimal 5 per follow-up task; pecah bila lebih).
**Scope:** M.

### Final Checkpoint

- [ ] Semua success criteria tiga module specs terpenuhi.
- [ ] Semua regression dan browser checks lulus.
- [ ] Siap untuk review implementasi frontend.

## Implementation evidence — 2026-11-22

- `pnpm test`: 38/38 passed.
- `pnpm exec tsc --noEmit`: passed.
- `pnpm lint`: zero errors; three pre-existing auth-page warnings.
- `pnpm build`: passed; all Pengelola and Pengurus routes generated.
- `node --check mock/mock-api.mjs`: passed.
- Browser: dashboard identity, all operational routes, direct forbidden supplier route, 390/768/1024/1440 viewports, unit `4` request scoping, and clean console verified with Chrome DevTools.
- Scope: no modified Go, SQL, migration, `services/`, or `infra/` file from this feature.
