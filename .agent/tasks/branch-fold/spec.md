# Fold branch ke development (2026-12-04)

Status: FROZEN. Sumber: `core-project/.agent/tasks/branch-fold/analysis.md` dan keputusan pengguna.

## Tujuan dan batas

Integrasikan kerja yang belum di-commit pada `feat/integrasi-endpoint-api`, perubahan
bernilai dari `origin/feat/frontend`, serta fungsi unik dari
`origin/feat/simpanan-frontend` menuju `development` secara bertahap. Jangan
menimpa arsitektur WIP dengan implementasi backend lama. Kerjakan satu tahap
dan verifikasi sebelum lanjut; **berhenti dan tanyakan kepada pengguna bila ada
konflik merge**. Tidak melakukan push langsung ke `origin/development` tanpa
persetujuan tersendiri. Jangan menghapus stash; hapus branch yang telah
terintegrasi hanya setelah merge berhasil dan diverifikasi.

## Acceptance criteria

- AC1: Seluruh WIP saat mulai pekerjaan memiliki commit snapshot dan ref
  pemulihan lokal; tidak ada file WIP yang hilang.
- AC2: Perbaikan `db31e86` direview per file, konflik diputuskan bersama
  pengguna; mode `/dashboard?umum=1` tetap bekerja.
- AC3: Banner penerimaan hanya ditampilkan kepada anggota yang baru diterima,
  bukan setiap anggota lama; perilaku ini dibuktikan dengan tes.
- AC4: Fungsi frontend simpanan dan manajemen pengguna yang unik dari branch
  lama terintegrasi tanpa regresi backend atau arsitektur halaman WIP;
  Generate Tagihan dan Manajemen Pengguna tersambung serta diuji.
- AC5: Build/vet/test Go dan typecheck/lint/test web lulus pada hasil integrasi.
- AC6: Hasil fold masuk ke `development` sesuai persetujuan pengguna setelah
  review konflik dan hasil tes. Branch yang terbukti terintegrasi dibersihkan
  hanya setelah itu; stash tetap ada.

## Urutan

1. Snapshot WIP, verifikasi commit dan ref pemulihan.
2. Sinkronkan `development` secara fast-forward; buat branch fold terpisah.
3. Integrasikan `origin/feat/frontend`, berhenti jika ada konflik dan minta
   keputusan; tes dan commit.
4. Ambil file unik dari `origin/feat/simpanan-frontend` secara selektif;
   sesuaikan kontrak UI/API, tambah tes, verifikasi.
5. Integrasikan `development` terbaru; jalankan semua gate; minta izin
   sebelum mengubah remote `development` atau menghapus branch.

## Evidence

Catat perintah, hasil, commit/ref, serta keterbatasan di `evidence.md`,
`evidence.json`, dan artefak mentah di folder tugas ini. Bila gate gagal,
catat di `problems.md` lalu perbaiki sekecil mungkin dan verifikasi ulang.
