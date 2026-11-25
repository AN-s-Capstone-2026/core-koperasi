# Spec: SHU Data Foundation

Module ID: `shu-data-foundation`
Capability map: [`SPEC-MAP-shu.md`](SPEC-MAP-shu.md)
Intent: [`../../docs/intent/shu-frontend.md`](../../docs/intent/shu-frontend.md)

## Assumptions

1. Satu periode SHU direpresentasikan sebagai tahun buku dengan `tanggal_mulai` dan `tanggal_selesai`; versi pertama menyediakan tahun kalender sebagai pilihan bawaan tanpa mengunci backend pada tahun kalender.
2. Seluruh nominal memakai integer Rupiah dan seluruh tanggal memakai format `YYYY-MM-DD` dengan acuan bisnis `Asia/Jakarta`.
3. Backend menjadi sumber kebenaran untuk pendapatan, HPP, beban, penghasilan bersih, dan agregasi aktivitas anggota.
4. Simpanan sukarela tetap merupakan indikator terpisah dan menggunakan data dari kontrak Simpanan yang sudah ada.
5. Aktivitas anggota hanya berasal dari transaksi Toko berstatus efektif; transaksi yang dibalik tidak masuk agregasi.
6. Pengguna versi pertama adalah Pengurus yang memiliki jabatan aktif pada koperasi di path.
7. Endpoint baru mengikuti envelope, pagination, dan penamaan `snake_case` yang telah dipakai kontrak API proyek.
8. Mock server boleh menghitung seed/agregasi untuk keperluan demonstrasi, tetapi kode UI tidak menghitung ulang agregasi resmi.

## Objective

Menyediakan kontrak data tunggal bagi fitur informasi dasar SHU sehingga mock server, API client, dan modul UI berikutnya memakai bentuk data yang sama. Modul ini tidak membuat halaman laporan; hasilnya adalah tipe frontend, client API, mock endpoint, pengujian kontrak, dan dokumentasi kebutuhan endpoint backend.

### User needs

Sebagai Pengurus, modul UI berikutnya harus dapat meminta data untuk satu periode dan memperoleh:

- ringkasan penghasilan bersih seluruh Toko;
- rincian penghasilan bersih setiap Toko;
- aktivitas transaksi setiap anggota berupa jumlah transaksi, total nominal, dan transaksi terakhir;
- kontribusi simpanan sukarela anggota sebagai indikator terpisah;
- metadata periode, waktu perhitungan, dan versi perhitungan agar angka dapat ditelusuri.

### Required API capabilities

Kontrak final didokumentasikan di `docs/api/10-shu-information-endpoints.md` dan minimal menyediakan:

| Capability | Usulan endpoint | Tujuan |
|---|---|---|
| Ringkasan periode | `GET /koperasi/:idKoperasi/shu/informasi/ringkasan` | Total lintas Toko dan metadata periode |
| Rincian unit | `GET /koperasi/:idKoperasi/shu/informasi/unit-usaha` | Penghasilan bersih per Toko |
| Kontribusi anggota | `GET /koperasi/:idKoperasi/shu/informasi/anggota` | Aktivitas Toko dan simpanan sukarela per anggota |
| Detail anggota | `GET /koperasi/:idKoperasi/shu/informasi/anggota/:idAnggota` | Rincian sumber kontribusi satu anggota |

Semua endpoint menerima `tanggal_mulai` dan `tanggal_selesai`. Endpoint daftar menerima `page`, `limit`, pencarian, dan pengurutan yang dibatasi pada field terdokumentasi. Kontrak harus menjelaskan apakah batas tanggal inklusif; asumsi versi pertama adalah keduanya inklusif.

### Minimum response data

```ts
export interface PeriodeShu {
  tanggal_mulai: string;
  tanggal_selesai: string;
  zona_waktu: "Asia/Jakarta";
}

export interface RingkasanPenghasilanToko {
  total_pendapatan: number;
  total_hpp: number;
  total_beban: number;
  penghasilan_bersih: number;
}

export interface KontribusiAnggotaShu {
  id_anggota: number;
  no_anggota: string;
  nama: string;
  transaksi_toko: {
    jumlah_transaksi: number;
    total_nominal: number;
    transaksi_terakhir: string | null;
  };
  simpanan_sukarela: {
    jumlah_setoran: number;
    total_setoran: number;
    setoran_terakhir: string | null;
  };
}
```

Nama final dapat disesuaikan saat kontrak ditulis, tetapi semantik field tidak boleh berubah tanpa memperbarui spec ini terlebih dahulu.

## Tech Stack

- Next.js `16.3.5`
- React `19.2.8`
- TypeScript `^5`
- Node built-in test runner
- Mock HTTP server berbasis `clients/web/mock/mock-api.mjs`

Tidak ada dependency baru untuk modul ini.

## Commands

Dijalankan dari `clients/web`:

```powershell
pnpm test
pnpm exec tsc --noEmit
pnpm lint
pnpm build
node --check mock/mock-api.mjs
node mock/mock-api.mjs
```

## Project Structure

```text
clients/web/
├── types/shu.ts                 # Kontrak TypeScript frontend
├── lib/shu.ts                   # Client HTTP dan normalisasi error
├── lib/shu-helpers.ts           # Helper murni periode/query bila diperlukan
├── lib/shu.test.mjs             # Uji helper dan kontrak client yang dapat diuji murni
├── mock/mock-api.mjs            # Endpoint dan seed mock, dipisahkan per koperasi
└── tasks/                       # Rencana setelah seluruh spec modul disetujui

docs/api/
└── 10-shu-information-endpoints.md
```

Implementasi boleh mengurangi jumlah file bila helper cukup kecil, tetapi tidak boleh mencampurkan perhitungan SHU ke komponen UI.

