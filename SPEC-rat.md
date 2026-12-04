# Spec: rat

## Objective
Implementasikan endpoint RAT dan dokumen berversi dalam `docs/api/12-rat-endpoints.md`; sambungkan halaman Anggota/Pengurus/Pengawas yang sudah ada ke backend. Event jadwal/perubahan/pembatalan/dokumen wajib diproses menjadi notifikasi in-app yang benar-benar tersedia bagi anggota melalui consumer outbox dengan retry idempoten.

## Tech Stack and Structure
Go 1.26/Fiber v3/pgx/PostgreSQL, MinIO yang sudah dipakai dokumen, Next.js; `services/api/internal/{routes,handlers,services,repositories,models,storage}`, `scripts/`, `clients/web/{lib,types,app}`. Ikuti pola middleware auth/permission di routes.

## Commands
`cd services/api && go test ./...`; `cd clients/web && npm run test && npm run lint && npm run build`; `docker compose config`.

## Testing Strategy
Tes satu RAT aktif per koperasi/tahun, transisi dan lock status, penggantian jadwal dalam transaksi, izin unggah per peran, batas waktu LHP, versi dokumen dan akses lintas koperasi; uji pengiriman serta retry notifikasi in-app tanpa menggagalkan mutasi RAT; uji frontend menggunakan data riil.

## Boundaries
- Always: gunakan identitas/peran dari sesi; simpan versi dokumen tanpa menimpa versi lama; migrasikan pemanggil API lama dan sediakan pembacaan notifikasi nyata bagi anggota.
- Ask first: perubahan penyimpanan MinIO, batas ukuran unggah, migrasi skema produksi.
- Never: izinkan role dari body menentukan otorisasi; mutasi RAT selesai/dibatalkan.

## Success Criteria
R1–R7 serta aturan domain di `12-rat-endpoints.md` teruji, migrasi aman, halaman RAT yang sudah ada membaca/menulis ke backend tanpa data mock tersamar, dan anggota menerima notifikasi in-app nyata untuk keempat jenis event.

## Open Questions
Tidak ada: pengguna menetapkan pengiriman notifikasi in-app nyata sebagai syarat selesai.
