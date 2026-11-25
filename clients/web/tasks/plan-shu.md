# Implementation Plan: Informasi Dasar SHU Frontend

## Overview

Membangun frontend informasi dasar SHU untuk Pengurus dalam dua minggu. Pekerjaan mencakup kontrak endpoint untuk tim backend, tipe dan client API, mock server, penyempurnaan pencatatan transaksi anggota pada Toko, serta halaman laporan berdasarkan periode. Frontend tidak menghitung penghasilan bersih atau nominal pembagian SHU.

Dokumen acuan:

- `../../docs/intent/shu-frontend.md`
- `../SPEC-MAP-shu.md`
- `../SPEC-shu-data-foundation.md`
- `../SPEC-retail-member-activity.md`
- `../SPEC-shu-reporting.md`
- `../SPEC-future-role-design.md`

Task rinci: [`todo-shu.md`](todo-shu.md).

## Scope

### Included

- Kontrak endpoint informasi dasar SHU.
- Tipe TypeScript, helper periode/query, dan API client.
- Mock endpoint dan seed untuk ringkasan, unit Toko, serta kontribusi anggota.
- Verifikasi dan penyempurnaan alur penjualan anggota yang sudah ada.
- Halaman `/dashboard/pengurus/shu` dengan ringkasan, tabel unit, tabel anggota, dan detail anggota.
- Loading, empty, partial-error, retry, responsive, dan accessibility state.
- Handoff endpoint kepada tim backend.

### Excluded

- Backend Go, database, dan migrasi.
- Perhitungan penghasilan bersih di browser.
- Rumus, bobot, atau nominal pembagian SHU.
- Unit usaha selain Toko.
- Implementasi dashboard Pengawas/Pengelola.
- Ekspor laporan dan workflow pengesahan.

## Architecture Decisions

1. **Contract-first:** `docs/api/10-shu-information-endpoints.md` diselesaikan lebih awal agar tim backend dapat bekerja paralel.
2. **Backend-owned aggregates:** pendapatan, HPP, beban, penghasilan bersih, aktivitas anggota, dan simpanan sukarela dikirim backend/mock sebagai agregat.
3. **One applied period:** seluruh section memakai `tanggal_mulai` dan `tanggal_selesai` yang sama; periode aktif dipertahankan pada URL.
4. **Independent server state:** ringkasan, unit, dan anggota memakai hook/request terpisah agar partial failure dapat ditangani tanpa menghapus section lain.
5. **Server-side list operations:** pencarian, sorting, dan pagination anggota diteruskan ke API/mock.
6. **Existing retail flow first:** fitur penjualan anggota yang ada diaudit dan hanya dilengkapi bila ada gap; tidak dibuat ulang.
7. **Audit-preserving reversal:** transaksi dibalik tetap terlihat pada histori tetapi tidak masuk agregasi SHU.
8. **No new dependency:** gunakan React, Next.js, Tailwind, dan Node test runner yang sudah tersedia.
9. **Role extensibility without implementation:** komponen presentasi tidak membaca role langsung, tetapi dashboard Pengawas/Pengelola tetap di luar scope.

## Dependency Graph

```text
T1 API contract
 ├── T2 types + helpers + client
 │    └── T3 mock API + contract tests
 │         ├── T4 retail member gap completion
 │         └── T5 report shell + period + summary
 │              └── T6 unit income section
 │                   └── T7 member contribution list
 │                        └── T8 member detail + resilient states
 │                             └── T9 browser verification + handoff
 └── Backend team handoff can start after T1
```

T4 dapat berjalan paralel dengan T5 setelah T3 stabil. T6 dan T7 sebaiknya berurutan karena berbagi page composition dan periode aktif.

## Implementation Phases

### Phase 1 — Contract and Data Foundation

- T1: finalisasi kontrak API SHU.
- T2: tipe, helper, client API, dan unit tests.
- T3: mock endpoint, seed, dan contract tests.

**Checkpoint A:** kontrak siap diserahkan kepada backend; seluruh data dapat dikonsumsi tanpa UI laporan.

### Phase 2 — Retail Member Activity

- T4: audit baseline dan tutup gap transaksi anggota Toko.

**Checkpoint B:** penjualan umum/anggota dan reversal menghasilkan data sumber SHU yang tidak ambigu.

### Phase 3 — Reporting Slices

- T5: route, navigasi, periode, metadata, dan ringkasan.
- T6: rincian penghasilan per Toko.
- T7: daftar kontribusi anggota.
- T8: detail anggota serta state resilien.

**Checkpoint C:** alur utama berjalan end-to-end dengan mock.

### Phase 4 — Verification and Handoff

- T9: browser verification, accessibility/responsive pass, dan handoff backend.

