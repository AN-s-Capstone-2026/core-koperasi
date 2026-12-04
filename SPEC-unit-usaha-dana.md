# Spec: unit-usaha-dana

## Objective
Implementasikan kontrak unit usaha, konteks/penugasan pengelola, transaksi unit dan ringkasan dana dalam `docs/api/07-unit-usaha-endpoints.md`; sambungkan area Pengurus/Pengelola yang sudah ada ke backend nyata.

## Tech Stack and Structure
Go 1.26/Fiber v3/pgx/PostgreSQL, Next.js; implementasi `services/api/internal/{routes,handlers,services,repositories,models}`, migrasi `scripts/`, klien `clients/web/{lib,types,app}`. Ikuti route auth + permission pada `services/api/internal/routes/routes.go`.

## Commands
`cd services/api && go test ./...`; `cd clients/web && npm run test && npm run lint && npm run build`; `docker compose config`.

## Testing Strategy
Tes isolasi koperasi/unit, penugasan pengelola, saldo integer, reversal auditabel, paginasi, akses pengurus vs pengelola, dan frontend pada respons nyata serta error.

## Boundaries
- Always: cek scope unit di backend berdasarkan sesi, bukan hanya ID path; ledger/reversal konsisten dalam transaksi; migrasikan pemanggil API lama.
- Ask first: penambahan dependensi, migrasi, atau perubahan interpretasi saldo.
- Never: izinkan Pengelola membaca unit lain; ubah saldo dengan edit ledger tanpa jejak.

## Success Criteria
Seluruh endpoint termasuk yang ditandai opsional di `07-unit-usaha-endpoints.md` berfungsi sesuai izin dan respons; alur Pengurus/Pengelola yang ada membaca/menulis ke API nyata.

## Open Questions
Definisikan sumber saldo awal dan hubungan dana koperasi dengan buku kas serta simpanan untuk menghindari hitung ganda.
