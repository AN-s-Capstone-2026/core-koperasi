# Spec: SHU Reporting

Module ID: `shu-reporting`
Capability map: [`SPEC-MAP-shu.md`](SPEC-MAP-shu.md)
Depends on:

- [`SPEC-shu-data-foundation.md`](SPEC-shu-data-foundation.md)
- [`SPEC-retail-member-activity.md`](SPEC-retail-member-activity.md)

## Assumptions

1. Fitur ditempatkan pada dashboard Pengurus dan memakai `PengurusShell` serta pola navigasi yang sudah ada.
2. Route utama adalah `/dashboard/pengurus/shu`; filter dan sub-tampilan disimpan pada URL bila perlu dibagikan atau dimuat ulang.
3. Versi pertama memiliki dua fokus informasi: kinerja Toko dan kontribusi anggota, bukan kalkulator pembagian SHU.
4. Tahun kalender berjalan menjadi periode awal, tetapi Pengurus dapat mengubah tanggal mulai dan selesai.
5. Backend mengirim seluruh agregat; UI hanya memformat, memfilter melalui request, dan menyajikan data.
6. Simpanan sukarela ditampilkan berdampingan dengan aktivitas Toko, tetapi tidak dijumlahkan menjadi satu kontribusi atau skor.
7. Informasi dapat dilihat Pengurus saja pada versi pertama.
8. Data kosong tetap merupakan hasil valid dan harus dibedakan dari kegagalan request.

## Objective

Menyediakan halaman Pengurus yang ringkas, dapat diaudit, dan mudah dipindai untuk melihat informasi dasar proses SHU berdasarkan satu periode: penghasilan bersih Toko dan kontribusi anggota dari transaksi Toko serta simpanan sukarela.

Halaman harus membantu Pengurus menjawab:

1. Berapa total penghasilan bersih seluruh Toko pada periode ini?
2. Toko mana yang menghasilkan pendapatan, HPP, beban, dan penghasilan bersih tertentu?
3. Anggota mana yang bertransaksi, berapa kali, dengan nominal berapa, dan kapan terakhir bertransaksi?
4. Berapa kontribusi simpanan sukarela tiap anggota pada periode yang sama?
5. Kapan angka dihitung dan versi perhitungan apa yang digunakan?

Halaman tidak menjawab berapa nominal SHU yang diterima anggota.

## Information Architecture

### Route

```text
/dashboard/pengurus/shu
```

Satu route dengan dua section utama dipilih agar periode tetap konsisten dan Pengurus dapat membandingkan angka tanpa berpindah konteks:

1. **Ringkasan & Unit Toko**
2. **Kontribusi Anggota**

Detail anggota dibuka melalui dialog atau panel terfokus yang dapat ditutup dan mengembalikan fokus ke baris pemicu. Deep-link detail tidak diwajibkan pada versi pertama.

### Page hierarchy

1. Judul dan deskripsi singkat bahwa data merupakan informasi dasar, bukan hasil pembagian.
2. Pemilih periode dengan tombol “Terapkan” dan pilihan cepat tahun berjalan/tahun sebelumnya.
3. Metadata `dihitung_pada` dan `versi_perhitungan`.
4. Ringkasan total pendapatan, HPP, beban, dan penghasilan bersih.
5. Tabel rincian Toko.
6. Tabel kontribusi anggota beserta pencarian, pengurutan, dan pagination.

## Design Contract

### Direction

**Industrial-utilitarian reporting:** padat, tenang, dan audit-friendly. Gunakan bahasa visual dashboard Pengurus yang sudah ada—permukaan putih, border slate, aksen emerald untuk tindakan/angka positif, tipografi mono untuk nominal—tanpa gradient, shadow dekoratif, kartu membulat berlebihan, atau visual “fintech” generik.

### Information priority

- Penghasilan bersih adalah angka utama, bukan seluruh metrik dengan bobot visual sama.
- Pendapatan, HPP, dan beban menjadi konteks penyusun.
- Nilai negatif memakai tanda minus dan teks status; warna tidak menjadi satu-satunya pembeda.
- Tabel dipilih daripada card grid untuk data unit dan anggota karena pengguna perlu membandingkan baris.

### Responsive behavior

- **320 px:** ringkasan menjadi daftar vertikal; tabel memakai container horizontal dengan kolom identitas tetap terbaca; filter ditumpuk.
- **768 px:** kartu ringkasan dua kolom; filter anggota dapat sejajar sebagian.
- **1024 px ke atas:** empat metrik ringkasan satu baris dan tabel penuh.
- Tidak ada data penting yang hanya tersedia melalui hover.

### Patterns to reject

