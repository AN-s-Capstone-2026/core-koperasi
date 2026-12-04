# Status terbuka

- AC6 belum PASS: branch fold belum di-merge ke `development`; remote
  `origin/development` belum berubah. Selanjutnya lakukan merge lokal
  setelah verifikasi, lalu minta izin sebelum push ke remote.
- Uji browser dengan akun login dan layanan API belum dapat dilakukan tanpa
  kredensial uji/layanan terpasang. Build produksi, typecheck, tes unit dan
  redirect tanpa login telah diverifikasi; jangan klaim alur data end-to-end.
- Folder artefak `.agent/tasks/review-remediation/` muncul selama pekerjaan;
  diperlakukan sebagai pekerjaan lain, tidak ditambahkan ke commit.
