# Implementation Plan: Simpanan & Tagihan di Dashboard Pengurus

## 1. Ringkasan

Menambahkan area **Simpanan & Tagihan** di dashboard pengurus yang memungkinkan pengurus:

1. melihat anggota mana yang belum menyetor/melunasi simpanan wajib (traceable per anggota & per bulan),
2. mencatat transaksi simpanan (pokok, wajib, sukarela) sebagai jejak audit,
3. mengatur nominal simpanan pokok/wajib, tanggal jatuh tempo, dan nominal per periode,
4. mengubah peran anggota (Anggota ↔ Pengurus) lewat aksi cepat yang memakai endpoint jabatan yang sudah ada.

Cakupan sesuai kesepakatan: **frontend (mock) + kontrak API usulan**. Tidak ada implementasi Go/DB pada fase ini, tetapi kontrak dan skema data ditulis agar backend bisa menyusul tanpa mengubah UI.

## 2. Temuan Kode (baseline)

| Area | Kondisi sekarang |
|---|---|
| Dashboard anggota | `/dashboard/anggota/tagihan-simpanan` → `TagihanSimpananView`. Tab Tagihan + Simpanan Sukarela. **Data statis** dari `lib/tagihan-simpanan.ts` (`DUMMY_DAFTAR_TAGIHAN`, `DUMMY_SIMPANAN_SUKARELA`). |
| Dashboard pengurus | Shell `PengurusShell`, nav `_config/nav.ts`: Ringkasan, Verifikasi Pendaftaran, Buku Anggota, Laporan (Soon). **Belum ada menu simpanan.** |
| API pengurus | `docs/api/05-pengurus-endpoints.md` #1–#16 (pengurus, pendaftaran, anggota, jenis anggota, unit kerja, jabatan). **Tidak ada endpoint simpanan.** |
| Database | Data dictionary 18 tabel (KOPERASI … AUDIT_LOG). **Tidak ada tabel simpanan/tagihan/transaksi simpanan.** |
| Mock | `mock/mock-api.mjs` di `http://localhost:8787` (`.env.local`), state in-memory untuk pengurus, pendaftaran, anggota, jabatan, opsi dropdown. |
| Peran (role) | Tidak ada kolom `role`. `lib/roles.ts` menurunkan peran dari jabatan aktif: Anggota selalu, Pengurus bila ada jabatan aktif non-pengawas, Pengawas bila hanya jabatan pengawas. |
| Ubah jabatan | Sudah ada di `pengurus/anggota/[id]` (`SeksiJabatan`): POST #15 tambah jabatan, PATCH #16 ubah/akhiri. **Belum ada aksi berlabel "ubah role" dan belum ada di daftar anggota.** |

**Konsekuensi:** fitur simpanan harus dibangun di atas kontrak baru + mock server yang meniru kontrak tersebut, bukan menambah ke API yang ada.

## 3. Keputusan yang Disepakati

| # | Keputusan |
|---|---|
| D1 | Cakupan = frontend + mock + **kontrak API usulan** (tanpa backend). |
| D2 | Ubah role = **aksi cepat di Buku Anggota** yang memakai endpoint jabatan #15/#16. |
| D3 | Alokasi pembayaran = **pilih bulan manual** dengan UX "hold & drag" (tidak kaku). |
| D4 | Prepayment dibatasi **maksimal 12 periode ke depan** dari bulan berjalan (`bulan berjalan + 11`, bulan berjalan ikut dihitung). |
| D5 | Simpanan pokok **harus lunas sekali bayar** (tidak ada status sebagian). |
| D6 | Tagihan wajib dibuat **otomatis per bulan**; tunggakan akumulatif (Sep + Okt + Nov = 3 tagihan). Pengurus dapat **mengubah nominal tagihan per bulan** dengan cakupan **satu nominal untuk semua anggota koperasi pada periode itu** (lihat Q1). |

## 4. Asumsi (perlu dikonfirmasi saat implementasi)