- Donut/pie chart tanpa kebutuhan analitis yang jelas.
- Ranking anggota yang menyiratkan bobot pembagian SHU.
- Satu “skor kontribusi” gabungan.
- Hijau/merah sebagai satu-satunya penyampai laba/rugi.
- Animasi angka yang menghambat pembacaan atau audit.

## UI States

### Loading

- Skeleton mengikuti bentuk metrik dan baris tabel.
- Container memakai `aria-busy="true"` dan label loading yang jelas.
- Perubahan filter mempertahankan struktur halaman agar tidak terjadi layout shift besar.

### Empty

- Belum ada Toko: jelaskan bahwa informasi unit belum tersedia dan berikan tautan ke Unit Usaha.
- Tidak ada transaksi pada periode: tampilkan angka nol dan penjelasan, bukan error.
- Tidak ada simpanan sukarela: kolom tetap menampilkan `Rp 0`/tanggal `—`.
- Pencarian anggota tidak cocok: tampilkan empty state khusus filter dengan tombol reset.

### Error

- Ringkasan, unit, dan anggota dapat gagal secara independen; kegagalan satu section tidak menghapus data section lain.
- Setiap error menyediakan aksi coba lagi.
- Pesan tidak menampilkan detail internal backend.

### Stale or reconciliation metadata

- `dihitung_pada` dan `versi_perhitungan` selalu terlihat dekat ringkasan.
- UI tidak menggunakan label “final”, “disahkan”, atau “siap dibagikan” karena data hanya informasi dasar.

## Component Architecture

```text
app/dashboard/pengurus/shu/
├── page.tsx
├── _components/
│   ├── PeriodeShuForm.tsx
│   ├── RingkasanShu.tsx
│   ├── PenghasilanUnitTable.tsx
│   ├── KontribusiAnggotaTable.tsx
│   └── DetailKontribusiAnggotaDialog.tsx
└── _hooks/
    ├── useRingkasanShu.ts
    ├── usePenghasilanUnit.ts
    └── useKontribusiAnggota.ts
```

Aturan komponen:

- `page.tsx` mengoordinasikan periode dan layout, bukan melakukan fetch langsung.
- Hook memisahkan server state untuk tiap section agar retry dapat dilakukan independen.
- Komponen tabel menerima data yang siap ditampilkan dan callback eksplisit.
- Komponen yang melampaui sekitar 200 baris dipecah berdasarkan tanggung jawab, bukan berdasarkan fragmen markup acak.
- Tidak menambah state-management library; gunakan state lokal, hook, dan URL search params.

## Tech Stack

- Next.js `16.3.5`
- React `19.2.8`
- TypeScript `^5`
- Tailwind CSS `^4`
- Client API dan tipe dari `shu-data-foundation`

Tidak ada dependency visual atau chart baru.

## Commands

Dijalankan dari `clients/web`:

```powershell
pnpm test
pnpm exec tsc --noEmit
pnpm lint
pnpm build
node mock/mock-api.mjs
pnpm dev
```

## Code Style

- Gunakan semantic HTML: satu `h1`, section dengan `h2`, `table` untuk data tabular, dan `button` untuk aksi.
- Nominal diformat melalui satu formatter Rupiah bersama, dengan angka mentah tetap integer.
- Label dan copy memakai Bahasa Indonesia yang lugas.
- Filter tidak berjalan pada seluruh dataset lokal; query diteruskan ke endpoint.
- Hindari arbitrary spacing dan inline style; ikuti skala Tailwind/pola dashboard yang ada.

```tsx
<section aria-labelledby="ringkasan-shu">
  <div className="flex flex-wrap items-end justify-between gap-3">
    <div>
      <h2 id="ringkasan-shu" className="font-semibold text-slate-950">
        Ringkasan penghasilan Toko
      </h2>
      <p className="text-xs text-slate-500">
        Informasi dasar, bukan hasil pembagian SHU.
      </p>
    </div>
    <p className="text-xs text-slate-500">Dihitung {labelWaktu(dihitungPada)}</p>
  </div>
</section>
```

## Interaction Rules

1. Periode awal adalah 1 Januari sampai 31 Desember tahun berjalan di zona `Asia/Jakarta`.
2. Tanggal selesai tidak boleh sebelum tanggal mulai.
3. Perubahan input belum mengubah data sampai Pengurus menekan “Terapkan”.
4. Periode yang diterapkan tercermin pada URL agar reload mempertahankan konteks.
5. Pencarian anggota memakai debounce dan reset pagination ke halaman pertama.
6. Pengurutan hanya memakai opsi yang didukung kontrak: nama, jumlah transaksi, total nominal transaksi, total setoran sukarela, atau transaksi terakhir.
7. Klik nama/baris anggota membuka detail; jalur keyboard menggunakan tombol/tautan nyata.
8. Dialog mengelola fokus awal, Escape, penutupan, dan pengembalian fokus.
9. Nilai nol selalu ditampilkan eksplisit; tanggal kosong memakai `—` dengan label yang dapat dipahami pembaca layar.
10. Data transaksi Toko dan simpanan sukarela diberi kelompok kolom terpisah.

