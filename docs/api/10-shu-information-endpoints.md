# Endpoint yang Dibutuhkan — Informasi Dasar SHU

> Konsumen: `clients/web` → `/dashboard/pengurus/shu`
> Cakupan: agregasi read-only untuk periode tanggal inklusif; bukan kalkulasi pembagian SHU.
> Status: kontrak frontend + mock; route ini belum terdaftar pada backend Go.

## Konvensi

- Auth wajib; Pengurus harus memiliki jabatan aktif pada koperasi di path.
- `tanggal_mulai` dan `tanggal_selesai` wajib, format `YYYY-MM-DD`, keduanya inklusif, zona `Asia/Jakarta`.
- Nominal berupa integer Rupiah. Transaksi umum dan transaksi `Dibalik` tidak masuk aktivitas anggota.
- Simpanan sukarela merupakan indikator terpisah dan hanya mencakup setoran efektif dalam periode.
- Semua agregat membawa `dihitung_pada` (ISO-8601) dan `versi_perhitungan`.
- Sukses: `{ "success": true, "data": ... }`; gagal: `{ "success": false, "error": { "code": "...", "message": "..." } }`.
- Daftar terpaginasikan membawa `meta: { "page": 1, "limit": 20, "total": 42 }`.

## Ringkasan endpoint

| Method & path | Kegunaan |
|---|---|
| `GET /koperasi/:idKoperasi/shu/informasi/ringkasan` | Total pendapatan, HPP, beban, dan penghasilan bersih seluruh Toko |
| `GET /koperasi/:idKoperasi/shu/informasi/unit-usaha` | Komponen penghasilan per Toko |
| `GET /koperasi/:idKoperasi/shu/informasi/anggota` | Kontribusi anggota terpaginasikan |
| `GET /koperasi/:idKoperasi/shu/informasi/anggota/:idAnggota` | Detail sumber kontribusi anggota |

## Query

Semua endpoint: `tanggal_mulai`, `tanggal_selesai`. Daftar anggota juga menerima `q`, `urut` (`nama|jumlah_transaksi|total_transaksi|total_simpanan|transaksi_terakhir`), `arah` (`asc|desc`), `page`, dan `limit` (maks. 100).

## Bentuk data

Ringkasan dan tiap unit mengirim `total_pendapatan`, `total_hpp`, `total_beban`, dan `penghasilan_bersih`. Penghasilan bersih dihitung backend; frontend tidak menurunkannya kembali. Unit juga mengirim `id_unit_usaha`, `nama_unit`, dan `jumlah_transaksi`.

Kontribusi anggota:

```json
{
  "id_anggota": 12,
  "no_anggota": "AGT-0012",
  "nama": "Siti Aminah",
  "transaksi_toko": { "jumlah_transaksi": 4, "total_nominal": 185000, "transaksi_terakhir": "2026-10-19" },
  "simpanan_sukarela": { "jumlah_setoran": 3, "total_setoran": 300000, "setoran_terakhir": "2026-09-10" }
}
```

Detail anggota menambah `periode` dan `unit_usaha[]` berisi agregat transaksi anggota per Toko.

## Definisi agregat

- `total_pendapatan`: total penjualan Toko efektif pada periode.
- `total_hpp`: HPP transaksi efektif pada periode.
- `total_beban`: pengeluaran operasional yang diklasifikasikan backend sebagai beban periode.
- `penghasilan_bersih = total_pendapatan - total_hpp - total_beban`, dihitung backend.
- Aktivitas anggota hanya memakai penjualan `jenis_pelanggan = Anggota`, `id_anggota` valid, dan status efektif.
- Reversal mempertahankan audit trail tetapi meniadakan kontribusi transaksi asal.

## Error minimum

`VALIDATION_ERROR` (400), `UNAUTHORIZED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), dan `INTERNAL_ERROR` (500). Respons kosong valid memakai angka `0`, tanggal `null`, atau array `[]`; bukan `404`.
