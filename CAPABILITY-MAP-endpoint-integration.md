# Capability Map: Integrasi Endpoint Koperasi

Status: menunggu persetujuan spesifikasi per modul. Peta modul disetujui pengguna.
Basis kerja: `feat/integrasi-endpoint-api` dari `origin/feat/frontend` (`54a1ff5`).

| ID | Tanggung jawab dan sumber kontrak | Bergantung pada |
|---|---|---|
| `pengurus-keanggotaan` | Gap pengurus/pendaftaran/anggota/pengelola; `docs/api/06-pengurus-endpoints.md`, `07-usulan-pengelola.md`, `05-user-management-ticket.md` | Auth dan hak akses yang ada |
| `simpanan-tagihan` | Konfigurasi, tagihan, transaksi, integrasi frontend; `docs/api/06-simpanan-endpoints.md`, `06-simpanan-perubahan-endpoint.md` | `pengurus-keanggotaan` |
| `unit-usaha-dana` | Unit usaha, pengelola, ledger unit, dana; `docs/api/07-unit-usaha-endpoints.md` | `pengurus-keanggotaan` |
| `retail-buku-kas` | Barang, stok, pembelian/penjualan, buku kas; `docs/api/09-retail-endpoints.md` | `unit-usaha-dana` |
| `akses-pengelola` | Template dan konteks pengelola; `docs/api/11-pengelola-access-endpoints.md` | `unit-usaha-dana` |
| `shu-informasi` | Agregasi informasi SHU; `docs/api/10-shu-information-endpoints.md` | `simpanan-tagihan`, `retail-buku-kas` |
| `rat` | Jadwal dan dokumen RAT; `docs/api/12-rat-endpoints.md` | Auth dan hak akses yang ada |

Urutan: `pengurus-keanggotaan` → `simpanan-tagihan` dan `unit-usaha-dana` → `retail-buku-kas` dan `akses-pengelola` → `shu-informasi`. `rat` dapat berjalan setelah fondasi auth/hak akses. Pengunduran diri (`docs/api/08-pengunduran-diri-endpoints.md`) telah masuk ke basis branch melalui `origin/development`: audit kesesuaian dan integrasinya, bukan implementasi ulang.

## Asumsi untuk dikonfirmasi dalam spesifikasi

- Kontrak `docs/api` berlaku sebagai target; jika dokumen saling bertentangan, putuskan sebelum mengubah API yang sudah dipakai.
- Semua endpoint yang berlabel opsional dalam kontrak juga wajib untuk target ini.
- API lama tidak wajib dipertahankan; inventarisasi dan migrasikan seluruh pemanggil yang relevan sebelum menghapus/mengubahnya.
- Setiap perubahan skema memerlukan migrasi yang aman untuk database yang sudah berisi data; skrip init tidak menjadi pengganti migrasi.
- Frontend memakai API nyata pada alur yang sudah ada; tidak wajib membuat UI baru untuk setiap endpoint.
- Target waktu adalah hari ini, tetapi cakupan tidak diklaim selesai tanpa bukti tes dan integrasi.
- Notifikasi RAT harus benar-benar terkirim in-app ke anggota koperasi melalui consumer outbox yang dapat retry secara idempoten.
