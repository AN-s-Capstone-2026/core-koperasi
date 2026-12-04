# Spec: Retail Member Activity

Module ID: `retail-member-activity`
Capability map: [`SPEC-MAP-shu.md`](SPEC-MAP-shu.md)
Depends on: [`SPEC-shu-data-foundation.md`](SPEC-shu-data-foundation.md)

## Assumptions

1. Form penjualan Toko yang sudah mendukung `jenis_pelanggan: "Umum" | "Anggota"` dan `id_anggota` adalah baseline, bukan kode yang perlu dibuat ulang.
2. Hanya anggota dengan status keanggotaan aktif yang dapat dipilih sebagai pelanggan anggota.
3. Satu penjualan hanya dapat dikaitkan dengan satu anggota; kontribusi berasal dari total penjualan, bukan pembagian per item.
4. Penjualan umum tidak boleh dikaitkan dengan anggota secara implisit.
5. Reversal mempertahankan transaksi asli untuk audit, tetapi membatalkan kontribusinya pada agregasi SHU.
6. Frontend mencatat identitas anggota pada request; backend memvalidasi bahwa anggota berada pada koperasi yang sama dan aktif pada tanggal transaksi.
7. Modul ini tidak menambahkan konsep anggota pada transaksi unit umum atau jenis unit selain Toko.

## Objective

Memastikan alur penjualan Toko dapat mencatat transaksi anggota secara eksplisit, menampilkan identitas anggota pada riwayat/detail, dan menghasilkan data yang dapat dipakai backend untuk agregasi aktivitas anggota pada informasi dasar SHU.

### Existing baseline

- `types/retail.ts` sudah memiliki `BuatPenjualanInput.id_anggota` dan objek `Penjualan.pelanggan`.
- `PenjualanForm.tsx` sudah menyediakan pilihan pelanggan umum/anggota dan memakai `PemilihAnggota`.
- `pelangganPenjualan()` sudah menolak anggota kosong atau tidak aktif.
- Endpoint penjualan dan reversal telah diusulkan dalam `docs/api/09-retail-endpoints.md`.

Implementasi modul ini harus melakukan gap analysis terhadap baseline tersebut. Perubahan hanya dilakukan bila kriteria keberhasilan belum terpenuhi.

### User stories

- Sebagai Pengurus, saya dapat memilih anggota aktif ketika mencatat penjualan Toko.
- Sebagai Pengurus, saya dapat mencatat penjualan umum tanpa memilih anggota.
- Sebagai Pengurus, saya dapat melihat identitas anggota pada konfirmasi, status sukses, daftar, dan detail penjualan.
- Sebagai Pengurus, saya dapat membedakan transaksi aktif dan transaksi yang dibalik agar kontribusi anggota tidak menyesatkan.

## Tech Stack

- Next.js `16.3.5`
- React `19.2.8`
- TypeScript `^5`
- Node built-in test runner
- Mock API pada `mock/mock-api.mjs`

Tidak ada dependency baru.

## Commands

Dijalankan dari `clients/web`:

```powershell
pnpm test
pnpm exec tsc --noEmit
pnpm lint
pnpm build
node --check mock/mock-api.mjs
```

Untuk demonstrasi manual:

```powershell
node mock/mock-api.mjs
pnpm dev
```

## Project Structure

Area yang menjadi lingkup evaluasi dan kemungkinan perubahan:

```text
clients/web/
├── app/dashboard/pengurus/unit-usaha/[id]/
│   ├── penjualan/page.tsx
│   ├── penjualan/baru/page.tsx
│   ├── _components/PenjualanForm.tsx
│   ├── _components/PenjualanConfirmation.tsx
│   └── _hooks/usePenjualan.ts
├── lib/retail.ts
├── lib/retail-helpers.ts
├── lib/retail.test.mjs
├── types/retail.ts
└── mock/mock-api.mjs

docs/api/
└── 09-retail-endpoints.md
```

Komponen baru hanya dibuat bila komponen daftar/detail yang ada tidak dapat menampilkan identitas pelanggan tanpa menambah kompleksitas berlebihan.

## Code Style

- Pertahankan istilah domain `Anggota` dan `Umum` dari kontrak yang ada.
- Gunakan discriminant `jenis_pelanggan`; jangan menyimpulkan jenis pelanggan hanya dari keberadaan nama.
- Gunakan `null` eksplisit untuk `id_anggota` penjualan umum.
- Validasi form dilakukan sebelum konfirmasi, sementara backend/mock tetap melakukan validasi otoritatif.
- Hindari `fetch` langsung di komponen.

```ts
export type PelangganPenjualanInput =
  | { jenis_pelanggan: "Umum"; id_anggota: null }
  | { jenis_pelanggan: "Anggota"; id_anggota: number };

export function pelangganPenjualan(
  jenis: JenisPelanggan,
  anggota: AnggotaPilihan | null,
): PelangganPenjualanInput {
  if (jenis === "Umum") return { jenis_pelanggan: "Umum", id_anggota: null };
  if (!anggota || anggota.status_keanggotaan !== "Aktif") {
    throw new Error("Pilih anggota aktif.");
  }
  return { jenis_pelanggan: "Anggota", id_anggota: anggota.id_anggota };
}
```

Contoh di atas menggambarkan bentuk aman yang diinginkan. Refactor tipe baseline hanya dilakukan bila tidak memperluas perubahan secara tidak perlu.

## Interaction and Validation Rules

