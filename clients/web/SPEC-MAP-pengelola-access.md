# Capability Map: Dashboard dan Hak Akses Pengelola

## Tujuan

Mengaktifkan workspace Pengelola yang dibatasi pada satu unit usaha dan menyediakan pengaturan template hak akses tingkat koperasi bagi Pengurus di dalam area Unit Usaha. Implementasi hanya mencakup frontend dan mock; kebutuhan backend dicatat sebagai kontrak endpoint di `docs/api`.

## Baseline Terverifikasi

- Dashboard Pengelola belum memiliki route aktif dan `ROLE_HOME.Pengelola` masih `null`. [VERIFY: clients/web/lib/roles.ts:5-10]
- Penurunan role frontend belum menambahkan role Pengelola. [VERIFY: clients/web/lib/roles.ts:64-90]
- Kartu penugasan unit masih meng-hardcode lima role: Kepala Unit, Administrasi Unit, Kasir, Petugas Operasional, dan Auditor/Pengawas. [VERIFY: clients/web/app/dashboard/pengurus/unit-usaha/[id]/_components/PengelolaAssignmentCard.tsx:6-12]
- Kontrak frontend sudah memodelkan satu konteks Pengelola dengan satu `unit_usaha` dan daftar `permissions`. [VERIFY: clients/web/types/unit-usaha.ts:150-156]
- Pengaturan tim Pengelola sudah ditempatkan pada detail Unit Usaha. [VERIFY: clients/web/app/dashboard/pengurus/unit-usaha/[id]/page.tsx:84-87]
- Dokumen endpoint Unit Usaha saat ini sudah menyatakan satu Pengelola maksimal memiliki satu unit aktif, tetapi belum memodelkan CRUD template hak akses tingkat koperasi. [VERIFY: docs/api/07-unit-usaha-endpoints.md:153-194]

## Modul

| Module ID | Tanggung jawab | Bergantung pada |
|---|---|---|
| `pengelola-access-model` | Mendefinisikan katalog permission `resource.action`, dua template sistem tetap, template khusus koperasi, tipe frontend, mock contract, dan dokumentasi endpoint yang diperlukan. | — |
| `pengurus-access-management` | Menyediakan UI di area Unit Usaha bagi Pengurus untuk melihat/menduplikasi/membuat/mengubah/menghapus template khusus dan menetapkan satu template kepada Pengelola. | `pengelola-access-model` |
| `pengelola-workspace` | Mengaktifkan role Pengelola, route dashboard, identitas unit, navigasi berbasis permission, dan guard tampilan/aksi untuk fitur operasional unit. | `pengelola-access-model` |

## Arah Dependensi

```text
pengelola-access-model
├── pengurus-access-management
└── pengelola-workspace
```

Tidak ada dependensi langsung antara UI pengaturan Pengurus dan workspace Pengelola. Keduanya bertemu pada tipe, permission code, serta kontrak respons efektif yang didefinisikan oleh `pengelola-access-model`.

## Urutan Pengerjaan

1. `pengelola-access-model`
2. `pengurus-access-management` dan `pengelola-workspace` dapat dikerjakan setelah model disetujui; implementasinya dapat berjalan paralel bila kontrak bersama tidak berubah.

## Keputusan Lintas Modul

1. Template sistem hanya dua: `PETUGAS_OPERASIONAL` dan `ADMINISTRASI_UNIT`.
2. Template sistem tidak dapat diubah atau dihapus, tetapi dapat diduplikasi menjadi template khusus.
3. Template khusus berlaku untuk satu koperasi, tidak untuk satu unit tertentu.
4. Assignment Pengelola tetap satu unit usaha per Pengelola; satu unit dapat memiliki banyak Pengelola.
5. Dashboard dasar Pengelola hanya menampilkan identitas unit. Menu dan aksi lain berasal dari permission efektif.
6. Penyembunyian UI bukan pengganti otorisasi backend; enforcement backend hanya didokumentasikan karena implementasi dibatasi pada frontend.

## Batas Inisiatif

### Termasuk

- frontend, mock API, unit test helper, dan dokumentasi kontrak endpoint;
- UI pengaturan akses di dalam area Unit Usaha milik Pengurus;
- dashboard dan navigasi Pengelola berbasis permission efektif;
- pemetaan permission terhadap fitur unit yang sudah tersedia di frontend.

### Tidak termasuk

- perubahan Go, database, migration, atau middleware backend;
- akses Pengelola ke administrasi internal koperasi;
- dashboard Pengawas;
- override permission per individu di luar template yang ditetapkan;
- dukungan satu Pengelola pada beberapa unit usaha.

## Gerbang Persetujuan

Capability map ini harus disetujui sebelum spesifikasi per modul ditulis. Setelah disetujui, setiap module ID memperoleh spec, rencana, dan task list yang dapat ditelusuri kembali ke dokumen ini.
