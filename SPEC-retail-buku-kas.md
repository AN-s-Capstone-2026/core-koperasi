# Spec: retail-buku-kas

## Objective
Implementasikan endpoint wajib barang, pembelian, penjualan, stok, buku kas, serta perubahan/reversal pada `docs/api/09-retail-endpoints.md` di atas fondasi `unit-usaha-dana`; hubungkan halaman retail yang sudah ada ke API.

## Tech Stack and Structure
Go 1.26/Fiber v3/pgx/PostgreSQL, Next.js; `services/api/internal/{routes,handlers,services,repositories,models}`, migrasi `scripts/`, klien `clients/web/{lib,types,app}`. Gunakan pola middleware auth dan permission route yang ada.

## Commands
`cd services/api && go test ./...`; `cd clients/web && npm run test && npm run lint && npm run build`; `docker compose config`.

## Testing Strategy
Uji pembelian/penjualan atomik, tidak boleh stok/saldo negatif sesuai kontrak, reversal dan ledger append-only, idempotensi (termasuk key sama payload beda dan request bersamaan), scope unit, serta alur UI sukses/gagal.

## Boundaries
- Always: hitung stok, HPP, saldo dan total di server; `Idempotency-Key` untuk aksi yang disyaratkan; migrasikan pemanggil API lama.
- Ask first: pilihan metode valuasi stok atau migrasi skema yang belum jelas.
- Never: memperbaiki transaksi dengan edit/hapus baris buku kas; percaya saldo dari klien.

## Success Criteria
Semua endpoint termasuk yang eksplisit opsional dalam `09-retail-endpoints.md` tersedia, konsisten pada skenario transaksi/reversal dan digunakan alur frontend yang sudah ada.

## Open Questions
Pastikan relasi transaksi unit di `07-unit-usaha-endpoints.md` dengan buku kas retail untuk menghindari pencatatan dua kali.
