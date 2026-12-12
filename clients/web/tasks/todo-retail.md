# Task List: Retail Swalayan, Stok, Penjualan, dan Buku Kas

Plan: `tasks/plan-retail.md`
Spec/API: `docs/api/08-gap-analysis-retail.md`, `docs/api/09-retail-endpoints.md`

Do not implement until `plan-retail.md` is approved. Do not modify backend Go or SQL.

---

## Phase 1 — Contract and Mock Foundation

### Task 1: Add retail contracts, pure helpers, and RED unit tests

**Description:** Define additive frontend contracts for product, supplier, purchase, stock movement, cashbook, sale, reversal, access, errors, and pagination. Add pure helpers through RED-GREEN-REFACTOR for query serialization, invoice normalization, preview totals, and access derivation.

**Acceptance criteria:**

- [x] Types distinguish inputs from server-calculated outputs; totals, balances, stock, HPP, and profit are response-only.
- [x] Cashbook source is a discriminated union including `Pembalikan`.
- [x] `RetailAccess` confines Pengelola to its assigned unit and makes Pengawas read-only/no-export.
- [x] Integer Rupiah/quantity and invoice-key helpers have focused tests.

**Verification:**

- [x] New tests fail before helpers exist, then pass after minimal implementation.
- [x] `pnpm test` passes.
- [x] `npx tsc --noEmit` passes.

**Dependencies:** Approved plan
**Files likely touched:** `types/retail.ts`, `lib/retail-helpers.ts`, `lib/retail.test.mjs`, `docs/api/09-retail-endpoints.md`
**Estimated scope:** M (4 files)

### Task 2: Implement product and supplier mock contracts

**Description:** Add tenant/unit-scoped product and optional supplier behavior to the mock server, including unique product codes, free-text supplier fallback, status, search, filters, and pagination.

**Acceptance criteria:**

- [x] Product creation starts at stock zero; catalog updates cannot directly set stock.
- [x] Product code uniqueness is enforced per unit and inactive history is preserved.
- [x] Supplier master is optional; purchase input can still use a free-text supplier name.
- [x] Cross-tenant and cross-unit reads/writes are rejected.

**Verification:**

- [x] Focused contract script proves CRUD, pagination, status, and isolation.
- [x] `node --check mock/mock-api.mjs` passes.
- [x] Existing mock contract tests still pass.

**Dependencies:** Task 1
**Files likely touched:** `mock/mock-api.mjs`, `tasks/test-retail.ps1`
**Estimated scope:** M (2 files)

### Task 3: Implement atomic purchase, stock, and cashbook mock contracts

**Description:** Implement Flow 23 and Flow 22 behavior as one atomic in-memory transaction with idempotency and rollback-on-validation-failure semantics.

**Acceptance criteria:**

- [x] Successful purchase creates header/details, increases stock, creates stock movements, optionally updates active selling price, adds one cashbook Kredit, and records audit metadata.
- [x] Insufficient balance, duplicate invoice, invalid item, reused idempotency key, or unauthorized unit causes no partial state change.
- [x] Purchase reversal preserves original data, decrements stock, adds linked stock/cash reversals, and rejects negative stock.
- [x] Invoice uniqueness follows koperasi + unit + normalized supplier + non-empty invoice number.

**Verification:**

- [x] Contract tests assert before/after stock and cash balances, not internal function calls.
- [x] Repeating identical key/payload replays one result; changed payload is rejected.
- [x] `pnpm test`, focused PowerShell contract test, and `node --check` pass.

**Dependencies:** Task 2
**Files likely touched:** `mock/mock-api.mjs`, `tasks/test-retail.ps1`, `lib/retail.test.mjs`
**Estimated scope:** M (3 files)

## Checkpoint 1 — Foundation

- [x] G1–G9, G11, and G12 have executable mock-level contracts.
- [x] Existing Unit Usaha and Simpanan tests remain green.
- [x] `pnpm test`, `pnpm lint`, `npx tsc --noEmit`, and `pnpm build` pass.
- [x] Review mock behavior against API document before UI work.

---

## Phase 2 — Product and Purchase UI

### Task 4: Build product catalog client, hook, and screen

**Description:** Add typed API functions and a unit-scoped product screen with server-side search, status/stock filters, pagination, create/edit flow, and price management.

**Acceptance criteria:**

