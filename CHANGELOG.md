## Unreleased — 2026-12-04

### Added
- Dashboard anggota untuk tugas simpanan dan manajemen pengguna sesuai izin.
- Aksi Generate Tagihan pada halaman simpanan pengurus.
- Integrasi API untuk simpanan, keanggotaan, unit usaha, RAT, SHU, dan notifikasi.

### Changed
- Data dashboard anggota memakai identitas keanggotaan dari API, bukan data contoh.
- Tautan dashboard umum dapat dibuka sengaja lewat `?umum=1`.
- Notifikasi penerimaan muncul sekali bila browser yang sama sebelumnya
  mengamati pendaftaran menunggu lalu menerima status disetujui.

### Notes
- Riwayat asli branch simpanan dan login yang tidak di-merge sebagai commit
  disimpan di tag `archive/feat-simpanan-frontend-2026-12-04` dan
  `archive/feat-login_documents-2026-12-04`.
