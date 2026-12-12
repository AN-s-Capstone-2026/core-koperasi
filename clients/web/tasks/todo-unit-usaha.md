# Task List: Unit Usaha & Dana Koperasi

Plan: `tasks/plan-unit-usaha.md`

Verification commands run from `clients/web`:

```powershell
pnpm test
pnpm lint
npx tsc --noEmit
pnpm build
```

Do not modify backend Go/database code. Do not duplicate the colleague-owned Pengelola workspace.

---

## Phase 1 — Contract Foundation

### Task 1: Define API contract and frontend types

**Description:** Create a standalone numbered list of all endpoints needed by the feature in `docs/api/07-unit-usaha-endpoints.md`, following the organization and level of detail in `docs/api/06-pengurus-endpoints.md`. Cover the additive Unit Usaha, transaction, Pengelola-assignment, and cooperative-fund contracts, then add matching TypeScript contracts.

**Acceptance criteria:**

- [x] Every endpoint has method, path, permission, query/body shape, success response, and relevant error codes.
- [x] The document starts with a numbered summary table containing **Method & Path**, **Status** (`Baru/Ubah`, `wajib/opsional`), and **Kegunaan**, matching the reference document's format.
- [x] Detailed sections group endpoints by Unit Usaha, Pengelola assignment, transactions, and cooperative funds, with JSON examples and backend implementation notes.
- [x] The document ends with a backend-team implementation checklist covering authorization, tenant isolation, idempotency, reversal, and fund reconciliation.
- [x] Existing `/unit-kerja` dropdown behavior is explicitly preserved.
- [x] Types cover units, assigned Pengelola, categories, transactions, reversal, summaries, pagination, and access context.
- [x] Fund types include `as_of`, savings breakdown, per-unit funds, internal elimination, and calculation version.

**Verification:**

- [x] Contract reviewed side-by-side with `docs/api/06-pengurus-endpoints.md` and against `ApiSuccessResponse`, `ApiErrorResponse`, and `MetaPagination` conventions.
- [x] `npx tsc --noEmit` passes.

**Dependencies:** None

**Files likely touched:**

- `docs/api/07-unit-usaha-endpoints.md`
- `types/unit-usaha.ts`

**Estimated scope:** S (2 files)

---

### Task 2: Implement mock contracts and focused contract tests

**Description:** Add tenant-scoped in-memory unit, category, transaction, reversal, assignment, and fund-summary behavior to the mock server. Add a focused test script before building UI.

**Acceptance criteria:**

- [x] Unit list/CRUD, status, detail, and assignment follow Task 1.
- [x] One Pengelola cannot be assigned to multiple units concurrently.
- [x] Transaction creation and reversal honor `Idempotency-Key`; same key plus different payload is rejected.
- [x] Pengelola requests cannot read or write another unit.
- [x] Fund summary reconciles server-side and includes internal elimination.

**Verification:**

- [x] `node --check mock/mock-api.mjs` passes.
- [x] Focused contract script passes CRUD, tenant isolation, role isolation, idempotency, reversal, and summary assertions.
- [x] Existing Simpanan mock tests still pass.

**Dependencies:** Task 1

**Files likely touched:**

- `mock/mock-api.mjs`
- `tasks/test-unit-usaha.ps1`

**Estimated scope:** M (2 files)

---

### Task 3: Add API client and data hooks

**Description:** Implement typed API functions and hooks for units, transactions, assignment options, and fund summary. Follow existing `request`/`safeJson`, cancellation, and active-cooperative patterns.

**Acceptance criteria:**

- [x] Components do not call `fetch` directly.
- [x] Network failures normalize to the existing error envelope.
- [x] Hooks expose loading, error, reload, and action states without setting state after unmount.
- [x] Changing the active cooperative clears old data before requesting the new tenant.
- [x] Transaction retries reuse the key only for an identical payload intent.

**Verification:**

- [x] `npx tsc --noEmit` passes.
- [x] `npx eslint lib/unit-usaha.ts app/dashboard/pengurus/unit-usaha` passes for created paths.
- [x] Pure helper tests pass via `pnpm test`.

**Dependencies:** Tasks 1–2

**Files likely touched:**

- `lib/unit-usaha.ts`
- `lib/unit-usaha.test.mjs`
- `app/dashboard/pengurus/unit-usaha/_hooks/useUnitUsaha.ts`
- `app/dashboard/pengurus/unit-usaha/_hooks/useTransaksiUnit.ts`
- `app/dashboard/pengurus/unit-usaha/_hooks/useRingkasanDana.ts`

**Estimated scope:** M (5 files)

---

## Checkpoint 1 — Contract foundation

- [x] Endpoint documentation and TypeScript types agree.
- [x] Mock contract tests pass.
- [x] Existing tests pass.
- [x] Typecheck, lint, and build pass.
- [x] Review the API contract before beginning UI work.

---

## Phase 2 — Pengurus Unit Management

### Task 4: Add Unit Usaha navigation and directory

**Description:** Add the Pengurus navigation entry and directory page with search, filters, pagination, informative states, and create-unit flow.

**Acceptance criteria:**

