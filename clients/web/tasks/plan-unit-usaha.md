# Implementation Plan: Unit Usaha & Dana Koperasi

## 1. Overview

Build the frontend and mock-backed API contract for managing cooperative business units (`Unit Usaha`), recording their income and expense transactions, and showing Pengurus an authoritative cooperative-fund summary. Pengurus retains full visibility and authority. An active Pengelola may be assigned to exactly one unit and may operate only that unit according to delegated permissions.

Backend Go handlers and database migrations are explicitly out of scope. The frontend contract and mock server define the behavior expected from the backend team.

This plan is separate from the existing Simpanan plan in `tasks/plan.md` and does not replace or modify it.

## 2. Capability Map and Build Order

| Module | Responsibility | Depends on |
|---|---|---|
| `unit-usaha-directory` | Unit CRUD, status, detail, and Pengelola assignment | Existing Pengurus session and Pengelola contracts |
| `pengelola-workspace` | Minimal integration into the colleague-owned Pengelola workspace | Directory contracts and colleague integration points |
| `unit-usaha-transactions` | Auditable income/expense ledger shared by Pengurus and authorized Pengelola | Directory and minimal Pengelola integration |
| `cooperative-fund-summary` | Server-calculated total fund and reconciled component breakdown | Unit ledger and existing savings aggregate |

Build order:

1. Contract and frontend types
2. Mock behavior
3. API client and hooks
4. Pengurus unit directory and detail
5. Shared unit transaction UI
6. Minimal Pengelola integration
7. Cooperative fund summary
8. Cross-role and accessibility verification

## 3. Baseline and Constraints

- Stack: Next.js 16.3.5 App Router, React 19.2.8, TypeScript 5, Tailwind CSS 4.
- Existing role areas use client-side session hooks and role-specific shells.
- `unit_kerja` already stores name, type, description, address, and active status.
- `pengelola.id_unit_kerja` already models one assigned unit per Pengelola.
- `hak_akses_pengelola` already models delegated permissions.
- Existing unit endpoints are read-only dropdown contracts and must remain backward compatible.
- Existing Simpanan code owns member-savings detail; this initiative consumes only its aggregate.
- The colleague-owned Pengelola workspace must not be duplicated or broadly edited.
- Before implementation, read the relevant local Next.js 16 documentation under `node_modules/next/dist/docs/`, as required by `AGENTS.md`.

## 4. Architecture Decisions

### A1. Additive management API

Keep existing `/unit-kerja` dropdown behavior unchanged. Add management endpoints under `/koperasi/:idKoperasi/unit-usaha`. The backend may map these resources to the current `unit_kerja` table without exposing that storage detail.

### A2. Backend-authoritative authorization

The UI uses permissions to present actions, but every request remains subject to backend authorization. A hidden control is not treated as a security boundary. Required permission states:

- `unit_usaha.view`
- `unit_usaha.manage`
- `unit_usaha.transaksi.view`
- `unit_usaha.transaksi.create`
- `unit_usaha.transaksi.reverse`
- `dana_koperasi.view`

Pengurus has cooperative-wide authority. Pengelola is restricted to its assigned unit and delegated actions.

### A3. Immutable posted transactions

Posted financial transactions are not edited or hard-deleted. Corrections use a reversal endpoint that records actor, reason, timestamp, and the original transaction. Creation and reversal require an `Idempotency-Key`.

### A4. Server-calculated money

The frontend never derives authoritative balances or `total_dana_koperasi`. It formats integer Rupiah values returned by the API. The fund endpoint provides member savings, unit operational funds, internal elimination, calculation version, and an `as_of` timestamp.

### A5. Shared transaction presentation

Transaction components receive an explicit access object instead of inspecting roles internally:

```ts
interface UnitTransactionAccess {
  mode: "pengurus" | "pengelola";
  unitId: number | null;
  canView: boolean;
  canCreate: boolean;
  canReverse: boolean;
}
```

This allows the colleague-owned Pengelola workspace to mount the shared ledger without duplicating it.

### A6. Minimal Pengelola integration

Do not build a second Pengelola shell, session system, or role-switch implementation. Add only:

