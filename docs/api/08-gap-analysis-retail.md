# Gap Analysis — Unit Usaha Retail (Swalayan) vs Status Project

> **Sumber kebutuhan:** rekaman meet (Pak Arif) + `Capstone_Flowchart` → Flow 22, Flow 23, Flow 24
> **Basis kode:** index 2026-11-08, 2.564 node, 7.066 edge
> **Kesimpulan singkat:** alur retail **sudah terdokumentasi di Flow 23**, tetapi **belum ada di kode** dan **belum tercakup di kontrak API** (`docs/api/07-unit-usaha-endpoints.md`) maupun tipe frontend.

---

## 1. Artefak Flowchart yang Relevan

| Flow | Judul | Peran |
|---|---|---|
| **Flow 23** | Unit Usaha Swalayan, Catat Pembelian Stok | Alur pencatatan pembelian stok + penambahan stok |
| **Flow 22** | Buku Kas Otomatis | Turunan baris buku kas dari setiap jenis transaksi |
| **Flow 24** | Lihat Buku Kas untuk Audit | Tampilan dan kontrol akses buku kas |

Ketiga flow di atas diambil dari folder Drive `Capstone_Flowchart`. Flow 23 **sudah ada** — tidak perlu membuat alur baru, cukup **diturunkan menjadi kontrak API**.

### 1.1 Isi Flow 23 (verbatim)

```
MULAI: Pengelola buka Unit Usaha Swalayan, Pembelian Stok
  → Isi header: tanggal, pemasok (beli dari mana), nomor faktur jika ada
  → Tambah item: kode barang, nama, jumlah, harga beli per unit, harga jual opsional
  → [Tambah item lagi?]  ── Ya ──→ kembali ke Tambah item
  → Sistem hitung subtotal per item dan total pembelian
  → [Saldo Buku Kas cukup untuk total?]
       ├── Tidak ──→ Ditolak atau perlu persetujuan Pengurus → SELESAI
       └── Ya ─────→ Konfirmasi dan simpan
                     → Simpan pembelian + rincian item
                     → Stok bertambah per item
                     → Catat Buku Kas: Kredit = total pembelian (Flow 22)
                     → Audit log
                     → SELESAI
```

### 1.2 Isi Flow 22 (verbatim, cabang relevan)

Pemicu: `transaksi dicatat` → `Jenis transaksi?`

| Cabang | Efek Buku Kas |
|---|---|
| `Simpanan masuk: pokok, wajib, sukarela setor` | `Debit = jumlah, Kredit = 0` |
| `Penarikan sukarela` | `Debit = 0, Kredit = jumlah` |
| **`Pembelian stok unit usaha`** | **`Debit = 0, Kredit = total pembelian`** |
| `Pembatalan` | `Baris pembalik: debit dan kredit ditukar dari baris asal` |

Lalu setiap baris: isi kolom `tanggal, keterangan, kategori, pelaku transaksi, referensi transaksi asal` → `Hitung saldo = saldo sebelumnya + Debit − Kredit` → `Simpan baris, tidak bisa diubah atau dihapus`.

### 1.3 Isi Flow 24 (verbatim, bagian relevan)

`Peran?` → `Pengurus` (filter + ekspor) / `Pengawas` (filter sama, read-only, tanpa unduh, dengan watermark) → `Klik satu baris?` → `Asal transaksi?` → `Simpanan` (`Detail transaksi simpanan + kwitansi`) / `Pembelian` (`Detail pembelian: pemasok dan rincian barang`).

---

## 2. Status Project Saat Ini

### 2.1 Yang SUDAH ada — di frontend saja

