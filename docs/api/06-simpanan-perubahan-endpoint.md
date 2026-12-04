# Perubahan & Tambahan Endpoint — Fitur Simpanan & Tagihan

> **Status: dokumen aditif.** Isi dokumen ini **tidak menggantikan** `docs/api/05-pengurus-endpoints.md`
> maupun `docs/api/06-simpanan-endpoints.md`. Backend team tetap memakai kedua dokumen itu
> sebagai acuan utama. File ini hanya mencatat **apa yang berubah dan apa yang bertambah**
> selama pengerjaan fitur Simpanan & Tagihan, supaya penomoran, field, dan perilaku baru
> tidak perlu diselipkan ke dokumen yang sedang dikerjakan.
>
> Acuan rencana: `clients/web/tasks/plan.md` (keputusan D1–D6, Q1–Q4).
> Tanggal pencatatan: 2026-11. Pemilik area: `clients/web` → `/dashboard/pengurus/simpanan`
> dan `/dashboard/anggota/tagihan-simpanan`.

## Ringkasan dampak

| Kategori | Jumlah | Dampak ke backend |
|---|---|---|
| Endpoint **baru** (kontrak baru, tidak menyentuh yang lama) | 13 (S1–S13) | Implementasi baru; tidak ada perubahan pada kode yang sudah ada |
| Endpoint **berubah** (field/opsi tambahan pada endpoint yang sudah disepakati) | 1 (#9 `GET .../anggota`) | Perlu menambah 2 field opsional; **tidak breaking** |
| Endpoint **tidak berubah** | #1–#8, #10–#16 | Tidak ada aksi |
| Perilaku yang **ditolak/dihapus** (Q4) | 1 (penarikan sukarela) | Tidak perlu diimplementasikan |

Semua endpoint baru berada di bawah path `/koperasi/:idKoperasi/simpanan/...` (kecuali S8,
yang bersarang di bawah `/anggota/:idAnggota`). Tidak ada path lama yang dipindah, tidak ada
nomor endpoint lama yang digeser, dan tidak ada field lama yang dihapus.

---

## 1. Endpoint baru — klasifikasi per area

Ringkasan pembagian area agar backend team bisa memetakan ke orang/hari kerja yang berbeda.
**Detail kontrak lengkap (JSON, error, aturan) tetap di `06-simpanan-endpoints.md`** — kolom
"§06" menunjuk ke bagiannya.

### 1.1 Konfigurasi nominal (3 endpoint)

| # | Method & Path | §06 | Kegunaan |
|---|---|---|---|
| S1 | `GET /koperasi/:idKoperasi/simpanan/konfigurasi` | S1 | Snapshot aktif + `riwayat[]` effective-dated |
| S2 | `PUT /koperasi/:idKoperasi/simpanan/konfigurasi` | S2 | Ubah nominal → tulis baris riwayat baru (upsert per `berlaku_mulai`) |
| S13 | `POST /koperasi/:idKoperasi/simpanan/konfigurasi/pratinjau` | S13 | Hitung dampak perubahan tanpa menulis data |

Butuh permission: `simpanan.view` (S1, S13), `simpanan.config` (S2, S13).

### 1.2 Override nominal per periode (2 endpoint)

| # | Method & Path | §06 | Kegunaan |
|---|---|---|---|
| S3 | `GET /koperasi/:idKoperasi/simpanan/nominal-periode` | S3 | Daftar override per periode |
| S4 | `PUT /koperasi/:idKoperasi/simpanan/nominal-periode/:periode` | S4 | Set override satu periode — **satu nominal untuk semua anggota** (Q1) |

Butuh permission: `simpanan.view` (S3), `simpanan.config` (S4).

### 1.3 Tagihan (3 endpoint)

| # | Method & Path | §06 | Kegunaan |
|---|---|---|---|
| S5 | `GET /koperasi/:idKoperasi/simpanan/tagihan` | S5 | Daftar tagihan lintas anggota + `meta` pagination |
| S6 | `GET /koperasi/:idKoperasi/simpanan/tagihan/ringkasan` | S6 | Kartu ringkasan halaman Tagihan |
| S7 | `GET /koperasi/:idKoperasi/simpanan/tagihan/matriks` | S7 | Matriks "buku arisan" anggota × 12 bulan |

Butuh permission: `simpanan.view`.

### 1.4 Transaksi (4 endpoint)

| # | Method & Path | §06 | Kegunaan |
|---|---|---|---|
| S9 | `POST /koperasi/:idKoperasi/simpanan/transaksi` | S9 | Catat setoran + alokasi; **wajib** header `Idempotency-Key` |
| S10 | `GET /koperasi/:idKoperasi/simpanan/transaksi` | S10 | Riwayat transaksi + `meta` |
| S11 | `GET /koperasi/:idKoperasi/simpanan/transaksi/:idTransaksi` | S11 | Detail transaksi + alokasi (bukti) |
| S12 | `POST /koperasi/:idKoperasi/simpanan/tagihan/generate` | S12 | Generator tagihan manual (opsional, pengganti cron) |

Butuh permission: `simpanan.view` (S10, S11), `simpanan.record` (S9), `simpanan.config` (S12).

### 1.5 Data simpanan per anggota (1 endpoint)

| # | Method & Path | §06 | Kegunaan |
|---|---|---|---|
| S8 | `GET /koperasi/:idKoperasi/anggota/:idAnggota/simpanan` | S8 | Tagihan outstanding + saldo sukarela + riwayat anggota |

Butuh permission: `simpanan.view`.

> **Catatan penonjolan path:** S8 satu-satunya endpoint baru yang berada di bawah segmen
> `/anggota/...`. Itu disengaja: resource yang diminta adalah *simpanan milik seorang anggota*,
> sehingga path-nya bersarang. Backend team yang mengerjakan `#10 GET /anggota/:idAnggota`
> cukup menambah satu route saudara (`/simpanan`) pada handler grup yang sama.

### 1.6 Permission baru

| Permission | Dipakai oleh | Keterangan |
|---|---|---|
| `simpanan.view` | S1, S3, S5–S8, S10, S11, S13 | Baca data simpanan koperasi |
| `simpanan.record` | S9 | Mencatat setoran |
| `simpanan.config` | S2, S4, S12 | Mengubah nominal & menjalankan generator |

Ketiganya **tambahan** — tidak mengubah permission yang sudah ada (`anggota.view`,
`anggota.update`, dan seterusnya tetap seperti di `05-pengurus-endpoints.md`).

---

## 2. Endpoint yang berubah — `#9 GET /koperasi/:idKoperasi/anggota`

Satu-satunya endpoint yang sudah disepakati di `05-pengurus-endpoints.md` dan mendapat
penambahan field. **Bersifat aditif dan non-breaking**: klien lama tetap jalan karena kedua
field opsional.

### 2.1 Field baru

```diff
 {
   "success": true,
   "data": [
     {
       "id_anggota": 7,
       "no_anggota": "KSP-2026-0007",
       "nama": "Siti Aminah",
       "nik": "3201**********07",
       "nama_jenis": "Anggota Penuh",
       "nama_unit": "Unit Simpan Pinjam",
       "status_keanggotaan": "Aktif",
       "tanggal_masuk": "2026-03-01",
+      "status_pengurus": true,
+      "jabatan_aktif": [
+        { "id_jabatan": 2, "nama_jabatan": "Sekretaris" }
+      ]
     }
   ],
   "meta": { "page": 1, "limit": 20, "total": 148 }
 }
```

### 2.2 Aturan kedua field

| Field | Tipe | Aturan |
|---|---|---|
| `status_pengurus` | `boolean` (opsional) | `true` bila anggota memegang **jabatan aktif non-pengawas**: `status = "Aktif"` **dan** `periode_selesai = null`. Jabatan **pengawas tidak dihitung**. |
| `jabatan_aktif` | `array` (opsional) | Daftar jabatan aktif **non-pengawas** untuk keterangan badge (`title`/`aria-label`). Boleh `[]`. Pengawas tidak pernah masuk daftar ini. |

### 2.3 Kenapa pengawas dikecualikan

Peran diturunkan dari jabatan aktif, bukan dari kolom `role` (tidak ada kolom tersebut).
Aturan turunan peran di `lib/roles.ts`:

| Kondisi jabatan | Peran turunan |
|---|---|
| Ada jabatan aktif **non-pengawas** | Anggota **+ Pengurus** |
| Hanya jabatan aktif **pengawas** | Anggota + Pengawas |
| Tidak ada jabatan aktif | Anggota |

Karena itu anggota yang hanya menjabat **Pengawas** harus mendapat `status_pengurus: false`
agar UI **tidak** menampilkan badge "Pengurus". Kalau backend menghitung semua jabatan,
pengawas akan salah ditampilkan sebagai pengurus.

### 2.4 Kontrak lama tetap berlaku

- `meta` (`page`, `limit`, `total`) **tetap wajib** — tidak berubah.
- `nik` **tetap ter-masking** — tidak berubah.
- Semua filter & query (`q`, `status`, `id_jenis_anggota`, `page`, `limit`) **tidak berubah**.
- Urutan & isi baris lain **tidak berubah**; hanya dua field baru di tiap objek.
- Endpoint **#10 (detail anggota)** tidak mendapat field ini. Riwayat jabatan lengkap tetap
  hanya di #10.

### 2.5 Perilaku frontend bila field belum dikirim

Frontend **tidak menebak**. Bila `status_pengurus` tidak ada di respons, badge tidak
dirender — UI tidak mengambil kesimpulan dari `jabatan` di endpoint #10. Ini disengaja agar
backend bisa merilis #9 lebih dulu tanpa memicu tampilan yang salah.

Artinya: **field ini boleh diimplementasikan menyusul.** Tidak ada deadline keras dari UI.

---

## 3. Aksi cepat `Jadikan` / `Cabut Pengurus` — tanpa endpoint baru

Aksi ini **tidak menambah endpoint apa pun**. Yang berubah hanya cara frontend memakainya.

| Aksi UI | Endpoint yang dipakai | Dokumen asal | Perubahan |
|---|---|---|---|
| Isi dropdown jabatan | `GET /koperasi/:idKoperasi/jabatan` | `05` #14 | **Tidak berubah** — tapi frontend wajib menyaring jabatan pengawas |
| Jadikan pengurus | `POST /koperasi/:idKoperasi/anggota/:idAnggota/jabatan` | `05` #15 | **Tidak berubah** |
| Cabut / akhiri jabatan | `PATCH /koperasi/:idKoperasi/anggota/:idAnggota/jabatan/:idJabatan` | `05` #16 | **Tidak berubah** — dipanggil per jabatan (loop), bukan bulk |

### 3.1 Yang perlu backend pastikan (bukan perubahan kontrak)

1. **#14 tidak mengembalikan jabatan pengawas** pada respons dropdown, atau menyertakan
   penanda agar frontend bisa menyaringnya. Kontrak #14 saat ini hanya menyebut
   `struktural.status = 'Aktif'` sebagai filter. Kalau daftar jabatan koperasi memang
   memuat baris pengawas, **paling mudah**: backend memfilter `kategori != pengawas`.
   Bila filter itu tidak dilakukan, frontend akan menyaring sendiri — tapi butuh sinyal
   pembeda (lihat §3.2).
2. **#16 idempoten untuk PATCH berulang** — mengakhiri jabatan yang sudah `Selesai`
   sebaiknya `200` (no-op) atau `409 INVALID_STATUS_TRANSITION` yang jelas, bukan `500`.
3. **#15 menolak duplikasi jabatan aktif** — `409 JABATAN_AKTIF_DUPLICATE` (sudah ada di
   kontrak).