1. Anggota baru langsung ditagih penuh pada bulan `tanggal_masuk` (tanpa prorata).
2. Tanggal jatuh tempo default **tanggal 10**, dapat diubah 1–28, berlaku untuk periode berikutnya.
3. Konfigurasi simpanan selalu ada per koperasi dengan nilai awal **nominal_pokok = 0** dan **nominal_wajib = 0** (bukan `404`). Angka 0 berarti **pengurus belum mengubah apa pun**: tidak ada tagihan dibuat dan tidak ada penagihan.
4. Nominal bersifat **effective-dated**: setiap perubahan menyimpan `berlaku_mulai` + baris riwayat. Nominal untuk periode P = baris riwayat terakhir dengan `berlaku_mulai <= P`. Nominal itu berlaku untuk semua periode sejak `berlaku_mulai` sampai diubah lagi.
5. Perubahan nominal **tidak mengubah** tagihan yang sudah lunas maupun transaksi yang sudah tercatat; hanya tagihan belum lunas pada periode terdampak yang dihitung ulang (lihat Q3).
6. Simpanan sukarela: pengurus mencatat **setoran** saja. **Penarikan ditunda (Q4)** karena aturannya belum jelas; saldo hanya bertambah dan tidak ada tagihan.
7. Anggota berstatus selain `Aktif` tidak dibuatkan tagihan baru; tunggakan lama tetap tampil.
8. Satu koperasi aktif per sesi (`session.koperasiAktif.id_koperasi`).
9. Metode bayar: `Tunai`, `Transfer` (mudah ditambah).
10. Batas prepayment = `bulan berjalan + 11` (**12 periode termasuk bulan berjalan**), dihitung dari bulan berjalan, bukan dari bulan terakhir yang dibayar.
11. Semua nominal adalah **integer rupiah** (tanpa desimal, tanpa float).
12. Zona waktu acuan `Asia/Jakarta`; bulan disimpan sebagai string `YYYY-MM`.

## 4b. Open Questions (dijawab sebelum Fase 3)

| # | Pertanyaan | Keputusan | Dampak |
|---|---|---|---|
| Q1 | Cakupan override nominal per periode: satu nominal untuk semua anggota pada periode itu, per anggota, atau keduanya? | **Dijawab: (a)** satu nominal untuk **semua anggota koperasi** pada periode itu. Tidak ada override per anggota. | Kontrak S4 final (tanpa `id_anggota`), tabel `NOMINAL_SIMPANAN_PERIODE` ber-`UNIQUE(id_koperasi, periode)`, UI T17 memakai satu input nominal per periode. T17 tidak lagi diblokir. |
| Q2 | Saat nominal **pertama kali** diisi (dari 0), sampai kapan tagihan dibuat surut? | **Dijawab: (a)** mengikuti `berlaku_mulai`. Form default bulan berjalan; pengurus boleh memilih bulan lampau untuk menagih tunggakan. | Rentang generator tagihan (T3) dan default form konfigurasi (T16). |
| Q3 | Bila nominal diubah, apakah tagihan periode terdampak yang sudah dibuat dihitung ulang? | **Direvisi:** seluruh tagihan dihitung ulang, termasuk yang sebelumnya lunas; `terbayar` tetap dan `sisa = nominal efektif baru - terbayar`. Simpan ditolak bila nominal efektif baru < `terbayar`. | Perilaku S2/S4/S13 dan kode error `NOMINAL_DI_BAWAH_TERBAYAR`. |
| Q4 | Aturan **penarikan** simpanan sukarela: siapa yang berwenang menyetujui, batas penarikan, bukti/berita acara, dan dampaknya ke simpanan lain? | **Ditunda — di luar lingkup.** Fitur penarikan dilepas dari plan, kontrak, mock, dan UI sampai aturannya jelas. | T14 hanya setoran. S9 tanpa `arah`, S8 tanpa `total_penarikan`, S10 tanpa filter `arah`, `SALDO_TIDAK_CUKUP` tidak dipakai, kolom `arah` tidak ada di skema usulan. Dasbor anggota (T20) mengikuti keputusan ini. |

**Catatan:**
- Batas bawah validasi `nominal >= terbayar` dipakai di S2, S4, dan S13 karena mencegah data `terbayar > nominal`.
- Q1 sudah dijawab: S4 final dan T17 tidak lagi diblokir. S1–S3 serta S5–S13 tidak pernah bergantung pada Q1.
- Isolasi tenant: setiap operasi simpanan hanya menyentuh baris dengan `id_koperasi` pada path; override periode yang sama di koperasi lain tidak terpengaruh.
- Q4 (penarikan sukarela) adalah satu-satunya open question yang masih terbuka; sifatnya **mengurangi** lingkup, jadi tidak memblokir task mana pun.

## 5. Arsitektur & Keputusan Teknis

- **Sub-route, bukan tab tunggal** agar bisa di-deep-link:
  - `/dashboard/pengurus/simpanan` → Tagihan (default)
  - `/dashboard/pengurus/simpanan/transaksi` → Catat Transaksi & riwayat
  - `/dashboard/pengurus/simpanan/pengaturan` → Konfigurasi nominal
  - Tab bar bersama: `_config/simpanan.ts` + `_components/SimpananTabs.tsx`; `PengurusShell` tetap `activeId="simpanan"`.
