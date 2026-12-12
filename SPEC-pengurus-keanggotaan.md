# Spec: pengurus-keanggotaan

## Objective
Lengkapi kontrak pengurus, pendaftaran, anggota, dan pengelola yang dipakai halaman frontend. Sumber: `docs/api/06-pengurus-endpoints.md`, `07-usulan-pengelola.md`, `05-user-management-ticket.md`; verifikasi juga pengunduran diri yang sudah ada. API lama tidak harus dipertahankan, tetapi setiap pemanggilnya harus ditemukan dan dimigrasikan.

## Tech Stack and Structure
Go 1.26, Fiber v3, pgx/PostgreSQL, Redis; `services/api/internal/{routes,handlers,services,repositories,models}`, migrasi `scripts/`, klien Next.js di `clients/web/{lib,types,app}`. Contoh gaya: route memakai `middleware.AuthRequired(authSvc)` di `services/api/internal/routes/routes.go`.

## Commands
Backend: `cd services/api && go test ./...`; frontend: `cd clients/web && npm run test && npm run lint && npm run build`. Jalankan layanan lokal dengan `docker compose up -d --build` hanya setelah konfigurasi lokal siap; jangan gunakan kredensial produksi.

## Testing Strategy
Tes handler, service, repository yang relevan, izin/tenant isolation, validasi, dan regresi endpoint lama; tes klien frontend untuk respons sukses, gagal, dan kondisi tanpa data. Uji alur UI relevan terhadap backend lokal sebelum menyatakan terintegrasi.

## Boundaries
- Always: gunakan identitas sesi dan cek otorisasi server; inventarisasi dan migrasikan seluruh pemanggil API lama sebelum mengganti kontraknya.
- Ask first: perubahan semantik status/role, dependensi baru, perubahan skema produksi atau kontrak yang bertentangan.
- Never: percaya `idKoperasi`/role dari body sebagai bukti izin; hapus tes untuk membuat build hijau.

## Success Criteria
Seluruh endpoint termasuk yang diberi label opsional dan perubahan kontrak pada dokumen sumber dipetakan ke route/handler nyata atau dipastikan sudah setara, dengan tes otorisasi serta frontend yang menggunakan API nyata pada alur yang ada. Tidak ada mock yang diam-diam dianggap data nyata.

## Open Questions
Kontrak `GET /me` dan jalur `/koperasi/:idKoperasi/...` vs endpoint lama tanpa scope harus dipetakan per endpoint, termasuk migrasi semua pemanggilnya.