### 3.2 Sinyal pembeda pengawas (usulan, opsional)

Bila backend memilih **tidak** memfilter #14, tambahkan satu field pada respons #14:

```json
{
  "success": true,
  "data": [
    { "id_jabatan": 2, "nama_jabatan": "Sekretaris", "tingkat": 2, "kategori": "Pengurus" },
    { "id_jabatan": 9, "nama_jabatan": "Ketua Pengawas", "tingkat": 2, "kategori": "Pengawas" }
  ]
}
```

- `kategori` (opsional): `"Pengurus"` | `"Pengawas"`.
- Bila tidak dikirim, frontend memakai daftar nama pengawas dari konfigurasi statis dan
  membatasi pilihan ke jabatan yang bukan pengawas. **Tidak ada keyakinan 100%** di jalur
  ini — karena itu field ini *disarankan*.

> Ini **satu-satunya** usulan perubahan bentuk pada endpoint lama #14. Sifatnya opsional:
> tanpa field ini aksi tetap berjalan, hanya penyaringan pengawas menjadi kurang kokoh.

---

## 4. Perilaku yang ditolak/dihapus — penarikan sukarela (Q4)

Penarikan simpanan sukarela **di luar lingkup**. Aturannya belum disepakati (siapa yang
berwenang menyetujui, batas penarikan, bukti/berita acara, dampak ke simpanan lain).