**Checkpoint D:** seluruh acceptance criteria terpenuhi dan siap direview.

## Proposed Two-Week Schedule

| Hari | Fokus | Output |
|---|---|---|
| 1 | T1 | Kontrak endpoint siap handoff |
| 2–3 | T2 | Tipe, helper, client, tests |
| 4–5 | T3 | Mock API dan contract tests |
| 6 | Checkpoint A + T4 | Fondasi stabil, gap retail teridentifikasi/ditutup |
| 7 | T5 | Route, periode, metadata, ringkasan |
| 8 | T6 | Tabel penghasilan Toko |
| 9 | T7 | Tabel kontribusi anggota |
| 10 | T8–T9 | Detail, state, browser QA, handoff |

Jadwal mengasumsikan sepuluh hari kerja. Jika waktu tertekan, detail dialog anggota dapat dipersempit menjadi informasi minimum yang tetap memenuhi kontrak; ringkasan, tabel unit, dan tabel anggota tidak dipotong.

## Verification Strategy

Setiap task menjalankan verifikasi fokus. Pada checkpoint jalankan seluruh quality gate dari `clients/web`:

```powershell
pnpm test
pnpm exec tsc --noEmit
pnpm lint
pnpm build
node --check mock/mock-api.mjs
```

Browser verification dilakukan dengan mock server aktif:

```powershell
node mock/mock-api.mjs
pnpm dev
```

Viewport minimum: 320, 768, 1024, dan 1440 px.

## Backend Handoff

Handoff pertama dilakukan setelah T1 dan berisi:

- daftar endpoint prioritas;
- query periode dan pagination;
- response/error envelope;
- definisi pendapatan, HPP, beban, penghasilan bersih;
- aturan transaksi dibalik;
- agregasi transaksi anggota;
- agregasi simpanan sukarela;
- permission dan isolasi koperasi;
- contoh request/response dan seed skenario.

Frontend tetap memakai mock sampai endpoint backend tersedia. Penggantian mock dengan backend tidak boleh memerlukan perubahan komponen presentasi atau semantik tipe.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Tim backend terlambat menyepakati kontrak | Tinggi | Selesaikan T1 pada hari pertama; mock menjadi sumber integrasi sementara |
| Definisi “beban” berbeda antara frontend/backend | Tinggi | Dokumentasikan komponen dan versi perhitungan; jangan hitung ulang di frontend |
| `mock-api.mjs` sudah besar dan menjadi titik konflik | Tinggi | Perubahan terlokalisasi, dites per skenario, tidak melakukan refactor umum bersamaan |
| Baseline retail masih berupa perubahan belum committed | Tinggi | Audit sebelum edit; jangan menghapus/menimpa pekerjaan yang ada |
| Endpoint simpanan belum tersedia di backend | Sedang | Mock SHU mengagregasi seed simpanan; kontrak SHU tetap meminta agregat terpisah |
| Tabel anggota terlalu lebar di mobile | Sedang | Kelompok kolom, horizontal container, identitas tetap jelas, detail untuk rincian |
| Agregat antar-endpoint tidak konsisten | Tinggi | Contract tests membandingkan ringkasan, unit, dan detail pada seed yang sama |
| Scope berkembang ke kalkulator/pengesahan SHU | Tinggi | Pertahankan boundaries spec; perubahan scope wajib memperbarui spec dahulu |
| Waktu dua minggu tidak cukup | Tinggi | Prioritaskan T1–T7; sederhanakan detail, bukan fondasi data atau tabel utama |

## Parallelization Opportunities

- Setelah T1: tim backend dapat mulai implementasi endpoint sementara frontend mengerjakan T2–T3.
- Setelah T3: T4 (retail) dan persiapan T5 (report shell) dapat dikerjakan paralel bila tidak mengedit file bersama.
- Dokumentasi handoff dapat diperbarui paralel dengan browser QA T9.

Koordinasi wajib bila dua pekerjaan menyentuh `mock/mock-api.mjs`, `types/retail.ts`, atau navigasi Pengurus.

## Change Discipline

- Jangan menimpa `tasks/plan.md` atau `tasks/todo.md`.
- Jangan memasukkan refactor yang tidak diperlukan.
- Jangan menghapus atau melemahkan tes yang ada.
- Setiap perubahan implementasi harus merujuk task aktif pada `todo-shu.md`.
- Tidak ada commit yang dibuat oleh agen sesuai instruksi pengguna.

## Open Questions

Tidak ada pertanyaan yang memblokir perencanaan. Pertanyaan backend yang muncul pada T1 dicatat dalam kontrak sebagai keputusan yang harus dikonfirmasi, tanpa membuat frontend menghitung agregat sendiri.