- [x] Components never call `fetch` directly and clear stale data when cooperative/unit changes.
- [x] Create/edit validates code, name, unit, integer selling price, and displays structured API errors.
- [x] Stock is displayed read-only and cannot be edited from the master form.
- [x] Loading, empty, filtered-empty, forbidden, and error states are distinct.

**Verification:**

- [x] Query/helper tests pass.
- [x] Keyboard-only dialog flow restores focus.
- [x] Lint, typecheck, build, and browser smoke test pass.

**Dependencies:** Task 3
**Files likely touched:** `lib/retail.ts`, `[id]/_hooks/useBarang.ts`, `[id]/barang/page.tsx`, `[id]/_components/BarangTable.tsx`, `[id]/_components/BarangFormDialog.tsx`
**Estimated scope:** M (5 files)

### Task 5: Build multi-item purchase entry flow

**Description:** Implement the Flow 23 purchase form with header, supplier mode, invoice, repeatable item rows, preview subtotal/total, saldo preview, confirmation, and stable idempotency intent.

**Acceptance criteria:**

- [x] Each row selects an existing active product; an inline link opens product creation without duplicating product state logic.
- [x] Quantity and purchase price are positive integers; optional new selling price is validated.
- [x] Client totals are visibly labeled preview; success renders server totals and updated balance.
- [x] Double-submit/retry cannot create duplicate purchases.

**Verification:**

- [x] Insufficient balance and duplicate invoice show actionable errors and preserve form intent.
- [x] Add/remove item and confirmation flows work by keyboard.
- [x] Lint, typecheck, build, and browser network verification pass.

**Dependencies:** Task 4
**Files likely touched:** `[id]/pembelian/baru/page.tsx`, `[id]/_components/PembelianForm.tsx`, `[id]/_components/PembelianItemRow.tsx`, `[id]/_components/PembelianConfirmation.tsx`, `[id]/_hooks/usePembelian.ts`
**Estimated scope:** M (5 files)

### Task 6: Add purchase history, detail, and reversal

**Description:** Add server-filtered purchase history and detail with supplier/items/cash effects, plus Pengurus-only reversal with reason and confirmation.

**Acceptance criteria:**

- [x] History filters by date, supplier, status, invoice/reference, and pagination.
- [x] Detail displays immutable original values and linked reversal metadata.
- [x] Reversal requires permission, reason, confirmation, and stable idempotency key.
- [x] Insufficient-stock reversal leaves all state unchanged and explains the blocking items.

**Verification:**

- [x] Purchase detail totals match mock response.
- [x] Original records remain visible after reversal.
- [x] Tests, lint, typecheck, build, and browser smoke test pass.

**Dependencies:** Task 5
**Files likely touched:** `[id]/pembelian/page.tsx`, `[id]/_components/PembelianTable.tsx`, `[id]/_components/PembelianDetailDialog.tsx`, `[id]/_components/PembelianReversalDialog.tsx`, `lib/retail.ts`
**Estimated scope:** M (5 files)

### Task 7: Add stock balance and mutation ledger

**Description:** Build read-only stock balances and mutation history sourced entirely from APIs.

**Acceptance criteria:**

- [x] Stock screen supports product search, available/out/low filters, and pagination.
- [x] Mutation ledger identifies source type/reference, in/out quantity, and resulting stock.
- [x] No UI or API client function exposes direct stock mutation.
- [x] Reversed purchases are represented by linked compensating movements.

**Verification:**

- [x] Displayed stock equals accumulated mock movements for focused scenarios.
- [x] Mobile table overflow is intentional and usable.
- [x] Tests, lint, typecheck, and build pass.

**Dependencies:** Task 6
**Files likely touched:** `[id]/stok/page.tsx`, `[id]/_hooks/useStok.ts`, `[id]/_components/StokTable.tsx`, `[id]/_components/MutasiStokTable.tsx`
**Estimated scope:** M (4 files)

## Checkpoint 2 — Flow 23 Complete

- [x] Product → purchase multi-item → stock increase → cashbook Kredit works end-to-end.
- [x] Duplicate invoice, insufficient balance, retry, and reversal scenarios pass.
- [x] Unit detail links to product, purchase, and stock subroutes without becoming more monolithic.
- [x] Full quality commands and responsive/keyboard browser checks pass.

---

## Phase 3 — Cashbook Audit

### Task 8: Build cashbook summary and ledger

**Description:** Add typed API/hook behavior and Pengurus cashbook screen with authoritative summary and deterministic ledger filters.

