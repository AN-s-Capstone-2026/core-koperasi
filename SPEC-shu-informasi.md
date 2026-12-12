# Spec: shu-informasi

## Objective
Sediakan empat endpoint agregasi read-only `docs/api/10-shu-information-endpoints.md` dari transaksi retail dan simpanan yang nyata, lalu hubungkan halaman SHU yang ada.

## Tech Stack and Structure
Go 1.26/Fiber v3/pgx/PostgreSQL, Next.js; `services/api/internal/{routes,handlers,services,repositories}`, `clients/web/{lib,types,app}`. Ikuti respons serta middleware auth/permission routes yang ada.

## Commands
`cd services/api && go test ./...`; `cd clients/web && npm run test && npm run lint && npm run build`; `docker compose config`.

## Testing Strategy
Uji rentang tanggal inklusif Asia/Jakarta, paginasi, hitungan pendapatan/HPP/beban, kontribusi anggota, pengecualian reversal/transaksi umum, tenant isolation dan rendering data riil.

## Boundaries
- Always: hitung agregasi server-side dalam integer Rupiah dengan timestamp/versi perhitungan; migrasikan pemanggil API lama.
- Ask first: perubahan definisi HPP atau atribusi transaksi ke anggota.
- Never: mengklaim ini sebagai distribusi/pembagian SHU; hitung ulang angka otoritatif di frontend.

## Success Criteria
Keempat endpoint mengembalikan data konsisten sesuai kontrak, termasuk periode kosong dan status error, dan halaman SHU memakai hasil backend nyata.

## Open Questions
Pastikan pengaitan penjualan dengan anggota tersedia dalam data retail agar kontribusi anggota dapat dihitung tanpa asumsi.