| Hal | Keputusan |
|---|---|
| S9 body | **Tidak ada** field `arah`. Hanya setoran. |
| `arah: "Setor"` (klien lama) | Ditoleransi & diabaikan (kompatibilitas). |
| `arah: "Tarik"` | **Ditolak** `400 VALIDATION_ERROR` — jangan diam-diam dicatat sebagai setoran. |
| S8 | **Tidak mengirim** `total_penarikan`; `saldo` = akumulasi setoran. |
| S10 | **Tidak punya** filter `arah`. |
| Error `SALDO_TIDAK_CUKUP` | **Tidak dipakai**. |
| Kolom `arah` di `TRANSAKSI_SIMPANAN` | **Tidak ada** di skema usulan. |
| UI | **Tidak ada** aksi tarik di mana pun. |

Bila aturan penarikan sudah jelas, tambahkan sebagai revisi kontrak (varian `arah: "Tarik"`
pada S9 + field saldo terkait) tanpa mengubah bentuk setoran yang sudah ada.

---

## 5. Jawaban open question yang mengubah bentuk kontrak

Empat pertanyaan di `plan.md` §4b memengaruhi kontrak. Ringkasnya:

| # | Pertanyaan | Keputusan | Akibat pada kontrak |
|---|---|---|---|
| Q1 | Override nominal per periode: per anggota, per periode, atau keduanya? | **Satu nominal untuk semua anggota koperasi** pada periode itu | S4 **tanpa** `id_anggota`; tabel `NOMINAL_SIMPANAN_PERIODE` ber-`UNIQUE(id_koperasi, periode)` |
| Q2 | Saat nominal pertama kali diisi (dari 0), tagihan dibuat surut sampai kapan? | **Mengikuti `berlaku_mulai`**; default bulan berjalan, pengurus boleh memilih bulan lampau | Rentang generator (S5/S12): `max(tanggal_masuk, berlaku_mulai baris pertama)` → bulan berjalan |
| Q3 | Nominal diubah → tagihan periode terdampak dihitung ulang? | **Ya, seluruh tagihan dihitung ulang**, termasuk yang sebelumnya lunas; `terbayar` tetap dan `sisa = nominal efektif baru - terbayar`. Simpan ditolak bila nominal efektif baru `< terbayar` | Perilaku S2/S4/S13 + error `NOMINAL_DI_BAWAH_TERBAYAR` |
| Q4 | Aturan penarikan sukarela? | **Ditunda — di luar lingkup** | Lihat §4 di atas |