- **Sumber data**: perluas `mock/mock-api.mjs` (state nyata, bisa diuji lintas reload) dan buat `lib/simpanan.ts` mengikuti pola `lib/anggota.ts` (fetch + normalisasi error, tanpa menyimpan token). Ini membuat UI "API-shaped" sehingga penggantian ke backend asli hanya mengganti base URL.
- **Status tagihan diturunkan**, bukan disimpan: `Lunas` bila `sisa = 0`; `Jatuh Tempo` bila `sisa > 0` dan `hari ini > jatuh_tempo`; `Dibayar Sebagian` bila `0 < terbayar < nominal` dan belum lewat; selain itu `Belum Dibayar`. Backend/mock mengirim hasil turunan ini agar UI tidak menduplikasi logika.
- **Generasi tagihan bersifat lazy + idempoten** di mock (dan disarankan cron di backend): saat daftar tagihan diminta, lengkapi periode yang belum ada dari `max(tanggal_masuk, periode_mulai_konfigurasi)` sampai bulan berjalan. Kunci unik `(id_anggota, jenis_simpanan, periode)`. **Tidak ada tagihan yang dibuat selama nominal simpanan masih 0.**
- **Uang muka/penunggakan** dihitung dari daftar tagihan outstanding, bukan dari "bulan terakhir dibayar" — mendukung kombinasi bayar di belakang + di depan dalam satu transaksi.
- **Aksesibilitas**: month picker harus bisa dioperasikan dengan keyboard (Space toggle, Shift+Arrow rentang) dan tidak mengandalkan drag saja.
- **Tidak ada floating point**: total = penjumlahan integer; format hanya di lapisan tampilan (`formatRupiah` yang sudah ada).

## 6. IA & Detail Layar

### 6.1 Tagihan (`/simpanan`)

- Kartu ringkasan: **Total tunggakan**, **Jumlah anggota menunggak**, **Tagihan jatuh tempo**, **Terbayar bulan ini**.
- Filter: jenis (Wajib/Pokok), periode (`YYYY-MM`), status, pencarian nama/no anggota; pagination 20/halaman.
- Tabel "buku arisan": Nama, No. Anggota, Jenis, Periode, Nominal, Terbayar, Sisa, Jatuh Tempo, Status, Tanggal bayar terakhir, Aksi (`Catat Bayar`).
- Toggle tampilan **Daftar ↔ Matriks Buku Arisan** (baris = anggota, kolom = 12 bulan, sel berwarna status; klik sel → buka form dengan bulan itu terpilih).
- Klik baris → dialog detail: rincian nominal/terbayar/sisa, riwayat pembayaran + alokasi, tautan ke Buku Anggota.
- Sel kosong (belum ada tagihan) dibedakan dari "belum dibayar".
- **Bila konfigurasi nominal masih 0**, halaman menampilkan empty state khusus: "Nominal simpanan belum diatur" + tombol menuju Konfigurasi, bukan tabel kosong tanpa penjelasan.

### 6.2 Catat Transaksi (`/simpanan/transaksi`)

Form dua kolom (mobile: satu kolom):

1. **Anggota** — combobox pencarian (nama/no anggota), menampilkan tunggakan ringkas setelah dipilih.
2. **Jenis simpanan** — Wajib / Pokok / Sukarela.
3. **Wajib** → month picker:
   - chip 12 bulan (default tahun berjalan + tahun depan bila perlu),
   - status per bulan: Lunas (disabled, ✓), Sebagian, Belum, Jatuh tempo, Di luar batas 12 bulan (disabled),
   - interaksi: klik toggle, **klik-tahan lalu geser** untuk memilih rentang, `Shift+klik` rentang, keyboard `Space`/`Shift+Arrow`,
   - tombol pintas `Pilih semua tunggakan`, `Kosongkan`,
   - total berjalan di footer sticky; mode `Sesuaikan nominal` untuk pembayaran sebagian per bulan,
   - bulan sebelum `tanggal_masuk` otomatis disabled.
4. **Pokok** → satu baris tagihan, nominal terkunci = sisa (ditolak bila kurang).
5. **Sukarela** → setoran saja, nominal bebas. Penarikan **ditunda** (Q4): tidak ada input arah dan tidak ada validasi saldo karena saldo hanya bertambah.
6. **Pembayaran**: tanggal bayar (default hari ini), metode, catatan.
7. Ringkasan konfirmasi sebelum simpan: siapa, jenis, bulan terpilih, total, sisa setelah bayar.
8. Setelah sukses: toast berisi nomor referensi + tombol `Lihat bukti` dan `Catat lagi` (form di-reset ke anggota yang sama).

Riwayat transaksi di bawah form: filter jenis/anggota/rentang tanggal; kolom tanggal, anggota, jenis, nominal, metode, dicatat oleh, referensi; klik → detail + alokasi per bulan.

### 6.3 Konfigurasi (`/simpanan/pengaturan`)

