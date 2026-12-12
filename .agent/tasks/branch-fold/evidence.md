# Evidence fold (final)

- AC1 PASS: commit penyelamat `fc376e2`, tag lokal `wip-snapshot-2026-12-04`.
- AC2 PASS: merge `origin/feat/frontend` di `5211e4a`; dua konflik UI
  diselesaikan setelah konfirmasi pengguna. Mode `?umum=1` dipertahankan.
- AC3 PASS untuk kebijakan **browser yang sama**: penanda pendaftaran
  Submitted/In_Review/Revision di `localStorage`, banner satu kali setelah
  Approved, tidak tampil untuk anggota lama tanpa penanda; 4 tes unit.
  Tidak berlaku bagi login pertama pada perangkat/browser lain setelah approval.
- AC4 PASS pada level kode/build: UI simpanan anggota, Generate Tagihan pengurus,
  Manajemen Pengguna dan tautan navigasi tersambung di `5c77e52`. Tidak
  mengambil backend lama. Belum ada uji alur login end-to-end dengan akun uji.
- AC5 PASS: Go build/vet/test; web tsc/lint/test (128) serta build produksi.
- AC6 PASS: merge lokal `9555405` lolos semua gate; `origin/development`
  diverifikasi di `71a655d` setelah push langsung atas persetujuan pengguna.
  Enam branch remote fitur dan lima branch lokal selesai dibersihkan.
  Riwayat branch yang tidak di-merge secara genealogis tersimpan di dua tag
  `archive/*`; snapshot WIP juga punya tag remote. Dua stash tetap disimpan.

Artefak mentah ringkas: `raw/verification.txt`. Folder
`.agent/tasks/review-remediation/` milik proses lain tidak disentuh.

Pada worktree yang baru dibuat, `tsc` pertama gagal karena tipe global
`LayoutProps` belum dihasilkan oleh Next; `npx next typegen` memperbaikinya.
Build pertama pada worktree gagal karena junction `node_modules` menunjuk
keluar root Turbopack; setelah junction dihapus dan dependensi dipasang
secara offline di worktree, build produksi berhasil. Tidak ada perubahan
kode aplikasi akibat dua kegagalan lingkungan itu.
