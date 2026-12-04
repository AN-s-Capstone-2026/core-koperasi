# Status terbuka

- AC6 belum PASS: merge lokal `development` sudah dibuat (`9555405`),
  tetapi `origin/development` belum berubah dan branch lama masih ada.
  Minta izin sebelum push/pembersihan remote; jangan menghapus stash.
- Uji browser dengan akun login dan layanan API belum dapat dilakukan tanpa
  kredensial uji/layanan terpasang. Build produksi, typecheck, tes unit dan
  redirect tanpa login telah diverifikasi; jangan klaim alur data end-to-end.
- Folder artefak `.agent/tasks/review-remediation/` muncul selama pekerjaan;
  diperlakukan sebagai pekerjaan lain, tidak ditambahkan ke commit.
- Verifikasi pertama worktree gagal karena tipe Next belum dihasilkan
  (`next typegen`) dan build dengan junction `node_modules` tidak didukung
  Turbopack. Keduanya selesai lewat typegen dan instalasi offline lokal.
