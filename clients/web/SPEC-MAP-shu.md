# Capability Map: Informasi Dasar SHU

Intent utama: [`../../docs/intent/shu-frontend.md`](../../docs/intent/shu-frontend.md)

| Module ID | Tanggung jawab | Dependensi |
|---|---|---|
| `shu-data-foundation` | Tipe frontend, mock API, kontrak endpoint, periode SHU, agregasi laba, aktivitas anggota, dan simpanan sukarela | — |
| `retail-member-activity` | Memastikan transaksi Toko dapat dicatat, ditelusuri, dan ditampilkan sebagai transaksi anggota | `shu-data-foundation` |
| `shu-reporting` | Halaman Pengurus untuk ringkasan laba Toko dan kontribusi anggota berdasarkan periode | `shu-data-foundation`, `retail-member-activity` |
| `future-role-design` | Dokumentasi rancangan lanjutan dashboard Pengawas dan Pengelola | `shu-reporting` |

Urutan pembangunan:

1. `shu-data-foundation`
2. `retail-member-activity`
3. `shu-reporting`
4. `future-role-design`

Dokumen rencana dan tugas inisiatif ini akan memakai `tasks/plan-shu.md` dan `tasks/todo-shu.md` agar tidak menimpa rencana Simpanan & Tagihan yang masih berjalan.