**Acceptance criteria:**

- [x] Summary renders server saldo, total Debit, total Kredit, as-of, and calculation version.
- [x] Ledger filters period, unit, category, side, actor, search, and page on the server.
- [x] Rows clearly identify source and reversal status.
- [x] Frontend never recalculates authoritative running balances.

**Verification:**

- [x] Simpanan Debit and purchase Kredit scenarios appear with correct source references.
- [x] Stale tenant/unit data is cleared before reload.
- [x] Tests, lint, typecheck, build, and browser smoke test pass.

**Dependencies:** Task 7
**Files likely touched:** `pengurus/buku-kas/page.tsx`, `pengurus/buku-kas/_hooks/useBukuKas.ts`, `pengurus/buku-kas/_components/BukuKasSummary.tsx`, `pengurus/buku-kas/_components/BukuKasTable.tsx`, `_config/nav.ts`
**Estimated scope:** M (5 files)

### Task 9: Add cashbook source detail and Pengawas mode

**Description:** Implement Flow 24 source-detail routing and restricted Pengawas presentation, including the missing reversal source branch.

**Acceptance criteria:**

- [x] `Simpanan`, `Pembelian`, `Penjualan`, and `Pembalikan` detail variants are exhaustive.
- [x] Pengawas mode is read-only, has no export action, and visibly renders server watermark metadata.
- [x] Deep links cannot escape authorized cooperative/unit scope.
- [x] No direct Buku Kas mutation action exists.

**Verification:**

- [x] Access helper tests cover Pengurus, Pengelola, and Pengawas.
- [x] Reversal detail links original entry, reason, actor, and time.
- [x] Keyboard, responsive, lint, typecheck, and build checks pass.

**Dependencies:** Task 8
**Files likely touched:** `pengurus/buku-kas/_components/BukuKasDetailDialog.tsx`, `pengurus/buku-kas/_components/PengawasWatermark.tsx`, `pengurus/buku-kas/page.tsx`, `lib/retail-helpers.ts`, `lib/retail.test.mjs`
**Estimated scope:** M (5 files)

## Checkpoint 3 — Flow 22/24 Complete

- [x] Buku Kas is append-only and every row resolves to an authorized source detail.
- [x] Pengurus/Pengawas differences match Flow 24.
- [x] Reversal branch closes G11.
- [x] Full quality commands and browser checks pass.

---

## Phase 4 — Sales and Profit

### Task 10: Implement sales, HPP, and profit mock contract

**Description:** Add sale creation/list/detail/reversal to the mock using weighted-average moving cost captured at sale time.

**Acceptance criteria:**

- [x] Sale atomically decreases stock, adds Debit Buku Kas, captures HPP, and returns profit.
- [x] Insufficient stock, invalid price, unauthorized unit, and idempotency conflict cause no partial state change.
- [x] Sale reversal restores stock and creates linked Kredit cashbook/reversal records.
- [x] Historical HPP/profit do not change after later purchases.

**Verification:**

- [x] RED contract scenarios prove weighted-average calculations before implementation.
- [x] Multi-purchase/multi-sale/reversal scenarios reconcile stock and cash.
- [x] Existing and new tests, node check, lint, typecheck, and build pass.

**Dependencies:** Task 9
**Files likely touched:** `mock/mock-api.mjs`, `tasks/test-retail.ps1`, `lib/retail.test.mjs`, `types/retail.ts`
**Estimated scope:** M (4 files)

### Task 11: Build sales UI and reversal

**Description:** Add sale entry, history, detail, HPP/profit display, and authorized reversal using shared product selection patterns.

**Acceptance criteria:**

- [x] Sale form defaults to active selling price, validates stock/quantity, and supports authorized transaction-price override.
- [x] Detail distinguishes revenue, HPP, and profit returned by API.
- [x] Success refreshes sale, stock, cashbook, and unit summary data.
- [x] Reversal is permission-gated and preserves original sale.

**Verification:**

- [x] Double-submit is idempotent and insufficient-stock feedback identifies item.
- [x] Selling two units from stock ten leaves eight in the UI after server refresh.
- [x] Tests, lint, typecheck, build, and browser smoke test pass.

**Dependencies:** Task 10
**Files likely touched:** `[id]/penjualan/page.tsx`, `[id]/penjualan/baru/page.tsx`, `[id]/_hooks/usePenjualan.ts`, `[id]/_components/PenjualanForm.tsx`, `[id]/_components/PenjualanDetailDialog.tsx`
**Estimated scope:** M (5 files)