- Form: nominal simpanan pokok, nominal simpanan wajib per bulan (mulai dari **Rp0** = belum diatur), tanggal jatuh tempo (1–28), dan `berlaku_mulai`.
- Setiap simpan membuat **baris riwayat baru** (effective-dated). Nominal sebuah periode = baris terakhir dengan `berlaku_mulai ≤ periode`; periode sebelum baris pertama tidak punya tagihan.
- Peringatan dampak sebelum simpan ("berlaku untuk tagihan periode ≥ X; Y tagihan lama tidak berubah; Z tagihan dihitung ulang").
- Tabel riwayat perubahan nominal (berlaku mulai, nominal pokok/wajib, diubah oleh, waktu).
- Tabel override nominal per periode: satu baris = satu periode, nominal berlaku untuk **semua anggota koperasi** pada periode itu (Q1). Tambah/ubah nominal satu periode; guard `nominal >= terbayar` dengan pesan jelas; `0` menghapus override.

### 6.4 Aksi cepat role di Buku Anggota

- Di daftar anggota (`/pengurus/anggota`): menu baris `Jadikan Pengurus` / `Cabut Pengurus`.
- Di detail anggota: tombol yang sama di header seksi Jabatan.
- `Jadikan Pengurus` membuka dialog ringkas: pilih jabatan **non-pengawas** (dari #14), periode mulai/selesai, no SK, tanggal SK → POST #15.
- `Cabut Pengurus` menampilkan daftar jabatan aktif non-pengawas, konfirmasi, lalu PATCH #16 (`status: "Selesai"`, `periode_selesai`) untuk tiap baris; tampilkan ringkasan hasil (berhasil/gagal per jabatan).
- Label menjelaskan konsekuensi: "Peran diturunkan dari jabatan aktif".

## 7. Model Data Frontend (`types/simpanan.ts`)

```ts
export type JenisSimpanan = "Pokok" | "Wajib" | "Sukarela";
export type StatusTagihan = "Belum Dibayar" | "Dibayar Sebagian" | "Jatuh Tempo" | "Lunas";
export type MetodePembayaran = "Tunai" | "Transfer";

export interface TagihanSimpanan {
  id_tagihan: number;
  no_tagihan: string;          // INV/SW/2026/11/KSP-2026-0007
  id_anggota: number;
  no_anggota: string;
  nama: string;
  jenis_simpanan: JenisSimpanan; // Pokok | Wajib
  periode: string;             // "2026-11"; Pokok: "2023-01"
  nominal: number;
  terbayar: number;
  sisa: number;
  jatuh_tempo: string;         // YYYY-MM-DD
  status: StatusTagihan;
  tanggal_bayar_terakhir: string | null;
}

export interface AlokasiPembayaran { id_tagihan: number; periode: string; nominal: number; }

export interface TransaksiSimpanan {
  id_transaksi: number;
  no_referensi: string;
  id_anggota: number;
  no_anggota: string;
  nama: string;
  jenis_simpanan: JenisSimpanan;
  nominal: number;
  tanggal_bayar: string;       // YYYY-MM-DD
  metode: MetodePembayaran;
  dicatat_oleh: string;
  catatan: string | null;
  saldo_sebelum: number | null; // khusus sukarela
  saldo_sesudah: number | null;
  alokasi: AlokasiPembayaran[]; // kosong untuk sukarela
}

export interface RingkasanTagihanPengurus {
  total_tunggakan: number;
  jumlah_anggota_menunggak: number;
  jumlah_tagihan_jatuh_tempo: number;
  total_terbayar_bulan_ini: number;
}

// Tipe final ada di clients/web/types/simpanan.ts. Ringkasnya:

export interface NilaiKonfigurasiSimpanan {
  nominal_pokok: number;       // 0 = belum diatur
  nominal_wajib: number;       // 0 = belum diatur
  jatuh_tempo_hari: number;    // 1–28
}

/** Snapshot aktif (S1/S2). Metadata null hanya bila belum pernah diatur. */
export interface KonfigurasiSimpanan extends NilaiKonfigurasiSimpanan {
  id_koperasi: number;
  berlaku_mulai: string | null;
  diperbarui_oleh: string | null;
  diperbarui_pada: string | null;
}

/** Baris riwayat: metadata selalu terisi, `id_konfigurasi` sebagai identitas. */
export interface RiwayatKonfigurasi extends NilaiKonfigurasiSimpanan {
  id_konfigurasi: number;
  berlaku_mulai: string;
  diperbarui_oleh: string;
  diperbarui_pada: string;
}

export interface KonfigurasiSimpananDetail extends KonfigurasiSimpanan {
  riwayat: RiwayatKonfigurasi[];
}

/**
 * Nominal untuk sebuah periode = baris riwayat terakhir dengan
 * `berlaku_mulai <= periode`. Tidak ada baris yang cocok berarti
 * periode tersebut tidak punya nominal (tidak ada tagihan).
 *
 * Untuk sementara fungsi murni ini ikut di `types/simpanan.ts` (sesuai izin
 * T1–T2). Helper periode lain menyusul di `lib/simpanan.ts` (T4).
 */
export function nominalBerlaku(
  riwayat: readonly RiwayatKonfigurasi[],
  periode: string,
): RiwayatKonfigurasi | null;

export interface DampakKonfigurasi {
  periode_berlaku: string;
  periode_selesai: string | null;
  tagihan_dibuat: number;
  tagihan_dihitung_ulang: number;
  tagihan_tetap: number;
  konflik_terbayar: number;
  anggota_terdampak: number;
  dapat_disimpan: boolean;
}

export interface NominalPeriode {
  periode: string;             // YYYY-MM
  nominal_wajib: number;
  diubah_oleh: string;
  diubah_pada: string;
}

export interface SaldoSukarela {
  id_anggota: number;
  no_anggota: string;
  nama: string;
  saldo: number;          // = total_setoran selama penarikan ditunda (Q4)
  total_setoran: number;
}

/** Respons S8: dipakai panel form transaksi & detail anggota. */
export interface SimpananAnggota {
  anggota: { id_anggota: number; no_anggota: string; nama: string;
             status_keanggotaan: string; tanggal_masuk: string };
  konfigurasi_terisi: boolean;
  total_tunggakan: number;
  tagihan_outstanding: TagihanSimpanan[];
  saldo_sukarela: SaldoSukarela | null;
  riwayat_transaksi: TransaksiSimpanan[];
}

/** Matriks buku arisan: baris anggota × 12 bulan. `null` = belum ada tagihan. */
export interface SelMatriks {
  periode: string;
  id_tagihan: number | null;
  nominal: number | null;
  terbayar: number | null;
  sisa: number | null;
  jatuh_tempo: string | null;
  status: StatusTagihan | null;
}

export interface MatriksTagihan {
  tahun: number;
  jenis_simpanan: "Pokok" | "Wajib";
  kolom: string[];
  baris: Array<{
    id_anggota: number; no_anggota: string; nama: string;
    total_sisa: number; sel: SelMatriks[];
  }>;
}

/** Request mengirim periode; server menyelesaikan/membuat tagihan. */
export interface AlokasiRequest { periode: string; nominal: number; }

export type CatatTransaksiPayload =
  | { id_anggota: number; tanggal_bayar: string; metode: MetodePembayaran;
      catatan?: string | null; jenis_simpanan: "Wajib"; alokasi: AlokasiRequest[] }
  | { id_anggota: number; tanggal_bayar: string; metode: MetodePembayaran;
      catatan?: string | null; jenis_simpanan: "Pokok"; alokasi: [AlokasiRequest] }
  | { id_anggota: number; tanggal_bayar: string; metode: MetodePembayaran;
      catatan?: string | null; jenis_simpanan: "Sukarela"; nominal: number };
```

## 8. Kontrak API Usulan (`docs/api/06-simpanan-endpoints.md`)

Semua endpoint memakai format `{ success, data | error }` yang sudah berlaku. Permission usulan: `simpanan.view`, `simpanan.record`, `simpanan.config`.

| # | Endpoint | Keterangan |
|---|---|---|
| S1 | `GET /koperasi/:idKoperasi/simpanan/konfigurasi` | konfigurasi aktif (default **0** = belum diatur) + `riwayat[]` effective-dated |
| S2 | `PUT /koperasi/:idKoperasi/simpanan/konfigurasi` | ubah konfigurasi + catat riwayat |
| S3 | `GET /koperasi/:idKoperasi/simpanan/nominal-periode?dari=&sampai=` | daftar override nominal per periode |
| S4 | `PUT /koperasi/:idKoperasi/simpanan/nominal-periode/:periode` | set override satu periode untuk **semua anggota koperasi** (Q1); tolak bila `< terbayar` |
| S5 | `GET /koperasi/:idKoperasi/simpanan/tagihan?jenis=&periode=&status=&q=&page=&limit=` | daftar tagihan lintas anggota + `meta` |
| S6 | `GET /koperasi/:idKoperasi/simpanan/tagihan/ringkasan` | kartu ringkasan |
| S7 | `GET /koperasi/:idKoperasi/simpanan/tagihan/matriks?tahun=2026` | baris anggota × 12 bulan |
| S8 | `GET /koperasi/:idKoperasi/anggota/:idAnggota/simpanan` | tagihan outstanding + saldo sukarela + riwayat |
| S9 | `POST /koperasi/:idKoperasi/simpanan/transaksi` | setoran pokok/wajib/sukarela + alokasi; idempotent via `Idempotency-Key` (tanpa `arah`, Q4) |
| S10 | `GET /koperasi/:idKoperasi/simpanan/transaksi?jenis=&id_anggota=&dari=&sampai=&page=&limit=` | riwayat transaksi |
| S11 | `GET /koperasi/:idKoperasi/simpanan/transaksi/:id` | detail + alokasi (bukti) |
| S12 | `POST /koperasi/:idKoperasi/simpanan/tagihan/generate` | opsional; untuk backend tanpa cron |
| S13 | `POST /koperasi/:idKoperasi/simpanan/konfigurasi/pratinjau` | pratinjau dampak perubahan nominal tanpa menulis data |

Catatan kontrak:
- Kontrak lengkap + contoh JSON: `docs/api/06-simpanan-endpoints.md` (sudah ditulis di T1).
- `S5`/`S7`/`S10` wajib mengirim `meta` pagination; `nik` tidak dikirim.
- `S2` menulis ke riwayat dan **meng-upsert** baris dengan `berlaku_mulai` yang sama (`UNIQUE(id_koperasi, berlaku_mulai)`), bukan menduplikasi. Koreksi periode berjalan dimungkinkan tanpa merusak periode lain.
- `nominal = 0` berarti "belum diatur/nonaktif": tidak ada tagihan baru dan **tidak** menghitung ulang tagihan lama menjadi 0.
- Nominal suatu periode dihitung dari `berlaku_mulai` terakhir yang ≤ periode; periode sebelum baris pertama tidak memiliki tagihan.
- Status tagihan diturunkan dengan urutan: `Lunas` → `Jatuh Tempo` → `Dibayar Sebagian` → `Belum Dibayar`. Tagihan sebagian yang sudah lewat jatuh tempo tampil sebagai `Jatuh Tempo`.
- Batas pembayaran di muka: `periode <= bulan berjalan + 11` (12 periode termasuk bulan berjalan). Bulan berjalan `2026-11` → maksimum `2027-10`.
- Error: `ANGGOTA_NOT_FOUND`, `TAGIHAN_NOT_FOUND`, `TRANSAKSI_NOT_FOUND`, `NOMINAL_MISMATCH` (pokok tidak lunas), `MELEBIHI_BATAS_PREPAYMENT`, `ALOKASI_TIDAK_VALID`, `PERIODE_TIDAK_BERLAKU`, `KONFIGURASI_BELUM_DIATUR`, `TAGIHAN_SUDAH_LUNAS`, `NOMINAL_DI_BAWAH_TERBAYAR`, `ANGGOTA_TIDAK_AKTIF`, `FORBIDDEN`. `SALDO_TIDAK_CUKUP` tidak dipakai sampai Q4 dibuka.
- `S9` mewajibkan `Idempotency-Key` (scope `(id_koperasi, key)`, retensi ≥ 30 hari); key sama + body berbeda → `422 IDEMPOTENCY_KEY_REUSED`, in-flight → `409 REQUEST_IN_PROGRESS`, sukses → replay identik + `Idempotent-Replayed: true`.
- `S9` mengembalikan transaksi lengkap + `tagihan_terdampak` + `saldo_sukarela` (untuk refresh lokal).

### Skema tabel usulan (untuk backend nanti)

```
KONFIGURASI_SIMPANAN(id_koperasi PK, nominal_pokok DEFAULT 0, nominal_wajib DEFAULT 0,
    jatuh_tempo_hari, berlaku_mulai, diperbarui_oleh, diperbarui_pada)  -- snapshot aktif
RIWAYAT_KONFIGURASI_SIMPANAN(id_konfigurasi PK, id_koperasi FK, nominal_pokok, nominal_wajib,
    jatuh_tempo_hari, berlaku_mulai, diperbarui_oleh, diperbarui_pada,
    UNIQUE(id_koperasi, berlaku_mulai))    -- satu baris per periode; upsert, bukan duplikat
NOMINAL_SIMPANAN_PERIODE(id_koperasi, periode, nominal_wajib,
    diubah_oleh, diubah_pada, PK(id_koperasi, periode))
TAGIHAN_SIMPANAN(id_tagihan PK, no_tagihan UNIQUE, id_anggota FK,
    jenis_simpanan ENUM('Pokok','Wajib'), periode CHAR(7),
    nominal, terbayar, jatuh_tempo,
    UNIQUE(id_anggota, jenis_simpanan, periode))
TRANSAKSI_SIMPANAN(id_transaksi PK, no_referensi UNIQUE, id_anggota FK,
    jenis_simpanan, nominal, tanggal_bayar,   -- tanpa `arah` sampai Q4 dibuka
    metode, dicatat_oleh FK USER, catatan, saldo_sebelum, saldo_sesudah,
    idempotency_key UNIQUE)
ALOKASI_PEMBAYARAN(id_transaksi FK, id_tagihan FK, nominal,
    PK(id_transaksi, id_tagihan))
IDEMPOTENCY_KEY(id_koperasi FK, kunci VARCHAR(255), request_hash CHAR(64),
    status ENUM('in_progress','selesai','gagal'), http_status, response_body,
    dibuat_pada, kedaluwarsa, UNIQUE(id_koperasi, kunci))   -- retensi >= 30 hari
```

`TAGIHAN_SIMPANAN.terbayar` adalah cache dari `SUM(ALOKASI_PEMBAYARAN)`; harus dijaga dalam satu transaksi DB. `NOMINAL_SIMPANAN_PERIODE` mengikuti Q1: `UNIQUE(id_koperasi, periode)` tanpa `id_anggota` — satu nominal berlaku untuk seluruh anggota koperasi pada periode itu.

## 9. Aturan Bisnis & Edge Case

| Kasus | Aturan |
|---|---|
| Konfigurasi nominal masih 0 | Tidak ada tagihan dibuat/ditagihkan; halaman Tagihan menampilkan empty state + tautan ke Konfigurasi. |
| Periode sebelum baris konfigurasi pertama | Tidak ada nominal yang berlaku → tidak ada tagihan (berbeda dari tagihan Rp0). |
| Anggota baru masuk saat nominal 0 | Tidak ada tagihan sampai nominal diisi; rentang backfill mengikuti Q2. |
| Nominal 0, tab Sukarela | Setoran tetap dapat dicatat karena tidak bergantung pada nominal. |
| Penarikan sukarela | **Di luar lingkup (Q4).** Tidak ada aksi tarik di UI. `arah: "Tarik"` ditolak `400 VALIDATION_ERROR`; `arah: "Setor"` diabaikan. |
| Anggota menunggak Sep, Okt, Nov | Muncul 3 tagihan; `Pilih semua tunggakan` memilih ketiganya. |
| Bayar di muka Des 2026 – Okt 2027 | Diizinkan (≤ 12 bulan ke depan); Nov 2027+ disabled. |
| Bayar sebagian 1 bulan | Mode `Sesuaikan nominal`; sisa dihitung ulang; status `Dibayar Sebagian`. |
| Bayar melebihi total terpilih | Ditolak; pengurus harus menambah bulan atau menurunkan nominal. |
| Simpanan pokok | Nominal terkunci = sisa; tidak boleh sebagian. |
| Nominal periode diubah | Semua tagihan periode itu (seluruh anggota koperasi) dihitung ulang; `terbayar` tetap, dan operasi ditolak bila ada `terbayar > nominal efektif baru`. |
| Nominal diubah setelah pembayaran di muka | Bulan yang sudah lunas tidak berubah; bulan berikutnya memakai nominal baru. |
| Nominal diubah saat tagihan berjalan sudah ada | Tagihan belum lunas dihitung ulang; ditolak bila nominal baru < `terbayar` (Q3). |
| Dua pengurus mengubah konfigurasi bersamaan | Last write wins; riwayat mencatat kedua perubahan; UI revalidate setelah simpan. |
| Nominal diturunkan menjadi 0 | Tagihan lama tetap ada dan tetap bisa dilunasi; tidak ada tagihan baru yang dibuat. |
| Anggota keluar / tidak aktif | Tidak digenerate tagihan baru; tunggakan tetap tampil sampai dilunasi/diabaikan. |
| Anggota baru bulan berjalan | Tagihan mulai bulan `tanggal_masuk` (asumsi penuh). |
| Double submit | Tombol disabled + `Idempotency-Key`; server mengembalikan transaksi yang sama. |
| Cabut pengurus dengan beberapa jabatan | Loop PATCH; bila sebagian gagal, tampilkan daftar yang gagal dan sisanya tetap berstatus aktif. |
| Pengurus mengubah role dirinya sendiri | Diizinkan secara UI, tetapi beri peringatan (dapat kehilangan akses) dan andalkan `403` backend. |

## 10. Task List

> Detail acceptance criteria & verifikasi ada di `tasks/todo.md`.

### Fase 0 — Fondasi (kontrak, tipe, mock, client)

- T1. Tulis kontrak `docs/api/06-simpanan-endpoints.md` (S1–S12 + skema tabel).
- T2. Buat `types/simpanan.ts`.
- T3. Perluas `mock/mock-api.mjs`: state konfigurasi (default **nominal 0**, riwayat effective-dated), tagihan (generator lazy), transaksi, saldo sukarela, alokasi; seed 24 anggota. Sediakan `SKENARIO_SIMPANAN=terisi` untuk mengisi nominal + variasi tunggakan/lunas/di muka khusus pengujian UI.
- T4. Buat `lib/simpanan.ts` (pola `lib/anggota.ts`) + hook `useSimpanan`/`useTagihan`.

**Checkpoint 0:** `curl` mock endpoint mengembalikan data sesuai kontrak; dengan konfigurasi default (0) tidak ada tagihan yang dibuat; `tsc --noEmit` bersih.

### Fase 1 — Tagihan (traceability)

- T5. Nav + sub-route + `SimpananTabs`.
- T6. Kartu ringkasan.
- T7. Tabel tagihan: filter, pencarian, pagination, status badge.
- T8. Dialog detail tagihan + riwayat pembayaran.
- T9. Tampilan matriks "Buku Arisan" (anggota × bulan).

**Checkpoint 1:** pengurus bisa menjawab "siapa yang belum setor bulan X" dalam ≤ 2 klik.

### Fase 2 — Pencatatan transaksi

- T10. Panel form: pemilihan anggota + muat tagihan outstanding.
- T11. `MonthPicker`: state, validasi, batas 12 bulan, disable bulan lunas/sebelum masuk.
- T12. Interaksi hold-drag/shift-klik/keyboard + aksesibilitas.
- T13. Submit + ringkasan konfirmasi + toast + refresh data.
- T14. Mode sukarela: **setoran** saja (+ saldo sesudah). Penarikan ditunda (Q4).
- T15. Riwayat transaksi + detail/bukti.

**Checkpoint 2:** satu transaksi multi-bulan mengubah `terbayar` semua tagihan terkait dan muncul di riwayat.

### Fase 3 — Konfigurasi nominal

- T16. Form konfigurasi + riwayat perubahan; simpan nominal 0 = belum diatur; `berlaku_mulai` menentukan resolusi nominal per periode; backfill & recalc mengikuti Q2/Q3 (pratinjau dampak lewat S13 sebelum simpan).
- T17. Override nominal per periode (satu nominal untuk semua anggota koperasi, Q1) + guard `nominal >= terbayar`.

**Checkpoint 3:** ubah nominal → tagihan periode terkait berubah; periode lama tetap.

### Fase 4 — Aksi cepat role

- T18. Tambah `status_pengurus`/`jabatan_aktif` pada kontrak #9 & mock (atau fetch detail saat aksi).
- T19. Dialog `Jadikan Pengurus` + `Cabut Pengurus` di daftar & detail anggota.

**Checkpoint 4:** anggota yang dijadikan pengurus melihat menu Pengurus setelah login ulang; yang dicabut kehilangan akses.

### Fase 5 — Konsistensi & QA

- T20. Arahkan `TagihanSimpananView` (anggota) ke `lib/simpanan.ts`, fallback ke dummy bila data tidak tersedia. Kartu sukarela di dasbor anggota tidak lagi menampilkan penarikan (Q4) — dummy `total_penarikan` dibuang saat migrasi.
- T21. Empty/loading/error state, responsive, aksesibilitas.
- T22. `pnpm lint`, `npx tsc --noEmit`, `pnpm build` + checklist E2E manual.

**Checkpoint akhir:** build bersih, alur utama lulus checklist, tidak ada regresi di Verifikasi Pendaftaran & Buku Anggota.

## 11. Risiko & Mitigasi

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Backend belum punya tabel simpanan → kontrak berubah | Tinggi | Kontrak ditulis sebagai dokumen + mock server sebagai "executable contract"; UI hanya bergantung pada `lib/simpanan.ts`. |
| Bug uang (pembulatan/float) | Tinggi | Semua nominal integer; total dihitung di satu helper; unit test helper alokasi. |
| Month picker drag tidak akurat di sentuh | Sedang | Pointer Events + fallback klik; keyboard & shift-klik setara; uji di viewport mobile. |
| Logika alokasi tersebar di komponen | Sedang | Satu modul `lib/simpanan/alokasi.ts` (fungsi murni) dengan test. |
| Duplikasi tagihan saat generate | Sedang | Kunci unik `(anggota, jenis, periode)`; generator idempoten. |
| Aksi role memakai beberapa PATCH | Sedang | Ringkasan hasil per jabatan + usulan endpoint bulk di kontrak. |
| Perbedaan data anggota vs pengurus | Sedang | T20 menyatukan sumber data. |
| Default nominal 0 membuat demo terlihat kosong | Rendah | Empty state "nominal belum diatur" + skenario mock `SKENARIO_SIMPANAN=terisi` untuk demo/pengujian. |
| Zona waktu / pergantian bulan | Rendah | Semua periode string `YYYY-MM`; "bulan berjalan" dihitung dari waktu Jakarta. |

## 12. Di Luar Cakupan

- Implementasi Go, migration, dan cron backend.
- Modul pinjaman, laporan keuangan, ekspor PDF/Excel.
- Pembayaran online (payment gateway) — fitur ini pencatatan manual oleh pengurus.
- Perubahan pada modul pendaftaran/verifikasi.
- Notifikasi/WhatsApp tagihan.
- Reverse/void transaksi (dapat menjadi iterasi berikutnya; audit trail tetap tercatat).