Semua jawaban ini **sudah tertuang** di `06-simpanan-endpoints.md`. Bagian ini hanya
menjelaskan *asal-muasalnya* agar backend tidak mengira bentuk S4/S2 muncul tanpa alasan.

---

## 6. Aturan kontrak yang rawan salah implementasi

Daftar ini bukan kontrak baru — semuanya sudah ada di `06`. Disaring ke titik yang paling
sering jadi sumber bug saat backend menyusul.

| # | Aturan | Kenapa penting |
|---|---|---|
| 1 | `nominal = 0` berarti **belum diatur**, bukan "tagihan Rp0" | Tidak boleh membuat tagihan, dan **tidak** boleh menghitung ulang tagihan lama menjadi 0 |
| 2 | Periode **sebelum baris konfigurasi pertama** tidak punya nominal | Tidak ada tagihan sama sekali — beda dengan tagihan bernilai 0 |
| 3 | Nominal bersifat **effective-dated** | Nominal periode P = baris riwayat terakhir dengan `berlaku_mulai <= P` |
| 4 | `berlaku_mulai` sama → **upsert**, bukan insert baru | `UNIQUE(id_koperasi, berlaku_mulai)` di `RIWAYAT_KONFIGURASI_SIMPANAN` |
| 5 | Generator tagihan **idempoten & lazy** | Kunci `UNIQUE(id_anggota, jenis_simpanan, periode)`; aman dipanggil berulang |
| 6 | Status tagihan **diturunkan**, bukan disimpan | Urutan: `Lunas` → `Jatuh Tempo` → `Dibayar Sebagian` → `Belum Dibayar` |
| 7 | Batas prepayment `bulan berjalan + 11` (12 periode, bulan berjalan ikut dihitung) | Dihitung dari bulan berjalan, **bukan** dari bulan terakhir yang sudah dibayar |
| 8 | `TAGIHAN_SIMPANAN.terbayar` = cache `SUM(ALOKASI_PEMBAYARAN)` | Wajib diperbarui dalam satu transaksi DB; selisih = bug |
| 9 | Simpanan **Pokok** harus lunas sekali bayar | Tidak ada status sebagian; `400 NOMINAL_MISMATCH` bila kurang |
| 10 | Semua nominal **integer rupiah**, tanpa float | Termasuk total di S6 & S7 |
| 11 | Periode = string `YYYY-MM`, dibandingkan sebagai string | Tidak ada parsing tanggal bulanan |
| 12 | Anggota non-`Aktif` tidak digenerate tagihan baru | Tunggakan lama tetap tampil & tetap bisa dilunasi |
| 13 | `S9` **wajib** `Idempotency-Key` | Scope `(id_koperasi, key)`, retensi ≥ 30 hari |