## Checkpoint 4 — Retail Cycle Complete

- [x] Purchase increases stock and credits cash; sale decreases stock and debits cash.
- [x] HPP/profit are backend/mock-authoritative and historically stable.
- [x] Purchase/sale reversals reconcile stock and cash without deleting originals.
- [x] Full quality commands and browser checks pass.

---

## Phase 5 — Integration and Completion

### Task 12: Add supplier management UI

**Description:** Add optional supplier directory/create/edit/deactivate while preserving free-text supplier input for purchase MVP compatibility.

**Acceptance criteria:**

- [x] Supplier list is tenant-scoped, searchable, paginated, and status-filtered.
- [x] Purchase form can choose a supplier or use a free-text name, never requiring both.
- [x] Deactivation preserves purchase history and blocks new selection.

**Verification:**

- [x] Existing free-text purchases still display correctly.
- [x] Validation and conflict states are accessible.
- [x] Tests, lint, typecheck, and build pass.

**Dependencies:** Task 11
**Files likely touched:** `pengurus/pemasok/page.tsx`, `pengurus/pemasok/_hooks/usePemasok.ts`, `pengurus/pemasok/_components/PemasokTable.tsx`, `pengurus/pemasok/_components/PemasokFormDialog.tsx`, `_config/nav.ts`
**Estimated scope:** M (5 files)

### Task 13: Integrate the shared retail feature into Pengelola workspace

> **Dilewati atas permintaan pengguna:** workspace tambah/ubah/konversi Anggota–Pengelola dimiliki rekan tim. Implementasi retail tidak mengubah area tersebut dan tidak membuat shell pesaing.

**Description:** Confirm the colleague-owned route/session/navigation interfaces and mount retail features through one adapter. Do not create a competing shell.

**Acceptance criteria:**

- [ ] Adapter derives assigned unit and effective permissions from colleague-provided context.
- [ ] Pengelola cannot select, request, or deep-link another unit.
- [ ] Missing assignment, inactive unit, and denied permission have explicit states.
- [ ] Only adapter/route/navigation integration files in the colleague workspace are changed.

**Verification:**

- [ ] Pengurus behavior remains unchanged.
- [ ] Pengelola performs only delegated catalog/purchase/sale actions for its assigned unit.
- [ ] Tests, lint, typecheck, build, and browser role smoke tests pass.

**Dependencies:** Task 12 and confirmed colleague integration interface
**Blocked by:** final Pengelola route prefix, session type, assigned-unit shape, navigation extension mechanism
**Files likely touched:** exact paths confirmed at integration time, maximum 3 files
**Estimated scope:** S–M (up to 3 files)

### Task 14: Complete accessibility, responsive, regression, and handoff verification

**Description:** Exercise every retail path across roles and breakpoints, fix only identified feature defects, and reconcile API documentation with executable mock behavior.

**Acceptance criteria:**

- [x] Loading, empty, filtered-empty, error, unauthorized, forbidden, stale-tenant, insufficient-balance, insufficient-stock, and conflict states are covered.
- [x] Dialogs/forms/tables work by keyboard with visible focus and correct focus restoration.
- [x] Screens work at 320px, 768px, 1024px, and 1440px.
- [x] API docs, types, mock responses, and UI assumptions agree for G1–G12.

**Verification:**

- [x] `pnpm test` passes without skipped/deleted tests.
- [x] `pnpm lint`, `npx tsc --noEmit`, and `pnpm build` pass.
- [x] Focused retail contract script passes.
- [x] Browser console has no unexpected errors and network has no unexpected failures.

**Dependencies:** Tasks 1–13
**Files likely touched:** focused feature files based only on defects found; `docs/api/08-gap-analysis-retail.md`, `docs/api/09-retail-endpoints.md`
**Estimated scope:** M, split into correction slices of at most 5 files

## Completion Checkpoint

- [x] Every row G1–G12 has code, mock contract evidence, and UI evidence where applicable.
- [x] Backend Go and SQL remain untouched.
- [x] Existing `/unit-kerja`, Simpanan, Unit Usaha, auth, and member behavior remains compatible.
- [x] No stock or Buku Kas direct-mutation escape hatch exists.
- [x] All automated and browser verification passes.
- [x] Changes are ready for code review and backend-team handoff.
