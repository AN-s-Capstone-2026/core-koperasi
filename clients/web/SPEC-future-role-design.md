# Spec: Future Role Dashboard Design

Module ID: `future-role-design`
Capability map: [`SPEC-MAP-shu.md`](SPEC-MAP-shu.md)
Depends on: [`SPEC-shu-reporting.md`](SPEC-shu-reporting.md)

## Assumptions

1. Dashboard Pengawas dan Pengelola Unit belum diimplementasikan pada inisiatif SHU versi pertama.
2. Rancangan ini mendokumentasikan batas peran, navigasi, dan reuse komponen agar implementasi Pengurus tidak menutup pengembangan berikutnya.
3. Pengawas membutuhkan akses baca lintas unit untuk pemeriksaan, tanpa aksi pencatatan, perubahan, reversal, atau ekspor kecuali kebijakan baru menyatakannya.
4. Pengelola hanya mengakses unit usaha yang ditugaskan kepadanya dan tidak melihat agregat koperasi lintas unit.
5. Informasi dasar SHU tetap milik Pengurus; Pengawas kelak dapat melihat representasi read-only, sedangkan Pengelola hanya melihat data operasional unitnya.
6. Backend wajib menegakkan scope; menyembunyikan menu di frontend bukan kontrol otorisasi.

## Objective

Mendokumentasikan arah lanjutan dashboard Pengawas dan Pengelola Unit agar struktur route, komponen laporan SHU, serta kontrak API versi pertama dapat digunakan kembali tanpa mengaburkan batas kewenangan.

Output modul ini hanya dokumentasi desain dan matriks akses. Tidak ada route, komponen, mock endpoint, atau perubahan navigasi yang diimplementasikan.

## Role Outcomes

### Pengawas

Pengawas dapat melakukan pemeriksaan read-only terhadap:

- ringkasan penghasilan Toko;
- rincian penghasilan setiap unit;
- kontribusi anggota dalam bentuk transaksi Toko dan simpanan sukarela terpisah;
- metadata periode, waktu perhitungan, dan versi perhitungan;
- audit trail transaksi/reversal bila kontrak backend kelak mendukungnya.

Pengawas tidak dapat:

- mencatat atau membalik transaksi;
- mengubah master data;
- mengubah periode/data sumber;
- menetapkan rumus atau nominal pembagian SHU;
- mengekspor data tanpa permission eksplisit.

### Pengelola Unit

Pengelola dapat melakukan pekerjaan operasional pada unit yang ditugaskan:

- melihat ringkasan unitnya;
- mengelola barang, pembelian, penjualan, dan stok sesuai permission;
- mencatat transaksi anggota pada Toko;
- melihat statistik aktivitas anggota yang terbatas pada unitnya bila diperlukan.

Pengelola tidak dapat:

- melihat total lintas unit atau total koperasi;
- melihat simpanan sukarela anggota sebagai indikator SHU;
- melihat kontribusi anggota pada unit lain;
- membuka laporan SHU tingkat koperasi;
- mengubah assignment unit melalui parameter URL.

## Proposed Route Boundaries

```text
/dashboard/pengawas
├── /laporan-shu              # Read-only, lintas unit
└── /audit-unit-usaha         # Rancangan lanjutan

/dashboard/pengelola
├── /unit-usaha               # Unit yang ditugaskan
└── /unit-usaha/:idUnit/*     # Operasional sesuai scope backend
```

Route final harus mengikuti mekanisme role resolution proyek ketika implementasi dimulai. Nama di atas bersifat usulan dan tidak boleh dianggap kontrak aktif.

## Access Matrix

| Capability | Pengurus | Pengawas (future) | Pengelola (future) |
|---|---:|---:|---:|
| Ringkasan SHU lintas Toko | Kelola periode & lihat | Lihat | Tidak |
| Kontribusi anggota lintas unit | Lihat | Lihat | Tidak |
| Simpanan sukarela untuk SHU | Lihat | Lihat | Tidak |
| Operasional semua unit | Sesuai permission | Lihat/audit | Tidak |
| Operasional unit assignment | Ya | Lihat/audit | Ya |
| Catat penjualan anggota | Sesuai permission | Tidak | Ya, unit sendiri |
| Reversal transaksi | Sesuai permission | Tidak | Sesuai permission khusus |
| Ekspor laporan | Kebijakan berikutnya | Default tidak | Tidak |

## Reuse and Interface Rules

1. Komponen presentasi SHU tidak boleh membaca role atau token secara langsung.
2. Container per dashboard menentukan endpoint, scope, dan aksi yang tersedia.
3. Mode read-only harus dinyatakan melalui komposisi tanpa menyisipkan tombol tersembunyi yang masih dapat dipanggil.
4. Tipe data ringkasan dapat digunakan ulang; tipe permission/aksi harus terpisah.
5. Endpoint backend mengembalikan data sesuai scope role, bukan seluruh data yang kemudian difilter frontend.
6. `idUnit` pada URL selalu diverifikasi terhadap assignment aktif.
7. Watermark/metadata Pengawas dapat ditambahkan secara aditif tanpa mengubah bentuk angka laporan.