---

## 7. Skema tabel tambahan (usulan)

Enam tabel baru. Tidak ada tabel lama yang diubah. Verbatim dari `06` §E.

```sql
-- Snapshot aktif; satu baris per koperasi, dibuat otomatis saat koperasi dibuat.
KONFIGURASI_SIMPANAN(
  id_koperasi       PK FK KOPERASI,
  nominal_pokok     BIGINT NOT NULL DEFAULT 0,
  nominal_wajib     BIGINT NOT NULL DEFAULT 0,
  jatuh_tempo_hari  SMALLINT NOT NULL DEFAULT 10,
  berlaku_mulai     CHAR(7) NULL,             -- NULL = belum pernah diatur
  diperbarui_oleh   FK USER NULL,
  diperbarui_pada   TIMESTAMP NULL
)

-- Riwayat effective-dated. Satu periode hanya boleh punya satu baris.
RIWAYAT_KONFIGURASI_SIMPANAN(
  id_konfigurasi    PK,
  id_koperasi       FK KOPERASI,
  nominal_pokok     BIGINT NOT NULL,
  nominal_wajib     BIGINT NOT NULL,
  jatuh_tempo_hari  SMALLINT NOT NULL,
  berlaku_mulai     CHAR(7) NOT NULL,
  diperbarui_oleh   FK USER NOT NULL,
  diperbarui_pada   TIMESTAMP NOT NULL,
  UNIQUE(id_koperasi, berlaku_mulai)
)

-- Override per periode (Q1: satu nominal untuk semua anggota).
NOMINAL_SIMPANAN_PERIODE(
  id_koperasi    FK KOPERASI,
  periode        CHAR(7),
  nominal_wajib  BIGINT NOT NULL,
  diubah_oleh    FK USER NOT NULL,
  diubah_pada    TIMESTAMP NOT NULL,
  PK(id_koperasi, periode)
)

TAGIHAN_SIMPANAN(
  id_tagihan      PK,
  no_tagihan      UNIQUE,
  id_anggota      FK ANGGOTA,
  jenis_simpanan  ENUM('Pokok','Wajib'),
  periode         CHAR(7),
  nominal         BIGINT NOT NULL,
  terbayar        BIGINT NOT NULL DEFAULT 0,
  jatuh_tempo     DATE NOT NULL,
  UNIQUE(id_anggota, jenis_simpanan, periode)
)

TRANSAKSI_SIMPANAN(
  id_transaksi     PK,
  no_referensi     UNIQUE,
  id_anggota       FK ANGGOTA,
  jenis_simpanan   ENUM('Pokok','Wajib','Sukarela'),
  -- Tidak ada kolom `arah`: sampai Q4 semua baris adalah setoran.
  nominal          BIGINT NOT NULL,
  tanggal_bayar    DATE NOT NULL,
  metode           ENUM('Tunai','Transfer'),
  dicatat_oleh     FK USER,
  catatan          TEXT NULL,
  saldo_sebelum    BIGINT NULL,
  saldo_sesudah    BIGINT NULL,
  idempotency_key  VARCHAR(255) NOT NULL
)

ALOKASI_PEMBAYARAN(
  id_transaksi  FK TRANSAKSI_SIMPANAN,
  id_tagihan    FK TAGIHAN_SIMPANAN,
  nominal       BIGINT NOT NULL,
  PK(id_transaksi, id_tagihan)
)

-- Klaim idempotency.
IDEMPOTENCY_KEY(
  id_koperasi    FK KOPERASI,
  kunci          VARCHAR(255),
  request_hash   CHAR(64),
  status         ENUM('in_progress','selesai','gagal'),
  http_status    SMALLINT NULL,
  response_body  JSON NULL,
  dibuat_pada    TIMESTAMP NOT NULL,
  kedaluwarsa    TIMESTAMP NOT NULL,          -- >= 30 hari
  UNIQUE(id_koperasi, kunci)
)
```