## Code Style

- Nama domain dan field API menggunakan Bahasa Indonesia serta `snake_case`, mengikuti kontrak yang ada.
- Nama fungsi TypeScript menggunakan `camelCase`.
- Gunakan interface input/output terpisah dan response union yang telah tersedia.
- Jangan menyimpan token di modul client; token diterima sebagai argumen.
- Semua respons eksternal diperlakukan sebagai data tidak tepercaya dan dinormalisasi sebelum dipakai UI.

```ts
export async function fetchRingkasanShu(
  accessToken: string,
  idKoperasi: number,
  periode: PeriodeShu,
): Promise<RingkasanShuApiResponse> {
  return request(
    accessToken,
    `/koperasi/${idKoperasi}/shu/informasi/ringkasan${buatQueryPeriode(periode)}`,
  );
}
```

## Contract Rules

1. Respons sukses mengikuti `{ success: true, data, message? }`; respons gagal mengikuti `{ success: false, error: { code, message, details? } }`.
2. Endpoint daftar selalu mengirim `meta: { page, limit, total }`.
3. Nilai uang merupakan integer, tidak berupa string terformat atau float.
4. `penghasilan_bersih` dikirim backend dan disertai komponen penyusunnya; frontend tidak menurunkannya kembali.
5. Transaksi berstatus dibalik tidak dihitung. Kontrak mencantumkan status/cakupan data yang digunakan backend.
6. Agregat anggota hanya memasukkan transaksi dengan `jenis_pelanggan = "Anggota"` dan `id_anggota` valid.
7. Simpanan sukarela dilaporkan terpisah dari transaksi Toko dan hanya mencakup setoran efektif dalam periode.
8. Setiap agregat mengirim `dihitung_pada` dan `versi_perhitungan` untuk audit serta invalidasi cache.
9. Scope koperasi dan permission divalidasi backend; `idKoperasi` pada URL bukan bukti kewenangan.
10. Respons kosong memakai angka `0`, array `[]`, atau tanggal `null` yang eksplisit—bukan menghilangkan field.

## Testing Strategy

### Unit tests

- Validasi dan normalisasi rentang tanggal.
- Penyusunan query tanpa parameter kosong.
- Rentang terbalik atau tanggal tidak valid ditolak sebelum request.
- Integer Rupiah dan nilai nol tetap dipertahankan.

### Mock contract tests

- Ringkasan sama dengan jumlah rincian unit pada seed yang sama.
- Agregat anggota tidak memasukkan penjualan umum atau transaksi dibalik.
- Transaksi anggota menghasilkan jumlah, nominal, dan tanggal terakhir yang benar.
- Setoran sukarela berada pada indikator terpisah dan mengikuti periode.
- State serta hasil terisolasi antar-`idKoperasi`.
- Pagination dan pencarian anggota mengembalikan `meta` yang benar.
- Permission yang tidak sesuai menghasilkan envelope error konsisten.

### Project verification

- `pnpm test`, typecheck, lint, dan build harus lulus.
- Mock server harus lolos `node --check` dan skenario kontrak khusus SHU.

Tidak ditetapkan target coverage numerik baru karena proyek belum memiliki quality gate coverage. Penghapusan atau pelemahan tes yang sudah ada dilarang.

## Boundaries

### Always do

- Menjaga isolasi data per koperasi.
- Mengirim periode eksplisit untuk seluruh permintaan SHU.
- Menampilkan error backend secara aman melalui bentuk error yang dinormalisasi.
- Memperbarui tipe, mock, tes, dan dokumentasi kontrak secara serempak bila bentuk API berubah.
- Menggunakan agregasi backend sebagai sumber kebenaran.

### Ask first

- Menambah dependency.
- Mengubah endpoint retail atau simpanan yang sudah terdokumentasi.
- Mengubah arti penghasilan bersih atau komponen penyusunnya.
- Menambahkan penarikan simpanan sukarela.
- Mengubah aturan periode dari rentang tanggal menjadi tahun kalender saja.

### Never do

- Menghitung nominal pembagian SHU anggota.
- Menggabungkan transaksi Toko dan simpanan sukarela menjadi satu skor.
- Menghitung ulang penghasilan bersih resmi di frontend.
- Memasukkan transaksi umum, transaksi dibalik, atau data dari koperasi lain.
- Mengimplementasikan backend Go/database dalam modul ini.
- Menimpa `tasks/plan.md` atau `tasks/todo.md` yang masih dipakai pekerjaan lain.

## Success Criteria

- [ ] `types/shu.ts` mendefinisikan periode, ringkasan, rincian unit, kontribusi anggota, detail anggota, pagination, dan response union tanpa `any`.
- [ ] `lib/shu.ts` menyediakan satu fungsi client untuk setiap capability API tanpa `fetch` langsung di komponen.
- [ ] Mock server menyediakan empat capability API dengan data terisolasi per koperasi dan filter periode inklusif.
- [ ] Ringkasan mock konsisten dengan rincian unit dan kontribusi anggota pada seed yang sama.
- [ ] Kontrak endpoint mendokumentasikan method, path, permission, query, response sukses, error, pagination, aturan periode, serta definisi setiap agregat.
- [ ] Tes membuktikan transaksi umum dan transaksi dibalik tidak masuk kontribusi anggota.
- [ ] Tes membuktikan simpanan sukarela tetap terpisah dari transaksi Toko.
- [ ] Test, typecheck, lint, build, dan pemeriksaan sintaks mock lulus.

## Open Questions

Tidak ada pertanyaan yang memblokir modul ini. Bila tim backend meminta tahun buku tersimpan sebagai resource tersendiri, perubahan tersebut diperlakukan sebagai perluasan kontrak dan spec diperbarui sebelum implementasi.