- [ ] Search, type, status, and page are sent to the mock API rather than filtering a full client-side dataset.
- [ ] Table shows unit identity, status, balance, assigned Pengelola, and transaction activity.
- [ ] Create form validates required fields and displays backend validation/conflict messages.
- [ ] Loading, empty, filtered-empty, error, and forbidden states are distinct.

**Verification:**

- [ ] Keyboard-only create-dialog flow works and focus returns to its trigger.
- [ ] Layout works at 320px, 768px, 1024px, and 1440px.
- [ ] `pnpm lint`, `npx tsc --noEmit`, and `pnpm build` pass.

**Dependencies:** Task 3

**Files likely touched:**

- `app/dashboard/pengurus/_config/nav.ts`
- `app/dashboard/pengurus/unit-usaha/page.tsx`
- `app/dashboard/pengurus/unit-usaha/_components/UnitUsahaTable.tsx`
- `app/dashboard/pengurus/unit-usaha/_components/UnitUsahaFilters.tsx`
- `app/dashboard/pengurus/unit-usaha/_components/UnitUsahaFormDialog.tsx`

**Estimated scope:** M (5 files)

---

### Task 5: Add unit detail, status management, and Pengelola assignment

**Description:** Build the unit detail route with server summary cards, editable master data, deactivation confirmation, and assignment/move flow for active Pengelola.

**Acceptance criteria:**

- [ ] Summary cards render only API-calculated values.
- [ ] Assignment options are Pengelola records, not Anggota records.
- [ ] Moving an already assigned Pengelola requires explicit confirmation.
- [ ] Deactivation preserves historical transactions and explains its effect.
- [ ] Forbidden and not-found states do not expose stale unit data.

**Verification:**

- [ ] Assignment and move behavior pass against the mock contract.
- [ ] Dialogs support Escape, focus containment, and trigger-focus restoration.
- [ ] `pnpm lint`, `npx tsc --noEmit`, and `pnpm build` pass.

**Dependencies:** Task 4

**Files likely touched:**

- `app/dashboard/pengurus/unit-usaha/[id]/page.tsx`
- `app/dashboard/pengurus/unit-usaha/_components/UnitUsahaSummary.tsx`
- `app/dashboard/pengurus/unit-usaha/_components/PengelolaAssignmentDialog.tsx`
- `app/dashboard/pengurus/unit-usaha/_components/UnitUsahaStatusDialog.tsx`
- `app/dashboard/pengurus/unit-usaha/_hooks/useUnitUsahaDetail.ts`

**Estimated scope:** M (5 files)

---

## Checkpoint 2 — Unit management

- [ ] Pengurus can create, edit, activate/deactivate, and inspect a unit.
- [ ] Pengurus can assign or move one Pengelola to one unit.
- [ ] Existing `/unit-kerja` dropdown consumers still behave unchanged.
- [ ] Responsive, keyboard, typecheck, lint, and build checks pass.

---

## Phase 3 — Shared Unit Transactions

### Task 6: Build shared transaction ledger and detail

**Description:** Add server-filtered transaction history and detail UI that can run in Pengurus or Pengelola mode through `UnitTransactionAccess`.

**Acceptance criteria:**

- [ ] Filters cover unit (Pengurus only), type, category, date range, search, and pagination.
- [ ] Ledger clearly distinguishes recorded and reversed transactions.
- [ ] Detail identifies recorder, role, unit, reference, category, and linked reversal.
- [ ] Pengelola mode cannot select or deep-link another unit through component props.

**Verification:**

- [ ] Filter and pagination queries match the API contract.
- [ ] Table remains usable on mobile through intentional overflow/responsive layout.
- [ ] `pnpm lint`, `npx tsc --noEmit`, and `pnpm build` pass.

**Dependencies:** Tasks 3 and 5

**Files likely touched:**

- `app/dashboard/pengurus/unit-usaha/_components/TransactionAccessContext.tsx`
- `app/dashboard/pengurus/unit-usaha/_components/UnitTransactionTable.tsx`
- `app/dashboard/pengurus/unit-usaha/_components/UnitTransactionFilters.tsx`
- `app/dashboard/pengurus/unit-usaha/_components/UnitTransactionDetailDialog.tsx`
- `app/dashboard/pengurus/unit-usaha/[id]/page.tsx`

**Estimated scope:** M (5 files)

---

### Task 7: Add idempotent record and reversal flows

**Description:** Add category loading, transaction form, confirmation, stable idempotency intent, success feedback, and Pengurus-only reversal.

**Acceptance criteria:**

- [ ] Amount is a positive integer Rupiah value; categories come from the API.
- [ ] Double-submit and retry cannot create duplicate transactions.
- [ ] Posted entries cannot be directly edited or deleted.
- [ ] Reversal requires a reason, confirmation, and `unit_usaha.transaksi.reverse`.
- [ ] Success refreshes unit summary, ledger, and relevant fund data from APIs.

**Verification:**

- [ ] Repeated identical key/payload replays one result; different payload with the same key is rejected.
- [ ] Pengelola without create permission sees a meaningful read-only state.
- [ ] Pengelola never receives the reversal action.
- [ ] `pnpm test`, `pnpm lint`, `npx tsc --noEmit`, and `pnpm build` pass.