| Artefak | Lokasi | Status |
|---|---|---|
| Kontrak 15 endpoint | `docs/api/07-unit-usaha-endpoints.md` | ✅ lengkap |
| Tipe TypeScript | `clients/web/types/unit-usaha.ts` (182 baris) | ✅ lengkap |
| API client | `clients/web/lib/unit-usaha.ts` (301 baris) | ✅ lengkap |
| Mock server | `clients/web/mock/mock-api.mjs` | ✅ state unit + transaksi + dana |
| Direktori unit | `app/dashboard/pengurus/unit-usaha/page.tsx` (214 baris) | ✅ jalan |
| Detail unit + ledger | `app/dashboard/pengurus/unit-usaha/[id]/page.tsx` (120 baris) | ✅ jalan |
| Halaman dana | `app/dashboard/pengurus/dana/page.tsx` | ✅ ada |
| Hooks | `useUnitUsaha`, `useTransaksiUnit`, `useRingkasanDana` | ✅ ada |

### 2.2 Yang BELUM ada — backend dan database

| Artefak | Bukti |
|---|---|
| Handler Go `unit_usaha` | ❌ nol. `services/api/internal/handlers/` hanya punya `unit_kerja_handler.go`, `auth`, `user`, `jabatan`, `jenis_anggota`, `hak_akses`, `koperasi` |
| Repository Go `unit_usaha` | ❌ nol. Hanya `unit_kerja_repo.go` |
| Tabel DB retail | ❌ nol. `scripts/01-init-db.sql` berisi 25 tabel — seluruhnya identitas/RBAC/keanggotaan. Tidak ada `unit_usaha`, `transaksi`, `kategori`, `produk`, `stok`, `pemasok` |
| Route Go | ❌ nol. `routes.go` hanya mendaftarkan route `/unit-kerja` (read-only dropdown) |

**Backend dan database dinyatakan OUT OF SCOPE** untuk pekerjaan ini — tidak disentuh. Yang diserahkan ke tim backend adalah **daftar endpoint + spesifikasi tabel**.

---

## 3. Gap Analysis — Kebutuhan Retail vs Kode

### 3.1 Sudah tercakup oleh kontrak lama (`docs/api/07`)

| Kebutuhan meet | Terpenuhi oleh |
|---|---|
| Entitas unit usaha swalayan | `UnitUsaha`, `GET/POST/PATCH /unit-usaha` |
| Buku kas / uang masuk–keluar | `TransaksiUnitUsaha`, `jenis: Pemasukan \| Pengeluaran` |
| Kategori transaksi | `GET /unit-usaha/kategori-transaksi` |
| Pembatalan transaksi | `POST /unit-usaha/:idUnit/transaksi/:idTransaksi/reversal` |
| Total dana koperasi | `GET /dana/ringkasan` + `total_dana_koperasi`, `eliminasi_internal` |
| Rincian simpanan | `total_simpanan_anggota: { pokok, wajib, sukarela }` |

### 3.2 BELUM tercakup — 8 celah nyata

| # | Celah | Bukti di kode | Bukti di Flow 23 |
|---|---|---|---|
| **G1** | **Master barang (kode, nama)** | Tidak ada tipe `Barang`/`Produk` di `types/unit-usaha.ts` | `Tambah item: kode barang, nama` |
| **G2** | **Stok & penambahan stok** | Tidak ada field stok di `UnitUsaha` maupun `TransaksiUnitUsaha` | `Stok bertambah per item` |
| **G3** | **Pemasok (vendor)** | Tidak ada tipe/field pemasok | `pemasok (beli dari mana)` |
| **G4** | **Nomor faktur** | `referensi_eksternal` ada, tetapi tidak spesifik faktur | `nomor faktur jika ada` |
| **G5** | **Rincian multi-item** | `TransaksiUnitUsaha` hanya punya **satu** `nominal` tunggal — tidak ada array item | `Simpan pembelian + rincian item` |
| **G6** | **Harga beli vs harga jual** | Tidak ada `harga_beli` / `harga_jual` | `harga beli per unit, harga jual opsional` |
| **G7** | **Subtotal per item** | Tidak ada perhitungan subtotal | `Sistem hitung subtotal per item dan total pembelian` |
| **G8** | **Gerbang saldo buku kas** | Tidak ada validasi saldo sebelum transaksi | `Saldo Buku Kas cukup untuk total?` |

### 3.3 Celah model buku kas (Flow 22 & 24)