1. Jenis pelanggan default adalah `Umum`.
2. Mengganti jenis pelanggan menghapus anggota yang sebelumnya dipilih.
3. Memilih `Anggota` mewajibkan satu anggota aktif sebelum pengguna dapat melanjutkan ke konfirmasi.
4. Konfirmasi menampilkan nomor/nama anggota atau label “Pelanggan umum”.
5. Payload penjualan anggota selalu membawa `jenis_pelanggan = "Anggota"` dan `id_anggota` numerik.
6. Payload penjualan umum selalu membawa `jenis_pelanggan = "Umum"` dan `id_anggota = null`.
7. Respons menyimpan snapshot `no_anggota` dan `nama` agar histori tetap terbaca jika profil anggota berubah.
8. Daftar/detail menampilkan status transaksi; transaksi `Dibalik` tidak boleh tampak sebagai kontribusi aktif.
9. Reversal tidak menghapus hubungan anggota dari histori transaksi.
10. Error anggota lintas koperasi, tidak aktif, atau tidak ditemukan ditampilkan melalui pesan aman dari API.

## API Contract Requirements

Kontrak penjualan pada `docs/api/09-retail-endpoints.md` harus memastikan:

- request `POST .../penjualan` mendokumentasikan kombinasi valid `jenis_pelanggan` dan `id_anggota`;
- respons daftar dan detail memuat objek `pelanggan` secara konsisten;
- kode error untuk anggota tidak ditemukan, tidak aktif, dan bukan anggota koperasi terdokumentasi;
- aturan reversal terhadap agregasi kontribusi anggota dinyatakan eksplisit;
- filter daftar minimal dapat membedakan jenis pelanggan dan menerima `id_anggota` bila diperlukan untuk penelusuran;
- backend tidak menerima `id_anggota` pada penjualan umum secara diam-diam.

Perubahan ini bersifat aditif terhadap kontrak retail yang ada.

## Testing Strategy

### Unit tests

- Penjualan umum menghasilkan `id_anggota: null`.
- Penjualan anggota aktif menghasilkan ID anggota yang dipilih.
- Anggota kosong dan tidak aktif ditolak.
- Perubahan jenis pelanggan membersihkan pilihan anggota pada level komponen atau helper yang relevan.

### Mock contract tests

- Mock menerima penjualan umum tanpa anggota.
- Mock menerima penjualan anggota aktif dari koperasi yang sama.
- Mock menolak anggota tidak ditemukan, tidak aktif, atau lintas koperasi.
- Daftar dan detail mengembalikan snapshot pelanggan yang sama.
- Reversal mempertahankan snapshot pelanggan dan mengubah status transaksi.
- Data seed menyediakan penjualan umum, penjualan anggota aktif, dan penjualan anggota yang dibalik.

### Manual browser verification

- Jalur keyboard dapat memilih jenis pelanggan dan anggota.
- Fokus kembali ke pemicu yang sesuai setelah dialog konfirmasi ditutup.
- Pesan sukses menyebut anggota yang benar.
- Daftar/detail tetap dapat dibaca pada viewport mobile tanpa menyembunyikan jenis pelanggan.

### Project verification

- `pnpm test`, typecheck, lint, build, dan pemeriksaan sintaks mock lulus.

## Boundaries

### Always do

- Mempertahankan audit trail saat reversal.
- Memvalidasi tenant dan status anggota di mock/API boundary.
- Menampilkan jenis pelanggan secara eksplisit.
- Mempertahankan dukungan penjualan umum.
- Menggunakan komponen pemilih anggota yang sudah ada bila memenuhi kebutuhan.

### Ask first

- Mengubah bentuk `Penjualan.pelanggan` yang sudah ada.
- Mengubah perilaku reversal atau status transaksi.
- Menambahkan aturan tanggal aktif anggota yang belum tersedia pada kontrak.
- Mengubah endpoint anggota atau penjualan yang sudah digunakan halaman lain.
- Menambah dependency atau komponen pemilih anggota kedua.

### Never do

- Mengaitkan penjualan umum dengan anggota berdasarkan nama atau nomor telepon.
- Mengizinkan anggota lintas koperasi.
- Menghapus transaksi yang dibalik.
- Menghitung SHU atau skor keaktifan pada form penjualan.
- Menambahkan dukungan unit non-Toko dalam modul ini.
- Mengimplementasikan backend Go/database.

## Success Criteria

- [ ] Gap analysis baseline mendokumentasikan bagian yang sudah memenuhi spec dan bagian yang perlu diubah.
- [ ] Pengurus dapat mencatat penjualan umum dan penjualan anggota melalui alur konfirmasi yang sama.
- [ ] Anggota kosong, tidak aktif, tidak ditemukan, dan lintas koperasi tidak dapat dicatat sebagai pelanggan anggota.
- [ ] Konfirmasi, pesan sukses, daftar, dan detail menyatakan jenis pelanggan serta identitas anggota bila relevan.
- [ ] Payload umum dan anggota memakai kombinasi `jenis_pelanggan`/`id_anggota` yang tidak ambigu.
- [ ] Reversal mempertahankan audit trail dan tidak dianggap kontribusi aktif oleh data SHU.
- [ ] Kontrak retail mendokumentasikan validasi anggota, filter penelusuran, snapshot pelanggan, dan efek reversal.
- [ ] Mock seed serta tes mencakup penjualan umum, anggota aktif, dan anggota yang transaksinya dibalik.
- [ ] Seluruh test, typecheck, lint, build, dan pemeriksaan sintaks mock lulus.

## Open Questions

Tidak ada pertanyaan yang memblokir modul ini. Validasi status anggota pada tanggal historis menjadi tanggung jawab backend; mock versi pertama menggunakan status anggota saat request dibuat.
