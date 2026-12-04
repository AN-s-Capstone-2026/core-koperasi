# Spec: simpanan-tagihan

## Objective
Implementasikan S1–S13 termasuk S12 serta seluruh perubahan endpoint dari `docs/api/06-simpanan-endpoints.md` dan `06-simpanan-perubahan-endpoint.md`. Pertimbangkan kode backend yang sudah ada di `origin/feat/login_documents` dan frontend/backend di `origin/feat/simpanan-frontend` sebelum menulis ulang.

## Tech Stack and Structure
Go 1.26/Fiber v3/pgx, PostgreSQL; kode API di `services/api/internal/{routes,handlers,services,repositories,models}`, migrasi `scripts/`, konsumen Next.js di `clients/web/{lib,types,app}`. Ikuti pola route `middleware.AuthRequired(authSvc)` dan middleware permission yang sudah ada.

## Commands
`cd services/api && go test ./...`; `cd clients/web && npm run test && npm run lint && npm run build`; `docker compose config` untuk memeriksa konfigurasi lokal sebelum integrasi.

## Testing Strategy
Uji periode efektif, nominal nol, perhitungan tagihan, transaksi dan alokasi atomik, idempotensi, paginasi, izin lintas koperasi, dan konkurensi; uji UI simpanan dengan API nyata dan error server.

## Boundaries
- Always: nominal integer Rupiah, transaksi atomik, isolasi koperasi dan audit; migrasikan semua pemanggil API yang diganti.
- Ask first: konflik aturan simpanan antar dokumen/branch atau perubahan skema.
- Never: izinkan penarikan sukarela yang eksplisit ditunda; gunakan mock sebagai bukti integrasi.

## Success Criteria
Seluruh kontrak S1–S13 berfungsi dengan bentuk respons yang sesuai, tes dan migrasi berlaku pada database berisi data, dan halaman simpanan/tagihan memakai API sebenarnya.

## Open Questions
Cocokkan tambahan endpoint dalam `06-simpanan-perubahan-endpoint.md` dengan tabel S1–S13 agar tak ada perubahan terlewat.