---

## 8. Kode error baru

Semua di luar `05` dan **tidak** menggantikan kode error yang sudah ada di sana.

| Kode | HTTP | Kapan muncul |
|---|---|---|
| `MISSING_IDEMPOTENCY_KEY` | 400 | S9 tanpa header `Idempotency-Key` |
| `IDEMPOTENCY_KEY_INVALID` | 400 | Panjang/format key di luar ketentuan |
| `IDEMPOTENCY_KEY_REUSED` | 422 | Key sama, body berbeda |
| `REQUEST_IN_PROGRESS` | 409 | Key sama masih diproses |
| `PERIODE_TIDAK_BERLAKU` | 400 | Periode di luar jendela tagihan atau belum punya nominal |
| `MELEBIHI_BATAS_PREPAYMENT` | 400 | Periode > `bulan berjalan + 11` |
| `ALOKASI_TIDAK_VALID` | 400 | `nominal` alokasi > `sisa`, periode duplikat, atau daftar kosong |
| `NOMINAL_MISMATCH` | 400 | Simpanan pokok dibayar kurang dari sisa penuh |
| `KONFIGURASI_BELUM_DIATUR` | 409 | Mencatat Pokok/Wajib saat nominal jenis itu masih `0` |
| `TAGIHAN_SUDAH_LUNAS` | 409 | Mengalokasikan ke tagihan yang `sisa = 0` |
| `NOMINAL_DI_BAWAH_TERBAYAR` | 409 | Nominal baru < `terbayar` pada tagihan terdampak (Q3) |
| `ANGGOTA_TIDAK_AKTIF` | 409 | Mencatat setoran baru untuk anggota `Keluar`/`Tidak Aktif` |
| `TAGIHAN_NOT_FOUND` | 404 | `id_tagihan` tidak ada |
| `TRANSAKSI_NOT_FOUND` | 404 | `idTransaksi` tidak ada |

