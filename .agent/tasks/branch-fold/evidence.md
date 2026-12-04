# Evidence fold (sementara)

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
- AC6 PENDING: branch fold memuat `origin/development` terbaru, tetapi
  `development` lokal belum menerima merge fold dan remote belum diubah.
  Branch lama dan kedua stash tetap disimpan.

Artefak mentah ringkas: `raw/verification.txt`. Folder
`.agent/tasks/review-remediation/` milik proses lain tidak disentuh.