| # | Celah | Keterangan |
|---|---|---|
| **G9** | Tidak ada entitas **Buku Kas** | Flow 22 dan 24 mendeskripsikan buku kas sebagai objek tersendiri (`Debit`, `Kredit`, `saldo berjalan`). Kontrak lama hanya punya `saldo_saat_ini` per unit — bukan ledger buku kas. |
| **G10** | Peran **Pengawas** belum ada di kontrak | Flow 24 membedakan `Pengurus` (bisa ekspor) dan `Pengawas` (read-only, tanpa unduh, watermark). Permission `dana_koperasi.view` hanya menyebut Pengurus. |
| **G11** | Cabang **Pembatalan** tidak punya detail view | Flow 22 membuat `Baris pembalik`, tetapi Flow 24 `Asal transaksi?` hanya punya cabang `Simpanan` dan `Pembelian`. Baris pembalikan tidak punya layar detail. |
| **G12** | Validasi **duplikasi nomor faktur** | Flow 23 tidak memvalidasi faktur ganda. Perlu diputuskan: unik per koperasi atau tidak. |

---

## 4. Keputusan Model Akuntansi (disetujui)

**Keputusan: ikuti model kode sekarang.**

```
total_dana_koperasi = total_simpanan_anggota + dana_operasional_unit_usaha − eliminasi_internal
```

Alasan:

1. Ini yang sudah diimplementasikan di `types/unit-usaha.ts:139-159`, mock, dan `lib/unit-usaha-helpers.ts` (`rekonsiliasiDanaCocok`).
2. **Konsisten dengan Flow 22 dan Flow 23.** Flow 22 mencatat `Pembelian stok unit usaha → Kredit = total pembelian` sebagai mutasi **buku kas**, bukan pemotongan akun simpanan. Flow 23 punya node `Saldo Buku Kas cukup untuk total?` — artinya sumber dana adalah **saldo kas unit**, bukan saldo simpanan anggota.
3. Deskripsi "pembelian mengurangi simpanan pokok + wajib" pada rekaman meet tidak didukung oleh flowchart mana pun. Flow 23 **nol kemunculan** kata `Simpanan`.
4. Model bucket terpisah + `eliminasi_internal` mencegah simpanan dihitung dua kali — lebih benar secara akuntansi.

**Konsekuensi:** simpanan pokok/wajib berperan sebagai **sumber modal awal** unit (menjadi saldo kas unit), bukan dipotong per transaksi.

**Catatan untuk dikonfirmasi ke Pak Arif:** perbedaan antara deskripsi lisan dan flowchart perlu ditegaskan, karena flowchart adalah acuan implementasi.

---

## 5. Ringkasan Prioritas

| Prioritas | Item | Alasan |
|---|---|---|
| **P0** | Kontrak API retail (`docs/api/09-retail-endpoints.md`) | Flow 23 sudah ada, tinggal diterjemahkan jadi kontrak |
| **P0** | Tipe TypeScript retail | Prasyarat mock dan UI |
| **P1** | Entitas Buku Kas (G9) | Dibutuhkan Flow 22 dan 24 |
| **P1** | Model harga & stok (G1, G2, G5, G6, G7) | Inti Flow 23 |
| **P2** | Pemasok & faktur (G3, G4) | Pendukung Flow 23 |
| **P2** | Gerbang saldo (G8) | Aturan bisnis Flow 23 |
| **P3** | Peran Pengawas (G10) | Flow 24 |
| **P3** | Detail baris pembalikan (G11) | Celah konsistensi Flow 22/24 |
| **P3** | Kebijakan faktur ganda (G12) | Perlu keputusan produk |

---

## 6. Batasan

- Backend Go dan migrasi database **tidak disentuh**. Deliverable untuk tim backend berupa dokumen kontrak.
- Semua nominal adalah **integer Rupiah**. Frontend tidak menghitung saldo otoritatif.
- Hook `useUnitUsaha`, `useTransaksiUnit`, `useRingkasanDana` sudah ada dan dipakai halaman Pengurus — perluasan retail harus **aditif**, tidak mengubah perilaku lama.
- Kontrak `/unit-kerja` yang sudah dipakai dropdown modul Anggota **tidak boleh berubah**.