> `ANGGOTA_NOT_FOUND` dan `FORBIDDEN` **sudah ada** di `05` — dipakai ulang, tidak diduplikasi.
> `SALDO_TIDAK_CUKUP` **sengaja tidak dipakai** sampai Q4 dibuka.

---

## 9. Urutan implementasi yang disarankan

Dipilih agar backend bisa merilis sebagian tanpa menunggu seluruh fitur. Tiap langkah bisa
selesai & diuji sendiri.

| Langkah | Endpoint | Alasan urutan |
|---|---|---|
| **L1** | S1, S2, S3, S4 | Fondasi: tanpa konfigurasi, tidak ada tagihan yang bisa dibuat |
| **L2** | S5, S6, S12 | Tagihan bisa dibaca & digenerate setelah nominal ada |
| **L3** | S7 | Matriks — turunan dari S5, murni agregasi |
| **L4** | S9, S10, S11 | Pencatatan & bukti; bergantung pada tinggi tagihan dari L2 |
| **L5** | S8 | Endpoint gabungan per anggota; bergantung pada L2 + L4 |
| **L6** | S13 | Pratinjau dampak; bisa menyusul karena sifatnya opsional di UI (form tetap bisa simpan tanpa pratinjau) |
| **L7** | Tambahan `status_pengurus`/`jabatan_aktif` pada #9 | Independen dari L1–L6; bisa kapan saja |

`#9` (L7) sengaja ditaruh terakhir karena **satu-satunya** langkah yang menyentuh endpoint
yang sudah dikerjakan backend, dan UI sudah punya fallback ("tidak menampilkan badge bila
field tidak ada").

---

## 10. Kalau backend ingin kontrak lama ikut diperbarui

Dokumen ini **dibuat untuk menghindari** perubahan pada `05` dan `06` selama pengerjaan.
Setelah fitur stabil dan backend team tidak lagi memegang dokumen tersebut, isi §2, §3.2, dan
§8 bisa di-*merge* balik ke dokumen aslinya:

| Bagian di sini | Tujuan merge nanti |
|---|---|
| §2 (field `#9`) | `05-pengurus-endpoints.md` → blok contoh & catatan di endpoint #9 |
| §3.2 (`kategori` pada #14) | `05-pengurus-endpoints.md` → endpoint #14 |
| §8 (kode error) | `06-simpanan-endpoints.md` §A9 |
| §2–§3 | `06-simpanan-endpoints.md` → jadi subsection baru di bawah S8 |

Sampai saat itu: **`05` dan `06` tidak disentuh.** Dokumen ini yang memegang perubahan.

---

## 11. Riwayat dokumen

| Tanggal | Perubahan |
|---|---|
| 2026-11 | Dokumen dibuat. Memisahkan penambahan dari `05-pengurus-endpoints.md` agar backend team tidak terganggu saat endpoint #1–#16 sedang dikerjakan. |
