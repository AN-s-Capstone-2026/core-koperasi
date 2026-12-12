# Spec: akses-pengelola

## Objective
Implementasikan A1–A8 dalam `docs/api/11-pengelola-access-endpoints.md` agar Pengurus mengelola template dan Pengelola memperoleh konteks/permission unit yang tepat; hubungkan UI hak akses yang ada.

## Tech Stack and Structure
Go 1.26/Fiber v3/pgx/PostgreSQL/Redis, Next.js; `services/api/internal/{routes,handlers,services,repositories,models,middleware}`, `scripts/`, `clients/web/{lib,types,app}`. Pertahankan pola `middleware.RequirePermission` pada routes yang ada.

## Commands
`cd services/api && go test ./...`; `cd clients/web && npm run test && npm run lint && npm run build`; `docker compose config`.

## Testing Strategy
Uji template SYSTEM immutable, CUSTOM terisolasi, larangan hapus template terpakai, satu unit/template aktif per pengelola, permission efektif, idempotensi mutasi, dan hasil UI nyata.

## Boundaries
- Always: otorisasi server sesuai permission dan koperasi; invalidasi cache izin bila mutasi; migrasikan semua pemanggil API lama.
- Ask first: perubahan skema izin/semantik template yang mengubah akses lama.
- Never: beri akses dari ID path semata atau biarkan template SYSTEM dimutasi.

## Success Criteria
A1–A8 berjalan dengan kontrak error/idempotensi dan data riil; halaman pengelolaan akses serta konteks Pengelola menggunakan API nyata.

## Open Questions
Sepakati translasi permission template baru terhadap sistem RBAC existing agar tidak ada eskalasi hak diam-diam.