Contoh batas komponen:

```ts
export interface ShuReportViewProps {
  periode: PeriodeShu;
  ringkasan: RingkasanShu;
  unit: PenghasilanUnit[];
  anggota: KontribusiAnggotaShu[];
  mode: "pengurus" | "pengawas";
}
```

`mode` hanya mengatur presentasi read-only; otorisasi tetap ditentukan sebelum data diberikan kepada komponen.

## Tech Stack

Rancangan mengikuti stack frontend yang sama:

- Next.js `16.3.5`
- React `19.2.8`
- TypeScript `^5`
- Tailwind CSS `^4`

Tidak ada dependency atau kode baru pada modul dokumentasi ini.

## Commands

Karena output hanya dokumentasi, pemeriksaan utama adalah review konsistensi terhadap spec lain. Jika dokumentasi diubah bersamaan dengan kode pada masa depan, jalankan dari `clients/web`:

```powershell
pnpm test
pnpm exec tsc --noEmit
pnpm lint
pnpm build
```

## Project Structure

Output modul saat ini:

```text
clients/web/
└── SPEC-future-role-design.md
```

Saat diimplementasikan pada inisiatif terpisah, setiap dashboard wajib memiliki spec, plan, dan task list sendiri; dokumen ini menjadi input, bukan pengganti spesifikasi implementasi.

## Code Style

Untuk implementasi mendatang:

- gunakan komponen presentasi yang tidak bergantung pada role;
- gunakan container/hook terpisah untuk akses data;
- gunakan semantic HTML dan pola aksesibilitas yang sama dengan dashboard Pengurus;
- jangan menampilkan kontrol disabled sebagai pengganti penghapusan aksi yang tidak berwenang;
- jangan memfilter data lintas tenant atau lintas unit hanya di browser.

## Testing Strategy

Ketika dashboard tersebut diimplementasikan, pengujian minimal harus mencakup:

### Authorization contract

- Pengawas mendapat data read-only sesuai koperasi aktif.
- Pengawas ditolak pada endpoint mutasi.
- Pengelola hanya mendapat unit assignment aktif.
- Pengubahan `idUnit` pada URL tidak membuka unit lain.
- Data lintas koperasi tidak pernah muncul.

### UI behavior

- Pengawas tidak melihat aksi mutasi.
- Pengelola tidak melihat navigasi atau agregat SHU koperasi.
- Komponen laporan Pengawas mempertahankan metadata perhitungan.
- Empty, loading, error, dan forbidden state dibedakan.

### Accessibility and responsive behavior

- Seluruh dashboard dapat digunakan dengan keyboard.
- Struktur heading dan landmark konsisten.
- Data tabel tetap terbaca pada 320, 768, 1024, dan 1440 px.

## Boundaries

### Always do

- Menegakkan scope pada backend/API boundary.
- Menjaga Pengawas read-only secara default.
- Menjaga Pengelola terbatas pada assignment unit.
- Menggunakan ulang komponen presentasi tanpa menggunakan ulang kewenangan.
- Membuat spec baru sebelum implementasi dashboard dimulai.

### Ask first

- Memberi permission ekspor kepada Pengawas.
- Memberi akses informasi SHU kepada Pengelola.
- Memberi reversal kepada Pengelola.
- Mengubah metode penurunan role dari jabatan aktif.
- Menggabungkan shell atau navigasi antarperan.

### Never do

- Menganggap hidden menu sebagai otorisasi.
- Mengirim seluruh data koperasi kepada Pengelola lalu memfilter di frontend.
- Memberi akses mutasi kepada Pengawas secara default.
- Mengimplementasikan dashboard tersebut dalam inisiatif SHU versi pertama.
- Menambahkan endpoint atau route aktif berdasarkan dokumen rancangan ini saja.

## Success Criteria

- [ ] Batas kewenangan Pengurus, Pengawas, dan Pengelola terdokumentasi tanpa tumpang tindih ambigu.
- [ ] Route usulan dan statusnya sebagai rancangan, bukan kontrak aktif, dinyatakan jelas.
- [ ] Matriks akses mencakup laporan SHU, transaksi anggota, simpanan sukarela, reversal, dan scope unit.
- [ ] Aturan reuse memisahkan komponen presentasi dari otorisasi dan pengambilan data.
- [ ] Risiko IDOR melalui perubahan `idUnit` disebutkan dan mitigasinya ditempatkan di backend.
- [ ] Modul ini tidak menambahkan route, navigasi, komponen, mock endpoint, atau dependency.

## Open Questions for Future Initiative

- Apakah Pengawas boleh mengekspor laporan dengan watermark?
- Apakah Pengelola boleh melakukan reversal atau harus meminta Pengurus?
- Apakah satu Pengelola dapat memiliki lebih dari satu assignment unit aktif?
- Apakah audit Pengawas membutuhkan komentar/temuan atau hanya akses baca?
- Apakah laporan SHU memiliki status rekonsiliasi/disahkan pada fase berikutnya?

Pertanyaan tersebut tidak memblokir inisiatif frontend SHU versi pertama.