**Dependencies:** Task 6

**Files likely touched:**

- `app/dashboard/pengurus/unit-usaha/_components/UnitTransactionForm.tsx`
- `app/dashboard/pengurus/unit-usaha/_components/UnitTransactionConfirmation.tsx`
- `app/dashboard/pengurus/unit-usaha/_components/UnitTransactionReversalDialog.tsx`
- `app/dashboard/pengurus/unit-usaha/_hooks/useTransactionCategories.ts`
- `lib/unit-usaha.ts`

**Estimated scope:** M (5 files)

---

### Task 8: Integrate minimally with the colleague-owned Pengelola workspace

**Description:** Confirm the colleague's route/session/navigation interfaces, then mount the shared ledger for the assigned unit through a small adapter. Do not create or replace their shell.

**Acceptance criteria:**

- [ ] Integration consumes the colleague-provided assigned unit and effective permissions.
- [ ] Only the feature route/navigation entry, adapter, and shared feature mount are added.
- [ ] Missing assignment, inactive Pengelola, and permission-denied states are explicit.
- [ ] No Pengelola can request a different unit through UI-controlled IDs.

**Verification:**

- [ ] Pengurus behavior remains unchanged.
- [ ] Pengelola can view/create only as delegated for the assigned unit.
- [ ] `pnpm lint`, `npx tsc --noEmit`, and `pnpm build` pass.

**Dependencies:** Task 7 and availability of the colleague integration interface

**Files likely touched:**

- Colleague-defined Pengelola navigation file
- Colleague-defined Pengelola feature route
- `app/dashboard/pengelola/.../UnitUsahaTransactionAdapter.tsx` (exact path confirmed at integration time)

**Estimated scope:** S (up to 3 files)

---

## Checkpoint 3 — Transaction delegation

- [ ] Pengurus sees and manages transactions across all units.
- [ ] Pengelola is confined to one assigned unit and delegated actions.
- [ ] Reversal preserves the original record and refreshes server summaries.
- [ ] Idempotency and authorization contract tests pass.
- [ ] Browser console and network panel show no unexpected errors.

---

## Phase 4 — Cooperative Fund Summary

### Task 9: Build the Pengurus cooperative-fund page

**Description:** Add a Pengurus-only fund page with the authoritative headline, savings breakdown, unit balances, internal elimination, calculation metadata, and as-of control.

**Acceptance criteria:**

- [ ] Headline comes directly from `total_dana_koperasi`.
- [ ] Savings display Pokok, Wajib, Sukarela, and total.
- [ ] Unit funds show total and per-unit balances.
- [ ] Internal elimination and calculation timestamp/version are visible and understandable.
- [ ] The frontend does not recompute the authoritative headline.

**Verification:**

- [ ] Mock scenarios cover zero funds, multiple units, internal elimination, and partial service failure.
- [ ] Currency values remain integer-based and consistently formatted.
- [ ] `pnpm lint`, `npx tsc --noEmit`, and `pnpm build` pass.

**Dependencies:** Tasks 3 and 7

**Files likely touched:**

- `app/dashboard/pengurus/_config/nav.ts`
- `app/dashboard/pengurus/dana/page.tsx`
- `app/dashboard/pengurus/dana/_components/FundHeadline.tsx`
- `app/dashboard/pengurus/dana/_components/FundBreakdown.tsx`
- `app/dashboard/pengurus/dana/_components/UnitFundTable.tsx`

**Estimated scope:** M (5 files)

---

### Task 10: Complete cross-feature accessibility and regression verification

**Description:** Exercise the full feature across roles and breakpoints, close accessibility/state gaps, and prepare the API handoff notes for the backend team.

**Acceptance criteria:**

- [ ] Loading, empty, error, forbidden, expired-session, and stale-tenant states are covered.
- [ ] Interactive flows are keyboard accessible with visible focus and correct dialog focus behavior.
- [ ] Screens work at 320px, 768px, 1024px, and 1440px.
- [ ] API handoff identifies every endpoint, permission, idempotency rule, and authoritative calculation.
- [ ] No backend or unrelated Simpanan behavior is modified.

**Verification:**

- [ ] `pnpm test` passes.
- [ ] `pnpm lint` passes.
- [ ] `npx tsc --noEmit` passes.
- [ ] `pnpm build` passes.
- [ ] Real-browser smoke test passes with no console errors or failed unexpected requests.

**Dependencies:** Tasks 8–9

**Files likely touched:**

- Focused feature files only, based on defects found
- `docs/api/07-unit-usaha-endpoints.md`

**Estimated scope:** S–M (maximum 5 focused files per correction slice)

---

## Completion Checkpoint

- [ ] All capability acceptance criteria are met.
- [ ] Pengurus retains full oversight after delegation.
- [ ] Pengelola is modeled independently from Anggota and restricted to one unit.
- [ ] Cooperative funds are authoritative and transparently reconciled.
- [ ] Existing Simpanan plan files remain intact.
- [ ] Changes are ready for code review and backend-team handoff.