## Testing Strategy

### Unit and component-adjacent tests

- Rentang tanggal default dan validasi periode.
- Serialisasi periode/filter ke URL dan request.
- Format angka nol, negatif, serta tanggal `null`.
- Reset halaman saat pencarian atau pengurutan berubah.

### Integration with mock

- Ringkasan dan tabel unit menampilkan nilai seed yang konsisten.
- Perubahan periode mengubah seluruh section ke periode yang sama.
- Kontribusi anggota tetap memisahkan transaksi Toko dan simpanan sukarela.
- Search, sort, dan pagination memakai hasil server/mock.
- Detail anggota menunjukkan rincian yang sesuai dengan baris terpilih.
- Error satu endpoint tidak menghilangkan section lain yang berhasil.

### Accessibility and browser verification

- Tab order logis dari periode hingga tabel anggota.
- Seluruh filter memiliki label terlihat.
- Tabel memiliki caption atau heading yang terasosiasi.
- Dialog dapat digunakan dengan keyboard dan fokus kembali ke pemicu.
- Status loading/error diumumkan secara tepat tanpa pengumuman berulang.
- Verifikasi viewport 320, 768, 1024, dan 1440 px.
- Tidak ada error console atau request berulang tanpa batas.

### Project verification

- `pnpm test`, typecheck, lint, dan build lulus.
- Alur utama diverifikasi terhadap mock server pada browser nyata.

## Boundaries

### Always do

- Mempertahankan periode yang sama untuk seluruh section.
- Menampilkan metadata waktu dan versi perhitungan.
- Menyediakan loading, empty, error, dan retry state.
- Menjaga tabel dapat digunakan dengan keyboard dan pembaca layar.
- Mengikuti pola visual dashboard Pengurus yang sudah ada.
- Menjelaskan bahwa data bukan hasil pembagian SHU.

### Ask first

- Menambah chart, dependency, route baru, ekspor file, atau penyimpanan periode favorit.
- Mengubah navigasi utama selain menambahkan satu item SHU.
- Menggabungkan kontribusi transaksi dan simpanan menjadi satu nilai.
- Menambahkan kemampuan edit/koreksi data dari halaman laporan.
- Mengubah kontrak API yang sudah disetujui pada modul fondasi.

### Never do

- Menampilkan nominal hak SHU anggota.
- Membuat ranking yang diklaim menentukan pembagian SHU.
- Menghitung ulang agregasi backend dari halaman transaksi terpaginasikan.
- Menyamarkan data kosong sebagai error atau sebaliknya.
- Menampilkan data lintas koperasi.
- Mengimplementasikan dashboard Pengawas atau Pengelola dalam modul ini.

## Success Criteria

- [ ] Pengurus dapat membuka `/dashboard/pengurus/shu` dari navigasi dashboard.
- [ ] Periode awal benar dan periode yang diterapkan dipertahankan dalam URL.
- [ ] Halaman menampilkan total pendapatan, HPP, beban, dan penghasilan bersih beserta metadata perhitungan.
- [ ] Tabel unit menampilkan komponen penghasilan setiap Toko dan menangani nilai negatif secara tekstual serta visual.
- [ ] Tabel anggota menampilkan jumlah transaksi, total nominal, transaksi terakhir, jumlah setoran sukarela, total setoran, dan setoran terakhir sebagai dua kelompok terpisah.
- [ ] Pencarian, pengurutan, serta pagination anggota dilakukan melalui API/mock.
- [ ] Detail anggota dapat dibuka dan ditutup sepenuhnya dengan keyboard.
- [ ] Loading, empty, partial-error, dan retry state tersedia untuk setiap section.
- [ ] Halaman berfungsi pada viewport 320, 768, 1024, dan 1440 px tanpa kehilangan informasi.
- [ ] Tidak ada teks atau visual yang menyatakan data sebagai nominal pembagian SHU final.
- [ ] Test, typecheck, lint, build, dan pemeriksaan browser terhadap mock lulus.

## Open Questions

Tidak ada pertanyaan yang memblokir versi pertama. Ekspor laporan, status rekonsiliasi formal, dan persetujuan laporan dapat dipertimbangkan setelah alur informasi dasar digunakan oleh Pengurus.