- the Unit Usaha transaction navigation entry expected by this feature;
- an adapter from the colleague-provided session to `UnitTransactionAccess`;
- assigned-unit and permission guards;
- the shared ledger and transaction form.

If the colleague's final route or session interface differs, adapt at one integration boundary rather than changing shared components.

## 5. Routes and Screens

### Pengurus

- `/dashboard/pengurus/unit-usaha` — searchable/filterable directory, create unit.
- `/dashboard/pengurus/unit-usaha/[id]` — summary, assigned Pengelola, transaction ledger, record/reverse actions.
- `/dashboard/pengurus/dana` — total fund headline and reconciled breakdown.

### Pengelola

The final route follows the colleague-owned workspace. This plan supplies a shared feature entry that expects the active Pengelola's assigned unit and permissions. No independent shell route is prescribed until that integration contract is available.

## 6. API Contract Inventory

All responses use the existing `{ success, data | error, meta? }` envelope and integer Rupiah values.

### Required endpoint-list deliverable

Before implementing mock or UI code, create `docs/api/07-unit-usaha-endpoints.md` using `docs/api/06-pengurus-endpoints.md` as the structural reference. The document must be usable as a standalone backend-team handoff and include:

1. title and frontend consumer/route scope;
2. a numbered summary table with **Method & Path**, **Status** (`Baru/Ubah`, `wajib/opsional`), and **Kegunaan**;
3. endpoints grouped by domain (Unit Usaha, Pengelola assignment, transactions, and cooperative funds);
4. authentication and required permission for every endpoint;
5. query parameters, request bodies, response examples, pagination metadata, and error codes;
6. authorization rules distinguishing Pengurus from assigned Pengelola;
7. idempotency and reversal behavior for financial mutations;
8. compatibility notes explaining that the existing read-only `/unit-kerja` dropdown contract remains unchanged;
9. a final implementation checklist for the backend team.

The endpoint list below is the planning baseline; the numbered API document is the authoritative output of Task 1.

### Unit Usaha

| Method | Path | Purpose |
|---|---|---|
| GET | `/koperasi/:idKoperasi/unit-usaha` | Search/filter/paginate units |
| POST | `/koperasi/:idKoperasi/unit-usaha` | Create unit |
| GET | `/koperasi/:idKoperasi/unit-usaha/:idUnit` | Unit detail |
| PATCH | `/koperasi/:idKoperasi/unit-usaha/:idUnit` | Partial edit or activate/deactivate |
| GET | `/koperasi/:idKoperasi/unit-usaha/:idUnit/ringkasan` | Server-calculated unit balance and period totals |

List query: `q`, `jenis`, `status`, `page`, `limit`.

### Pengelola assignment

| Method | Path | Purpose |
|---|---|---|
| GET | `/koperasi/:idKoperasi/pengelola?status=Aktif` | Assignment options |
| PATCH | `/koperasi/:idKoperasi/pengelola/:idPengelola` | Assign/move with `id_unit_usaha` |
| GET | `/me/pengelola` | Own assigned unit and effective permissions |

An active Pengelola can have at most one assigned unit. Moving between units is atomic and audited.

### Unit transactions

| Method | Path | Purpose |
|---|---|---|
| GET | `/koperasi/:idKoperasi/unit-usaha/kategori-transaksi` | Backend-provided category options |
| GET | `/koperasi/:idKoperasi/unit-usaha/transaksi` | Pengurus cross-unit ledger |
| GET | `/koperasi/:idKoperasi/unit-usaha/:idUnit/transaksi` | Unit-scoped ledger |
| POST | `/koperasi/:idKoperasi/unit-usaha/:idUnit/transaksi` | Record income/expense |
| GET | `/koperasi/:idKoperasi/unit-usaha/:idUnit/transaksi/:idTransaksi` | Transaction detail |
| POST | `/koperasi/:idKoperasi/unit-usaha/:idUnit/transaksi/:idTransaksi/reversal` | Auditable correction |

Ledger query: `jenis`, `id_kategori`, `dari`, `sampai`, `q`, `page`, `limit`.

### Cooperative funds

