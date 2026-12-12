# Intent: Informasi Dasar SHU Frontend

## Outcome

Membangun frontend pencatatan transaksi anggota pada unit usaha berjenis **Toko** dan menyajikan informasi dasar yang diperlukan pengurus untuk proses pembagian SHU.

## Pengguna

Pengguna tahap pertama adalah **Pengurus koperasi**.

## Cakupan

- Transaksi penjualan Toko dapat dikaitkan dengan anggota koperasi.
- Informasi disajikan berdasarkan tahun buku/periode SHU yang dipilih.
- Informasi SHU mencakup:
  - penghasilan bersih setiap Toko;
  - total penghasilan bersih seluruh Toko;
  - jumlah transaksi setiap anggota;
  - total nominal transaksi setiap anggota;
  - tanggal transaksi terakhir setiap anggota;
  - simpanan sukarela sebagai indikator kontribusi yang terpisah dari transaksi Toko.
- Backend menyediakan agregasi penghasilan bersih beserta rinciannya; frontend tidak menghitung penghasilan bersih dari seluruh transaksi.
- Frontend menggunakan mock API/data agar dapat dikembangkan dan didemonstrasikan tanpa menunggu backend.
- Kebutuhan endpoint dan kontrak data untuk tim backend harus didokumentasikan.

## Batasan

- Pekerjaan hanya mencakup frontend, mock API, dan dokumentasi kontrak endpoint.
- Frontend tidak menentukan rumus, bobot, atau nominal pembagian SHU anggota.
- Implementasi backend dan penyimpanan data berada di luar cakupan.
- Pencatatan aktivitas anggota pada jenis unit selain Toko ditunda.
- Dashboard Pengawas dan Pengelola Unit hanya dicatat sebagai rancangan lanjutan.

## Arah Lanjutan

- Memperluas pencatatan aktivitas anggota ke semua jenis unit usaha.
- Menyediakan dashboard Pengawas dengan akses baca untuk pemeriksaan informasi SHU.
- Menyediakan dashboard Pengelola Unit yang dibatasi pada unit yang menjadi tanggung jawabnya.