| Method | Path | Purpose |
|---|---|---|
| GET | `/koperasi/:idKoperasi/dana/ringkasan?as_of=YYYY-MM-DD` | Authoritative total and breakdown |

Reconciliation contract:

```text
total_dana_koperasi
= total_simpanan_anggota
  + dana_operasional_unit_usaha
  - eliminasi_internal
```

The API returns `versi_perhitungan`; the frontend displays but does not recreate this formula.

## 7. UX and State Requirements

Every screen must handle:

- loading skeletons;
- informative empty states;
- network and API errors with retry;
- `401` session expiry;
- `403` permission denial;
- active cooperative changes without showing stale prior-tenant data;
- mobile layouts at 320px and table overflow where needed;
- keyboard-operable dialogs and forms;
- focus restoration after dialogs close.

Unit deactivation requires confirmation and explains that historical transactions remain available. Posted transaction reversal requires a non-empty reason and a second confirmation.

## 8. Testing Strategy

Commands from `clients/web`:

```powershell
pnpm test
pnpm lint
npx tsc --noEmit
pnpm build
node mock/mock-api.mjs
```

Test layers:

1. Pure Node tests for query serialization, permission/access derivation, money formatting reuse, and fund reconciliation display guards.
2. Mock contract tests for tenant isolation, CRUD, one-unit assignment, delegated access, pagination, idempotency, reversal, and authoritative summaries.
3. Typecheck, lint, and production build after each vertical slice.
4. Browser verification for Pengurus and Pengelola paths, keyboard access, responsive behavior, and console/network errors.

Do not add a component-test dependency without approval.

## 9. Delivery Phases

### Phase 1 — Contract foundation

- Define endpoint documentation, frontend types, and permission constants.
- Implement mock state and contract tests.
- Add the API client and focused hooks.

### Checkpoint 1

- Contract examples are internally consistent.
- Mock tests prove tenant and role isolation.
- Typecheck, lint, tests, and build pass.

### Phase 2 — Pengurus unit management

- Add navigation and the unit directory.
- Add detail, unit summary, and Pengelola assignment.

### Checkpoint 2

- Pengurus can complete unit CRUD and assignment against the mock.
- Existing `/unit-kerja` consumers remain unchanged.
- Responsive and keyboard checks pass.

### Phase 3 — Shared transaction ledger

- Add the ledger, filters, detail, record, idempotent retry, and reversal flows.
- Integrate the shared feature minimally into the colleague-owned Pengelola workspace.

### Checkpoint 3

- Pengurus sees all units.
- Pengelola sees only the assigned unit and delegated actions.
- Reversal preserves history and totals refresh from server responses.

### Phase 4 — Cooperative fund summary

- Add the authoritative headline and breakdown page.
- Verify cross-screen amounts and stale-state protections.

### Completion checkpoint

- All approved success criteria pass.
- No backend Go/database files or colleague-owned architecture were duplicated.
- The feature is ready for code review and backend contract handoff.

## 10. Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Colleague's Pengelola API/session differs | Merge conflict or duplicated auth | Keep one small adapter boundary; confirm interface before integration task |
| Existing `unit_kerja` and new `unit_usaha` naming diverge | Contract confusion | Document additive alias and mapping; do not change dropdown consumers |
| Savings are counted again inside unit funds | Incorrect headline | Backend returns authoritative total plus `eliminasi_internal` and calculation version |
| Retried transaction creates duplicates | Financial inconsistency | Stable client-generated idempotency key and payload-hash contract |
| Pengelola attempts another unit ID | Cross-unit data exposure | Backend derives/validates assigned unit; UI never treats route filtering as authorization |
| Reversal and original appear as duplicate spending | Misleading ledger | Explicit statuses, linked reversal detail, and server-calculated net totals |
| Large existing mock server becomes fragile | Regression risk | Add focused contract tests before UI work and keep domain helpers isolated where practical |

## 11. Open Integration Point

Before the Pengelola integration task starts, confirm with the colleague:

1. final Pengelola route prefix;
2. session hook/type name;
3. shape of assigned unit and effective permissions;
4. navigation extension mechanism.

This does not block Pengurus directory, mock contracts, shared transaction components, or fund-summary work.
