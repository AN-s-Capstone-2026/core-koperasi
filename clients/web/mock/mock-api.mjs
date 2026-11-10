import { createServer } from "node:http";
import { createHash } from "node:crypto";

const PORT = Number(process.env.PORT) || 8787;
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, Idempotency-Key",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, OPTIONS",
  "Access-Control-Expose-Headers": "Idempotency-Key, Idempotent-Replayed",
};
const json = (res, body, code = 200) => {
  res.writeHead(code, { ...CORS, "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
};

/* ============================================================
 * Helper umum
 * ============================================================ */

/** Error standar sesuai docs/api/05-pengurus-endpoints.md. */
const gagal = (res, code, message, http = 400, details) =>
  json(
    res,
    {
      success: false,
      error: { code, message, ...(details === undefined ? {} : { details }) },
    },
    http,
  );

/** Seperti `json`, tetapi bisa menambah header (dipakai untuk replay idempotent). */
const jsonHeader = (res, body, code = 200, header = {}) => {
  res.writeHead(code, { ...CORS, "Content-Type": "application/json", ...header });
  res.end(JSON.stringify(body));
};

const pad = (nilai, panjang) => String(nilai).padStart(panjang, "0");

/** "3201010101010007" → "3201**********07" (masking sesuai data dictionary). */
const maskNik = (nik) =>
  typeof nik === "string" && nik.length > 6
    ? `${nik.slice(0, 4)}${"*".repeat(nik.length - 6)}${nik.slice(-2)}`
    : nik;

/** "+6281234567890" → "+62812****7890". */
const maskTelepon = (nomor) =>
  typeof nomor === "string" && nomor.length > 8
    ? `${nomor.slice(0, 6)}${"*".repeat(4)}${nomor.slice(-4)}`
    : nomor;

const namaLengkap = (individu) =>
  [individu.nama_depan, individu.nama_belakang]
    .filter((bagian) => Boolean(bagian && String(bagian).trim()))
    .join(" ");

/* ============================================================
 * Data statis (opsi dropdown)
 * ============================================================ */

const JENIS_ANGGOTA = [
  { id_jenis_anggota: 1, nama_jenis: "Anggota Penuh" },
  { id_jenis_anggota: 2, nama_jenis: "Anggota Biasa" },
  { id_jenis_anggota: 3, nama_jenis: "Calon Anggota" },
];

const UNIT_KERJA = [
  { id_unit_kerja: 3, nama_unit: "Unit Simpan Pinjam" },
  { id_unit_kerja: 4, nama_unit: "Unit Toko" },
  { id_unit_kerja: 5, nama_unit: "Unit Jasa" },
];

const JABATAN = [
  { id_jabatan: 1, nama_jabatan: "Ketua", tingkat: 1 },
  { id_jabatan: 2, nama_jabatan: "Sekretaris", tingkat: 2 },
  { id_jabatan: 3, nama_jabatan: "Bendahara", tingkat: 2 },
];

const STATUS_ANGGOTA = ["Aktif", "Tidak Aktif", "Calon", "Keluar"];
const STATUS_JABATAN = ["Aktif", "Selesai", "Dibatalkan"];
const STATUS_PENDAFTARAN_AKHIR = ["Disetujui", "Ditolak"];

/**
 * Peran anggota — kolom tersendiri, terpisah dari jabatan (docs/api/05 §D).
 *
 * Satu anggota maksimal memegang satu peran. `Pengurus` dipakai untuk badge
 * daftar anggota; `Pengawas`/`Pengelola` tidak pernah dianggap pengurus.
 */
const PERAN = [
  { id_peran: 1, nama_peran: "Pengurus", urutan: 1 },
  { id_peran: 2, nama_peran: "Pengawas", urutan: 2 },
  { id_peran: 3, nama_peran: "Pengelola", urutan: 3 },
];

const namaPeran = (id) =>
  PERAN.find((p) => p.id_peran === Number(id))?.nama_peran ?? null;

/* ============================================================
 * State
 * ============================================================ */

const state = {
  pengurus: [
    { id_koperasi: 3, id_jabatan: 1, jabatan: "Ketua",
      periode_mulai: "2026-01-15", periode_selesai: null, status: "Aktif",
      koperasi: { nama_koperasi: "Koperasi Sejahtera" } },
    { id_koperasi: 4, id_jabatan: 2, jabatan: "Sekretaris",
      periode_mulai: "2025-02-01", periode_selesai: "2026-02-01", status: "Selesai",
      koperasi: { nama_koperasi: "Koperasi Makmur" } },
  ],

  /**
   * Formulir pendaftaran.
   *
   * Nilai identitas dikirim **tanpa masking** karena halaman verifikasi
   * pengurus menampilkan data apa adanya (lihat docs/api/05 §B).
   * Satu sumber kebenaran: endpoint list dan detail membaca array yang sama,
   * supaya perubahan status langsung terlihat di kedua halaman.
   */
  pendaftaran: [
    { id_pendaftaran: 41, nama_pendaftar: "Siti Aminah", email: "siti@example.com",
      nik: "3201012345670012", no_telepon: "+6281234567890",
      tempat_lahir: "Bandung", tanggal_lahir: "1994-06-12",
      jenis_kelamin: "P", alamat: "Jl. Dago Atas No. 12, RT 003/RW 007, Dago, Coblong, Bandung",
      tanggal_ajuan: "2026-10-17T09:12:00Z", status: "Ditinjau",
      catatan: null, tanggal_verifikasi: null,
      berkas: [{ id_berkas: 88, id_syarat: 12, nama_syarat: "Kartu Tanda Penduduk",
        nama_file: "ktp.pdf", ukuran: 812345, mime: "application/pdf" }] },
    { id_pendaftaran: 42, nama_pendaftar: "Agus Salim", email: null,
      nik: "3201100000000008", no_telepon: "+6281230001096",
      tempat_lahir: "Garut", tanggal_lahir: "1971-02-02",
      jenis_kelamin: "L", alamat: "Jl. Cikutra No. 1, RT 002/002, Cikutra, Cibeunying Kidul, Kab. Bandung",
      tanggal_ajuan: "2026-10-16T14:05:00Z", status: "Disetujui",
      catatan: null, tanggal_verifikasi: "2026-10-16T15:00:00Z",
      berkas: [{ id_berkas: 89, id_syarat: 12, nama_syarat: "Kartu Tanda Penduduk",
        nama_file: "ktp-agus.pdf", ukuran: 640512, mime: "application/pdf" }] },
    { id_pendaftaran: 43, nama_pendaftar: "Rina Wulandari", email: "rina@example.com",
      nik: "3201012345670056", no_telepon: "+6281876543210",
      tempat_lahir: "Sumedang", tanggal_lahir: "1997-11-03",
      jenis_kelamin: "P", alamat: "Jl. Sukajadi No. 45, RT 005/RW 002, Sukajadi, Sukajadi, Bandung",
      tanggal_ajuan: "2026-10-15T08:30:00Z", status: "Ditolak",
      catatan: "NIK pada dokumen tidak terbaca jelas. Mohon ajukan ulang dengan foto yang lebih terang.",
      tanggal_verifikasi: "2026-10-15T10:12:00Z", berkas: [] },
  ],

  jenisAnggota: JENIS_ANGGOTA,
  unitKerja: UNIT_KERJA,
  jabatan: JABATAN,

  /** Buku anggota; nilai NIK/telepon disimpan mentah lalu dimasking saat dikirim. */
  anggota: [],
};

/**
 * Skenario peran untuk menguji Switch Role. Jalankan dengan, mis.:
 *   $env:SKENARIO="anggota"; node mock/mock-api.mjs
 * - pengurus (default): Ketua aktif  -> Anggota + Pengurus (switcher tampil)
 * - anggota           : tanpa jabatan -> satu peran (switcher tersembunyi)
 * - pengawas          : Ketua Pengawas -> Anggota + Pengawas ("Segera")
 * - konflik           : pengurus + pengawas sekaligus -> Pengawas disembunyikan
 */
const SKENARIO = process.env.SKENARIO || "pengurus";
const jabatanPengawas = (id, nama) => ({
  id_koperasi: 3, id_jabatan: id, jabatan: nama,
  periode_mulai: "2026-01-15", periode_selesai: null, status: "Aktif",
  koperasi: { nama_koperasi: "Koperasi Sejahtera" },
});
const dataPengurus = () => {
  if (SKENARIO === "anggota") return [];
  if (SKENARIO === "pengawas") return [jabatanPengawas(4, "Ketua Pengawas")];
  if (SKENARIO === "konflik")
    return [...state.pengurus, jabatanPengawas(5, "Anggota Pengawas")];
  return state.pengurus;
};

/** Cari satu formulir berdasarkan id (path param selalu string). */
/* ============================================================
 * Pembuatan data anggota contoh (27 baris → pagination teruji)
 * ============================================================ */

const NAMA_CONTOH = [
  "Agus Salim", "Dewi Lestari", "Rudi Hartono", "Nur Aisyah", "Bambang Wijaya",
  "Sri Wahyuni", "Joko Susilo", "Rina Wulandari", "Hendra Gunawan", "Maya Sari",
  "Fajar Nugroho", "Indah Permata", "Yusuf Hidayat", "Lestari Ningsih",
  "Ahmad Fauzi", "Kartika Sari", "Dedi Kurniawan", "Wulan Sari", "Rizki Ramadhan",
  "Anisa Putri", "Bayu Setiawan", "Fitri Handayani", "Galih Pratama", "Hana Safitri",
  "Irfan Maulana", "Julia Rahmawati",
];

/** Anggota contoh deterministik agar hasil pencarian/filter stabil. */
function buatAnggota(id, nama, urutan) {
  const bagian = nama.trim().split(/\s+/);
  const depan = bagian.shift() ?? nama;
  const belakang = bagian.length > 0 ? bagian.join(" ") : null;

  const status =
    urutan % 9 === 0
      ? "Keluar"
      : urutan % 5 === 0
        ? "Tidak Aktif"
        : urutan % 11 === 0
          ? "Calon"
          : "Aktif";

  const masuk = `2025-${pad((urutan % 12) + 1, 2)}-${pad((urutan % 27) + 1, 2)}`;
  const keluar = status === "Keluar" ? `2026-${pad((urutan % 9) + 1, 2)}-15` : null;

  return {
    id_anggota: id,
    id_koperasi: 3,
    id_individu: 20 + id,
    no_anggota: `KSP-2026-${pad(id, 4)}`,
    tanggal_masuk: masuk,
    tanggal_keluar: keluar,
    status_keanggotaan: status,
    id_jenis_anggota: (urutan % 2) + 1,
    // Sebagian anggota tanpa unit kerja untuk menguji nilai null.
    id_unit_kerja: urutan % 4 === 0 ? null : UNIT_KERJA[urutan % UNIT_KERJA.length].id_unit_kerja,
    dapat_mengubah: urutan !== 26,
    individu: {
      nama_depan: depan,
      nama_belakang: belakang,
      nik: `3201${pad(100000000000 + id, 12)}`,
      tempat_lahir: ["Bandung", "Garut", "Sumedang", "Cimahi"][urutan % 4],
      tanggal_lahir: `19${pad(70 + (urutan % 25), 2)}-${pad((urutan % 12) + 1, 2)}-${pad((urutan % 27) + 1, 2)}`,
      jenis_kelamin: urutan % 2 === 0 ? "P" : "L",
      status_hidup: urutan === 17 ? "Meninggal" : "Hidup",
      kota: ["Kota Bandung", "Kab. Bandung", "Kab. Garut"][urutan % 3],
      kecamatan: ["Coblong", "Cibeunying Kidul", "Sukajadi"][urutan % 3],
      desa: ["Dago", "Cikutra", "Sukajadi"][urutan % 3],
      rt_rw: `${pad((urutan % 8) + 1, 3)}/${pad((urutan % 5) + 1, 3)}`,
      no_telepon: [`+62812${pad(30000000 + id * 137, 8)}`],
    },
    // Sebagian anggota punya jabatan agar tabel dan dialog ubah teruji.
    jabatan:
      urutan % 4 === 0
        ? [{
            id_jabatan: JABATAN[urutan % JABATAN.length].id_jabatan,
            nama_jabatan: JABATAN[urutan % JABATAN.length].nama_jabatan,
            periode_mulai: masuk,
            periode_selesai: urutan % 8 === 0 ? `${masuk.slice(0, 4)}-12-31` : null,
            no_sk: `${pad(urutan, 2)}/SK/KSP/2025`,
            tanggal_sk: masuk,
            status: urutan % 8 === 0 ? "Selesai" : "Aktif",
          }]
        : [],
    // Sebagian anggota punya berkas untuk menguji pratinjau.
    berkas:
      urutan % 3 === 0
        ? [{
            id_berkas: 100 + id,
            nama_syarat: "Kartu Tanda Penduduk",
            nama_file: `ktp-${id}.pdf`,
            ukuran: 400000 + id * 1000,
            mime: "application/pdf",
          }]
        : [],
  };
}

state.anggota = [
  {
    id_anggota: 7,
    id_koperasi: 3,
    id_individu: 22,
    no_anggota: "KSP-2026-0007",
    tanggal_masuk: "2026-03-01",
    tanggal_keluar: null,
    status_keanggotaan: "Aktif",
    id_jenis_anggota: 1,
    id_unit_kerja: 3,
    dapat_mengubah: true,
    individu: {
      nama_depan: "Siti",
      nama_belakang: "Aminah",
      nik: "3201010101010007",
      tempat_lahir: "Bandung",
      tanggal_lahir: "1994-06-12",
      jenis_kelamin: "P",
      status_hidup: "Hidup",
      kota: "Kota Bandung",
      kecamatan: "Coblong",
      desa: "Dago",
      rt_rw: "003/007",
      no_telepon: ["+6281234561234"],
    },
    jabatan: [{
      id_jabatan: 2,
      nama_jabatan: "Sekretaris",
      periode_mulai: "2026-04-01",
      periode_selesai: null,
      no_sk: "12/SK/KSP/2026",
      tanggal_sk: "2026-03-28",
      status: "Aktif",
    }],
    berkas: [{
      id_berkas: 88,
      nama_syarat: "Kartu Tanda Penduduk",
      nama_file: "ktp.pdf",
      ukuran: 812345,
      mime: "application/pdf",
    }],
  },
  ...NAMA_CONTOH.map((nama, indeks) =>
    buatAnggota(8 + indeks, nama, indeks + 1),
  ),
];

/**
 * Peran contoh per anggota (docs/api/05 §D).
 *
 * Peran adalah kolom tersendiri pada keanggotaan, bukan turunan jabatan.
 * - Anggota 7 memegang `Pengurus` (punya jabatan Sekretaris).
 * - Anggota 21 memegang `Pengawas` — badge "Pengurus" tidak boleh muncul.
 * - Sebagian anggota tanpa peran, agar dropdown "Tanpa Peran" teruji.
 */
const peranAwal = new Map([
  [7, { id_peran: 1, periode_mulai: "2026-04-01",
    no_sk: "12/SK/KSP/2026", tanggal_sk: "2026-03-28" }],
  [21, { id_peran: 2, periode_mulai: "2026-01-15",
    no_sk: "01/SK/PENGAWAS/2026", tanggal_sk: "2026-01-10" }],
  [9, { id_peran: 1, periode_mulai: "2026-02-01",
    no_sk: "03/SK/KSP/2026", tanggal_sk: "2026-01-28" }],
  [12, { id_peran: 3, periode_mulai: "2026-05-01",
    no_sk: "20/SK/KSP/2026", tanggal_sk: "2026-04-25" }],
]);

for (const a of state.anggota) {
  const awal = peranAwal.get(a.id_anggota);
  a.riwayat_peran = awal
    ? [{ ...awal, periode_selesai: null, status: "Aktif" }]
    : [];
}

/** Peran yang sedang aktif (`periode_selesai === null`), atau `null`. */
const peranAktif = (a) =>
  (a.riwayat_peran ?? []).find((p) => p.periode_selesai === null) ?? null;

/** Bentuk `peran` untuk respons: tambah nama_peran, buang id_peran internal. */
const proyeksiPeran = (peran) =>
  peran
    ? {
        id_peran: peran.id_peran,
        nama_peran: namaPeran(peran.id_peran),
        periode_mulai: peran.periode_mulai,
        periode_selesai: peran.periode_selesai,
        status: peran.status,
        no_sk: peran.no_sk ?? null,
        tanggal_sk: peran.tanggal_sk ?? null,
      }
    : null;

/* ============================================================
 * Arsip formulir pendaftaran untuk anggota contoh
 *
 * Detail anggota (`GET /koperasi/:id/anggota/:idAnggota`) hanya mengirim NIK
 * dan No. Telepon dalam bentuk **ter-masking**. Satu-satunya sumber identitas
 * mentah pada kontrak adalah detail verifikasi pendaftaran
 * (`docs/api/05-pengurus-endpoints.md` §B butir 5), sehingga tombol
 * "Lihat NIK & No. Telepon" di halaman detail anggota mencari formulir asal
 * anggota tersebut (cocokkan nama + pola NIK/telepon).
 *
 * Supaya data contoh konsisten, setiap anggota yang belum punya formulir
 * berstatus `Disetujui` diberi satu formulir arsip dengan identitas mentah
 * yang sama persis. Ini murni penambahan **data** pada state: tidak ada
 * endpoint, bentuk respons, maupun aturan validasi yang diubah.
 * ============================================================ */

const nikPendaftaranDisetujui = new Set(
  state.pendaftaran
    .filter((d) => d.status === "Disetujui")
    .map((d) => d.nik),
);

let idArsipPendaftaran = 100;

for (const a of state.anggota) {
  if (nikPendaftaranDisetujui.has(a.individu.nik)) continue;

  idArsipPendaftaran += 1;
  while (
    state.pendaftaran.some((d) => d.id_pendaftaran === idArsipPendaftaran)
  ) {
    idArsipPendaftaran += 1;
  }

  state.pendaftaran.push({
    id_pendaftaran: idArsipPendaftaran,
    nama_pendaftar: namaLengkap(a.individu),
    email: null,
    nik: a.individu.nik,
    no_telepon: a.individu.no_telepon[0] ?? null,
    tempat_lahir: a.individu.tempat_lahir,
    tanggal_lahir: a.individu.tanggal_lahir,
    jenis_kelamin: a.individu.jenis_kelamin,
    alamat: `Jl. ${a.individu.desa} No. 1, RT ${a.individu.rt_rw}, ${a.individu.desa}, ${a.individu.kecamatan}, ${a.individu.kota}`,
    tanggal_ajuan: `${a.tanggal_masuk}T08:00:00Z`,
    status: "Disetujui",
    catatan: null,
    tanggal_verifikasi: `${a.tanggal_masuk}T09:00:00Z`,
    berkas: [],
  });

  nikPendaftaranDisetujui.add(a.individu.nik);
}

/* ============================================================
 * Proyeksi respons
 * ============================================================ */

const namaJenis = (id) =>
  JENIS_ANGGOTA.find((j) => j.id_jenis_anggota === id)?.nama_jenis ?? "—";

const namaUnit = (id) =>
  id === null
    ? null
    : (UNIT_KERJA.find((u) => u.id_unit_kerja === id)?.nama_unit ?? null);

/** Baris tabel anggota; NIK dikirim ter-masking, telepon tidak ikut. */
const ringkasAnggota = (a) => {

  return {
    id_anggota: a.id_anggota,
    no_anggota: a.no_anggota,
    nama: namaLengkap(a.individu),
    nik: maskNik(a.individu.nik),
    nama_jenis: namaJenis(a.id_jenis_anggota),
    nama_unit: namaUnit(a.id_unit_kerja),
    status_keanggotaan: a.status_keanggotaan,
    tanggal_masuk: a.tanggal_masuk,
    status_pengurus: peranAktif(a)?.id_peran === 1,
    jabatan_aktif: (a.jabatan ?? [])
      .filter((j) => j.status === "Aktif" && j.periode_selesai === null)
      .map((j) => ({
        id_jabatan: j.id_jabatan,
        nama_jabatan: j.nama_jabatan,
      })),
  };
};

/** Detail anggota sesuai docs/api/05 §C #10. */
const detailAnggota = (a) => ({
  id_anggota: a.id_anggota,
  id_individu: a.id_individu,
  no_anggota: a.no_anggota,
  tanggal_masuk: a.tanggal_masuk,
  tanggal_keluar: a.tanggal_keluar,
  status_keanggotaan: a.status_keanggotaan,
  id_jenis_anggota: a.id_jenis_anggota,
  nama_jenis: namaJenis(a.id_jenis_anggota),
  id_unit_kerja: a.id_unit_kerja,
  nama_unit: namaUnit(a.id_unit_kerja),
  dapat_mengubah: a.dapat_mengubah !== false,
  individu: {
    ...a.individu,
    nik: maskNik(a.individu.nik),
    no_telepon: a.individu.no_telepon.map(maskTelepon),
  },
  jabatan: a.jabatan,
  berkas: a.berkas,
  peran: proyeksiPeran(peranAktif(a)),
});

/** Formulir pada endpoint list hanya mengirim field ringkas. */
const ringkasPendaftaran = (d) => ({
  id_pendaftaran: d.id_pendaftaran,
  nama_pendaftar: d.nama_pendaftar,
  email: d.email,
  tanggal_ajuan: d.tanggal_ajuan,
  status: d.status,
});

const cariPendaftaran = (id) =>
  state.pendaftaran.find((d) => d.id_pendaftaran === Number(id));

const cariAnggota = (id) =>
  state.anggota.find((a) => a.id_anggota === Number(id));

const idAnggotaBerikut = () =>
  state.anggota.reduce((maks, a) => Math.max(maks, a.id_anggota), 0) + 1;

/**
 * Setujui pendaftaran → buat baris ANGGOTA baru agar alur verifikasi dan buku
 * anggota bisa dievaluasi tanpa restart server.
 */
function buatAnggotaDariPendaftaran(pendaftaran, idKoperasi = 3) {
  const id = idAnggotaBerikut();
  const bagian = pendaftaran.nama_pendaftar.trim().split(/\s+/);
  const depan = bagian.shift() ?? pendaftaran.nama_pendaftar;
  const belakang = bagian.length > 0 ? bagian.join(" ") : null;

  state.anggota.push({
    id_anggota: id,
    id_koperasi: idKoperasi,
    id_individu: 1000 + id,
    no_anggota: `KSP-2026-${pad(id, 4)}`,
    tanggal_masuk: new Date().toISOString().slice(0, 10),
    tanggal_keluar: null,
    status_keanggotaan: "Aktif",
    id_jenis_anggota: 1,
    id_unit_kerja: 3,
    dapat_mengubah: true,
    individu: {
      nama_depan: depan,
      nama_belakang: belakang,
      nik: pendaftaran.nik ?? "0000000000000000",
      tempat_lahir: pendaftaran.tempat_lahir ?? "—",
      tanggal_lahir: pendaftaran.tanggal_lahir ?? "1990-01-01",
      jenis_kelamin: pendaftaran.jenis_kelamin ?? "L",
      status_hidup: "Hidup",
      kota: "—",
      kecamatan: "—",
      desa: "—",
      rt_rw: "—",
      no_telepon: pendaftaran.no_telepon ? [pendaftaran.no_telepon] : [],
    },
    jabatan: [],
    berkas: pendaftaran.berkas.map((b) => ({
      id_berkas: b.id_berkas,
      nama_syarat: b.nama_syarat,
      nama_file: b.nama_file,
      ukuran: b.ukuran,
      mime: b.mime,
    })),
  });
}

/* ============================================================
 * Simpanan & tagihan — docs/api/06-simpanan-endpoints.md
 *
 * Semua state dipisah per `id_koperasi`. Pengurus koperasi lain tidak
 * melihat maupun mengubah nominal, tagihan, dan transaksi koperasi ini.
 * ============================================================ */

const METODE_PEMBAYARAN = ["Tunai", "Transfer"];
const JENIS_TAGIHAN = ["Pokok", "Wajib"];
const STATUS_TAGIHAN = ["Belum Dibayar", "Dibayar Sebagian", "Jatuh Tempo", "Lunas"];
const KODE_JENIS = { Pokok: "SP", Wajib: "SW", Sukarela: "SK" };
const POLA_PERIODE = /^\d{4}-(0[1-9]|1[0-2])$/;

const stateSimpanan = (state.simpanan = {
  /** id_koperasi -> array riwayat (sumber kebenaran nominal). */
  konfigurasi: new Map(),
  /** id_koperasi -> Map(periode -> baris override nominal wajib). */
  override: new Map(),
  tagihan: [],
  transaksi: [],
  /** `${id_koperasi}:${Idempotency-Key}` -> catatan klaim. */
  idempotensi: new Map(),
  seq: { konfigurasi: 0, tagihan: 0, transaksi: 0 },
});

const dua = (nilai) => pad(nilai, 2);

/** Tanggal hari ini menurut Asia/Jakarta (bukan zona waktu server). */
function tanggalJakarta() {
  try {
    const bagian = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const ambil = (tipe) => bagian.find((b) => b.type === tipe)?.value;
    const tahun = ambil("year");
    const bulan = ambil("month");
    const hari = ambil("day");
    if (tahun && bulan && hari) return `${tahun}-${bulan}-${hari}`;
  } catch {
    // Intl tanpa data zona waktu: pakai UTC sebagai fallback.
  }
  return new Date().toISOString().slice(0, 10);
}

const bulanBerjalan = () => tanggalJakarta().slice(0, 7);
const bulanDariTanggal = (tanggal) => String(tanggal ?? "").slice(0, 7);
const periodeValid = (periode) => POLA_PERIODE.test(String(periode ?? ""));

function tambahBulan(periode, jumlah) {
  const [tahun, bulan] = String(periode).split("-").map(Number);
  const indeks = tahun * 12 + (bulan - 1) + jumlah;
  return `${Math.floor(indeks / 12)}-${dua((indeks % 12) + 1)}`;
}

/** Periode terakhir yang boleh dibayar: 12 periode termasuk bulan berjalan. */
const periodeMaksPrepayment = () => tambahBulan(bulanBerjalan(), 11);

const anggotaKoperasi = (idKoperasi) =>
  state.anggota.filter((a) => (a.id_koperasi ?? 3) === idKoperasi);

/* ---------------- Konfigurasi nominal ---------------- */

function riwayatMentah(idKoperasi) {
  if (!stateSimpanan.konfigurasi.has(idKoperasi)) {
    stateSimpanan.konfigurasi.set(idKoperasi, []);
  }
  return stateSimpanan.konfigurasi.get(idKoperasi);
}

const riwayatKonfigurasi = (idKoperasi) =>
  riwayatMentah(idKoperasi)
    .slice()
    .sort((a, b) => a.berlaku_mulai.localeCompare(b.berlaku_mulai));

function petaOverride(idKoperasi) {
  if (!stateSimpanan.override.has(idKoperasi)) {
    stateSimpanan.override.set(idKoperasi, new Map());
  }
  return stateSimpanan.override.get(idKoperasi);
}

function snapshotKonfigurasi(idKoperasi) {
  const riwayat = riwayatKonfigurasi(idKoperasi);
  const akhir = riwayat.length > 0 ? riwayat[riwayat.length - 1] : null;

  return {
    id_koperasi: idKoperasi,
    nominal_pokok: akhir ? akhir.nominal_pokok : 0,
    nominal_wajib: akhir ? akhir.nominal_wajib : 0,
    jatuh_tempo_hari: akhir ? akhir.jatuh_tempo_hari : 10,
    berlaku_mulai: akhir ? akhir.berlaku_mulai : null,
    diperbarui_oleh: akhir ? akhir.diperbarui_oleh : null,
    diperbarui_pada: akhir ? akhir.diperbarui_pada : null,
    riwayat,
  };
}

/**
 * Nominal yang berlaku untuk satu periode: baris riwayat terakhir dengan
 * `berlaku_mulai <= periode`, lalu ditimpa override periode itu bila ada.
 * `null` = periode itu tidak punya nominal, jadi tidak ada tagihan.
 */
function nominalUntukPeriode(idKoperasi, periode) {
  if (!periodeValid(periode)) return null;

  let dasar = null;
  for (const baris of riwayatKonfigurasi(idKoperasi)) {
    if (baris.berlaku_mulai <= periode) dasar = baris;
  }
  if (!dasar) return null;

  const override = petaOverride(idKoperasi).get(periode);
  return {
    nominal_pokok: dasar.nominal_pokok,
    nominal_wajib: override ? override.nominal_wajib : dasar.nominal_wajib,
    jatuh_tempo_hari: dasar.jatuh_tempo_hari,
    berlaku_mulai: dasar.berlaku_mulai,
  };
}

/** Jendela periode yang dicakup satu baris riwayat. */
function jendelaEfektif(idKoperasi, periode) {
  const berikutnya = riwayatKonfigurasi(idKoperasi).find(
    (baris) => baris.berlaku_mulai > periode,
  );
  const periodeSelesai = berikutnya
    ? tambahBulan(berikutnya.berlaku_mulai, -1)
    : null;

  const maks = periodeMaksPrepayment();
  const akhirHitung =
    periodeSelesai !== null && periodeSelesai < maks ? periodeSelesai : maks;
  const akhirBuat = bulanBerjalan() < akhirHitung ? bulanBerjalan() : akhirHitung;

  return { periodeSelesai, akhirHitung, akhirBuat };
}

/* ---------------- Tagihan ---------------- */

const tanggalJatuhTempo = (periode, hari) =>
  `${periode}-${dua(Math.min(28, Math.max(1, Number(hari) || 10)))}`;

const cariTagihan = (idKoperasi, idAnggota, jenis, periode) =>
  stateSimpanan.tagihan.find(
    (t) =>
      t.id_koperasi === idKoperasi &&
      t.id_anggota === idAnggota &&
      t.jenis_simpanan === jenis &&
      t.periode === periode,
  );

function statusTagihan(tagihan) {
  const sisa = tagihan.nominal - tagihan.terbayar;
  if (sisa <= 0) return "Lunas";
  if (tanggalJakarta() > tagihan.jatuh_tempo) return "Jatuh Tempo";
  return tagihan.terbayar > 0 ? "Dibayar Sebagian" : "Belum Dibayar";
}

function tanggalBayarTerakhir(tagihan) {
  let terakhir = null;
  for (const trx of stateSimpanan.transaksi) {
    if (trx.id_koperasi !== tagihan.id_koperasi) continue;
    if (!trx.alokasi.some((a) => a.id_tagihan === tagihan.id_tagihan)) continue;
    if (!terakhir || trx.tanggal_bayar > terakhir) terakhir = trx.tanggal_bayar;
  }
  return terakhir;
}

const proyeksiTagihan = (tagihan) => ({
  id_tagihan: tagihan.id_tagihan,
  no_tagihan: tagihan.no_tagihan,
  id_anggota: tagihan.id_anggota,
  no_anggota: tagihan.no_anggota,
  nama: tagihan.nama,
  jenis_simpanan: tagihan.jenis_simpanan,
  periode: tagihan.periode,
  nominal: tagihan.nominal,
  terbayar: tagihan.terbayar,
  sisa: tagihan.nominal - tagihan.terbayar,
  jatuh_tempo: tagihan.jatuh_tempo,
  status: statusTagihan(tagihan),
  tanggal_bayar_terakhir: tanggalBayarTerakhir(tagihan),
});

function buatTagihan(idKoperasi, anggota, jenis, periode, nominal, jatuhTempoHari) {
  const ada = cariTagihan(idKoperasi, anggota.id_anggota, jenis, periode);
  if (ada) return ada;

  stateSimpanan.seq.tagihan += 1;
  const tagihan = {
    id_tagihan: 900 + stateSimpanan.seq.tagihan,
    id_koperasi: idKoperasi,
    no_tagihan: `INV/${KODE_JENIS[jenis]}/${periode.slice(0, 4)}/${periode.slice(5, 7)}/${anggota.no_anggota}`,
    id_anggota: anggota.id_anggota,
    no_anggota: anggota.no_anggota,
    nama: namaLengkap(anggota.individu),
    jenis_simpanan: jenis,
    periode,
    nominal,
    terbayar: 0,
    jatuh_tempo: tanggalJatuhTempo(periode, jatuhTempoHari),
  };
  stateSimpanan.tagihan.push(tagihan);
  return tagihan;
}

/**
 * Ambil tagihan; buat bila periode itu punya nominal dan masih di dalam
 * batas pembayaran di muka. Dipakai generator dan S9.
 */
function pastikanTagihan(idKoperasi, anggota, jenis, periode) {
  const ada = cariTagihan(idKoperasi, anggota.id_anggota, jenis, periode);
  if (ada) return ada;
  if (!periodeValid(periode)) return null;

  const nominalPeriode = nominalUntukPeriode(idKoperasi, periode);
  if (!nominalPeriode) return null;

  const nominal =
    jenis === "Pokok" ? nominalPeriode.nominal_pokok : nominalPeriode.nominal_wajib;
  if (nominal <= 0) return null;
  if (periode > periodeMaksPrepayment()) return null;

  return buatTagihan(
    idKoperasi,
    anggota,
    jenis,
    periode,
    nominal,
    nominalPeriode.jatuh_tempo_hari,
  );
}

/** Generator lazy + idempoten (kunci: anggota x jenis x periode). */
function generateTagihan(idKoperasi, sampai = bulanBerjalan(), jenisDiminta = JENIS_TAGIHAN) {
  const batas = sampai > bulanBerjalan() ? bulanBerjalan() : String(sampai);
  const riwayat = riwayatKonfigurasi(idKoperasi);
  const hasil = { dibuat: 0, dilewati: 0 };

  if (riwayat.length === 0) return hasil;
  const mulaiRiwayat = riwayat[0].berlaku_mulai;
  if (batas < mulaiRiwayat) return hasil;

  for (const anggota of anggotaKoperasi(idKoperasi)) {
    if (anggota.status_keanggotaan !== "Aktif") continue;

    const mulaiAnggota = bulanDariTanggal(anggota.tanggal_masuk);
    const mulai = mulaiAnggota > mulaiRiwayat ? mulaiAnggota : mulaiRiwayat;

    if (jenisDiminta.includes("Wajib")) {
      let putaran = 0;
      for (let periode = mulai; periode <= batas; periode = tambahBulan(periode, 1)) {
        if (!periodeValid(periode) || (putaran += 1) > 600) break;
        const nominal = nominalUntukPeriode(idKoperasi, periode);
        if (!nominal || nominal.nominal_wajib <= 0) continue;
        if (cariTagihan(idKoperasi, anggota.id_anggota, "Wajib", periode)) {
          hasil.dilewati += 1;
          continue;
        }
        buatTagihan(idKoperasi, anggota, "Wajib", periode,
          nominal.nominal_wajib, nominal.jatuh_tempo_hari);
        hasil.dibuat += 1;
      }
    }

    if (jenisDiminta.includes("Pokok") && mulaiAnggota <= batas) {
      const nominal = nominalUntukPeriode(idKoperasi, mulaiAnggota);
      if (nominal && nominal.nominal_pokok > 0) {
        if (cariTagihan(idKoperasi, anggota.id_anggota, "Pokok", mulaiAnggota)) {
          hasil.dilewati += 1;
        } else {
          buatTagihan(idKoperasi, anggota, "Pokok", mulaiAnggota,
            nominal.nominal_pokok, nominal.jatuh_tempo_hari);
          hasil.dibuat += 1;
        }
      }
    }
  }

  return hasil;
}

/** Hitung ulang tagihan belum lunas di jendela efektif baris konfigurasi. */
function terapkanKonfigurasi(idKoperasi, periode) {
  const baris = riwayatMentah(idKoperasi).find((r) => r.berlaku_mulai === periode);
  if (!baris) return;

  const { akhirHitung } = jendelaEfektif(idKoperasi, periode);

  for (const tagihan of stateSimpanan.tagihan) {
    if (tagihan.id_koperasi !== idKoperasi) continue;
    if (tagihan.periode < periode || tagihan.periode > akhirHitung) continue;

    const nominalBaru =
      tagihan.jenis_simpanan === "Pokok" ? baris.nominal_pokok : baris.nominal_wajib;

    // 0 = nonaktif: jangan pernah menghapus tunggakan yang sudah ada.
    if (nominalBaru <= 0) continue;
    if (tagihan.nominal - tagihan.terbayar <= 0) continue;
    if (tagihan.terbayar > nominalBaru) continue;

    tagihan.nominal = nominalBaru;
    tagihan.jatuh_tempo = tanggalJatuhTempo(tagihan.periode, baris.jatuh_tempo_hari);
  }

  if (baris.nominal_pokok > 0 || baris.nominal_wajib > 0) {
    generateTagihan(idKoperasi, bulanBerjalan());
  }
}

/** Hitung dampak perubahan konfigurasi tanpa menulis apa pun (S13). */
function hitungDampak(idKoperasi, payload) {
  const periode = payload.berlaku_mulai;
  const { periodeSelesai, akhirHitung, akhirBuat } = jendelaEfektif(idKoperasi, periode);

  const nominalPokok = Number(payload.nominal_pokok);
  const nominalWajib = Number(payload.nominal_wajib);

  let dibuat = 0;
  let dihitungUlang = 0;
  let tetap = 0;
  let konflik = 0;
  const detailKonflik = [];
  const anggotaTerdampak = new Set();

  if (periode <= akhirBuat) {
    for (const anggota of anggotaKoperasi(idKoperasi)) {
      if (anggota.status_keanggotaan !== "Aktif") continue;

      const mulaiAnggota = bulanDariTanggal(anggota.tanggal_masuk);
      const mulai = mulaiAnggota > periode ? mulaiAnggota : periode;

      if (nominalWajib > 0) {
        let putaran = 0;
        for (let p = mulai; p <= akhirBuat; p = tambahBulan(p, 1)) {
          if (!periodeValid(p) || (putaran += 1) > 600) break;
          if (cariTagihan(idKoperasi, anggota.id_anggota, "Wajib", p)) continue;
          dibuat += 1;
          anggotaTerdampak.add(anggota.id_anggota);
        }
      }

      if (
        nominalPokok > 0 &&
        mulaiAnggota >= periode &&
        mulaiAnggota <= akhirBuat &&
        !cariTagihan(idKoperasi, anggota.id_anggota, "Pokok", mulaiAnggota)
      ) {
        dibuat += 1;
        anggotaTerdampak.add(anggota.id_anggota);
      }
    }
  }

  for (const tagihan of stateSimpanan.tagihan) {
    if (tagihan.id_koperasi !== idKoperasi) continue;
    if (tagihan.periode < periode || tagihan.periode > akhirHitung) continue;

    const nominalBaru =
      tagihan.jenis_simpanan === "Pokok" ? nominalPokok : nominalWajib;
    const sisa = tagihan.nominal - tagihan.terbayar;

    if (sisa <= 0 || nominalBaru <= 0) {
      tetap += 1;
      continue;
    }
    if (tagihan.terbayar > nominalBaru) {
      konflik += 1;
      detailKonflik.push({
        id_anggota: tagihan.id_anggota,
        no_anggota: tagihan.no_anggota,
        periode: tagihan.periode,
        jenis_simpanan: tagihan.jenis_simpanan,
        terbayar: tagihan.terbayar,
        nominal_baru: nominalBaru,
      });
      continue;
    }
    dihitungUlang += 1;
    anggotaTerdampak.add(tagihan.id_anggota);
  }

  return {
    periode_berlaku: periode,
    periode_selesai: periodeSelesai,
    tagihan_dibuat: dibuat,
    tagihan_dihitung_ulang: dihitungUlang,
    tagihan_tetap: tetap,
    konflik_terbayar: konflik,
    anggota_terdampak: anggotaTerdampak.size,
    dapat_disimpan: konflik === 0,
    detail_konflik: detailKonflik,
  };
}

/* ---------------- Transaksi ---------------- */

/**
 * Saldo sukarela = akumulasi setoran. Penarikan ditunda (Q4), jadi belum ada
 * pengurangan dan `saldo` selalu sama dengan `total_setoran`.
 */
function saldoSukarelaAnggota(idKoperasi, anggota) {
  let setoran = 0;

  for (const trx of stateSimpanan.transaksi) {
    if (trx.id_koperasi !== idKoperasi) continue;
    if (trx.id_anggota !== anggota.id_anggota) continue;
    if (trx.jenis_simpanan !== "Sukarela") continue;
    setoran += trx.nominal;
  }

  return {
    id_anggota: anggota.id_anggota,
    no_anggota: anggota.no_anggota,
    nama: namaLengkap(anggota.individu),
    saldo: setoran,
    total_setoran: setoran,
  };
}

const saldoSukarelaAtauNull = (idKoperasi, anggota) => {
  const saldo = saldoSukarelaAnggota(idKoperasi, anggota);
  return saldo.total_setoran === 0 ? null : saldo;
};

const nomorReferensi = (jenis, tanggal, id) =>
  `TRX/${KODE_JENIS[jenis]}/${tanggal.slice(0, 4)}/${tanggal.slice(5, 7)}/${pad(id, 4)}`;

/** Menyimpan transaksi alokasi; validasi dilakukan pemanggil. */
function terapkanPembayaran(idKoperasi, anggota, opsi) {
  const alokasi = [];
  let total = 0;

  for (const item of opsi.alokasi) {
    const tagihan = cariTagihan(idKoperasi, anggota.id_anggota, opsi.jenis, item.periode);
    if (!tagihan) continue;

    const sisa = tagihan.nominal - tagihan.terbayar;
    const dibayar = Math.min(Number(item.nominal), sisa);
    if (!Number.isInteger(dibayar) || dibayar <= 0) continue;

    tagihan.terbayar += dibayar;
    total += dibayar;
    alokasi.push({
      id_tagihan: tagihan.id_tagihan,
      periode: tagihan.periode,
      nominal: dibayar,
    });
  }

  if (total <= 0) return null;

  stateSimpanan.seq.transaksi += 1;
  const id = stateSimpanan.seq.transaksi;
  const transaksi = {
    id_transaksi: id,
    id_koperasi: idKoperasi,
    no_referensi: nomorReferensi(opsi.jenis, opsi.tanggal, id),
    id_anggota: anggota.id_anggota,
    no_anggota: anggota.no_anggota,
    nama: namaLengkap(anggota.individu),
    jenis_simpanan: opsi.jenis,
    nominal: total,
    tanggal_bayar: opsi.tanggal,
    metode: opsi.metode,
    dicatat_oleh: opsi.dicatatOleh ?? "Budi Santoso",
    catatan: opsi.catatan ?? null,
    saldo_sebelum: null,
    saldo_sesudah: null,
    alokasi,
  };
  stateSimpanan.transaksi.push(transaksi);
  return transaksi;
}

function terapkanSukarela(idKoperasi, anggota, opsi) {
  const sebelum = saldoSukarelaAnggota(idKoperasi, anggota).saldo;
  const sesudah = sebelum + opsi.nominal;

  stateSimpanan.seq.transaksi += 1;
  const id = stateSimpanan.seq.transaksi;
  const transaksi = {
    id_transaksi: id,
    id_koperasi: idKoperasi,
    no_referensi: nomorReferensi("Sukarela", opsi.tanggal, id),
    id_anggota: anggota.id_anggota,
    no_anggota: anggota.no_anggota,
    nama: namaLengkap(anggota.individu),
    jenis_simpanan: "Sukarela",
    nominal: opsi.nominal,
    tanggal_bayar: opsi.tanggal,
    metode: opsi.metode,
    dicatat_oleh: opsi.dicatatOleh ?? "Budi Santoso",
    catatan: opsi.catatan ?? null,
    saldo_sebelum: sebelum,
    saldo_sesudah: sesudah,
    alokasi: [],
  };
  stateSimpanan.transaksi.push(transaksi);
  return transaksi;
}

/* ---------------- Pagination & idempotency ---------------- */

const ambilPaginasi = (url) => {
  const page = Math.max(1, Number(url.searchParams.get("page") ?? 1) || 1);
  const limit = Math.min(
    100,
    Math.max(1, Number(url.searchParams.get("limit") ?? 20) || 20),
  );
  return { page, limit, mulai: (page - 1) * limit };
};

function urutkanKunci(nilai) {
  if (Array.isArray(nilai)) return nilai.map(urutkanKunci);
  if (nilai && typeof nilai === "object") {
    return Object.keys(nilai)
      .sort()
      .reduce((hasil, kunci) => {
        hasil[kunci] = urutkanKunci(nilai[kunci]);
        return hasil;
      }, {});
  }
  return nilai;
}

const hashPayload = (payload) =>
  createHash("sha256").update(JSON.stringify(urutkanKunci(payload))).digest("hex");

/** Mock belum punya sesi; semua perubahan dicatat atas nama pengurus aktif ini. */
const PENGGUNA_AKTIF = "Budi Santoso";

function validasiKonfigurasi(payload) {
  const pokok = Number(payload.nominal_pokok);
  const wajib = Number(payload.nominal_wajib);
  const jatuhTempo = Number(payload.jatuh_tempo_hari);
  const periode = String(payload.berlaku_mulai ?? "");

  if (!Number.isInteger(pokok) || pokok < 0)
    return { pesan: "nominal_pokok harus bilangan bulat >= 0" };
  if (!Number.isInteger(wajib) || wajib < 0)
    return { pesan: "nominal_wajib harus bilangan bulat >= 0" };
  if (!Number.isInteger(jatuhTempo) || jatuhTempo < 1 || jatuhTempo > 28)
    return { pesan: "jatuh_tempo_hari harus bilangan bulat 1-28" };
  if (!periodeValid(periode))
    return { pesan: "berlaku_mulai harus berformat YYYY-MM" };

  return {
    nilai: {
      nominal_pokok: pokok,
      nominal_wajib: wajib,
      jatuh_tempo_hari: jatuhTempo,
      berlaku_mulai: periode,
    },
  };
}

/** Terapkan override satu periode ke tagihan yang belum lunas. */
function terapkanOverride(idKoperasi, periode) {
  const efektif = nominalUntukPeriode(idKoperasi, periode);
  const nominalWajib = efektif ? efektif.nominal_wajib : 0;
  const jatuhTempoHari = efektif ? efektif.jatuh_tempo_hari : 10;

  for (const tagihan of stateSimpanan.tagihan) {
    if (tagihan.id_koperasi !== idKoperasi) continue;
    if (tagihan.jenis_simpanan !== "Wajib") continue;
    if (tagihan.periode !== periode) continue;
    if (nominalWajib <= 0) continue;
    if (tagihan.nominal - tagihan.terbayar <= 0) continue;
    if (tagihan.terbayar > nominalWajib) continue;

    tagihan.nominal = nominalWajib;
    tagihan.jatuh_tempo = tanggalJatuhTempo(periode, jatuhTempoHari);
  }

  if (periode <= bulanBerjalan()) generateTagihan(idKoperasi, bulanBerjalan());
}

/* ---------------- Seed skenario ---------------- */

const SKENARIO_SIMPANAN = process.env.SKENARIO_SIMPANAN || "kosong";

/**
 * `SKENARIO_SIMPANAN=terisi` mengisi nominal contoh + variasi tunggakan,
 * pelunasan, dan pembayaran di muka untuk menguji UI.
 */
function seedSimpanan() {
  const idKoperasi = 3;
  const bulanIni = bulanBerjalan();

  riwayatMentah(idKoperasi).push(
    {
      id_konfigurasi: 1,
      nominal_pokok: 500000,
      nominal_wajib: 100000,
      jatuh_tempo_hari: 10,
      berlaku_mulai: "2025-01",
      diperbarui_oleh: "Siti Aminah",
      diperbarui_pada: "2025-01-04T02:00:00Z",
    },
    {
      id_konfigurasi: 2,
      nominal_pokok: 500000,
      nominal_wajib: 150000,
      jatuh_tempo_hari: 10,
      berlaku_mulai: "2026-07",
      diperbarui_oleh: "Budi Santoso",
      diperbarui_pada: "2026-07-02T03:00:00Z",
    },
  );
  stateSimpanan.seq.konfigurasi = 2;

  generateTagihan(idKoperasi, bulanIni);

  for (const anggota of anggotaKoperasi(idKoperasi)) {
    if (anggota.status_keanggotaan !== "Aktif") continue;

    const milik = stateSimpanan.tagihan
      .filter((t) => t.id_koperasi === idKoperasi && t.id_anggota === anggota.id_anggota)
      .sort((a, b) => a.periode.localeCompare(b.periode));

    const wajib = milik.filter((t) => t.jenis_simpanan === "Wajib");
    const pokok = milik.find((t) => t.jenis_simpanan === "Pokok");
    const pola = anggota.id_anggota % 6;

    const bayar = (daftar, metode = "Tunai") => {
      if (daftar.length === 0) return;
      terapkanPembayaran(idKoperasi, anggota, {
        jenis: "Wajib",
        alokasi: daftar.map((t) => ({ periode: t.periode, nominal: t.nominal })),
        tanggal: `${bulanIni}-05`,
        metode,
        catatan: "Seed skenario simpanan",
      });
    };

    const sampaiBulan = (batas) => wajib.filter((t) => t.periode <= batas);
    const sebelumBulan = (batas) => wajib.filter((t) => t.periode < batas);

    if (pola === 0) {
      bayar(sampaiBulan(bulanIni), "Transfer");
    } else if (pola === 1) {
      bayar(sampaiBulan(tambahBulan(bulanIni, -2)));
    } else if (pola === 2) {
      bayar(sampaiBulan(bulanIni), "Transfer");
      const diMuka = [];
      for (let i = 1; i <= 5; i += 1) {
        const tagihan = pastikanTagihan(idKoperasi, anggota, "Wajib", tambahBulan(bulanIni, i));
        if (tagihan) diMuka.push(tagihan);
      }
      bayar(diMuka, "Transfer");
    } else if (pola === 4) {
      bayar(sebelumBulan(bulanIni));
      const berjalan = wajib.find((t) => t.periode === bulanIni);
      if (berjalan) {
        terapkanPembayaran(idKoperasi, anggota, {
          jenis: "Wajib",
          alokasi: [{ periode: bulanIni, nominal: Math.floor(berjalan.nominal / 2) }],
          tanggal: `${bulanIni}-03`,
          metode: "Tunai",
          catatan: "Pembayaran sebagian",
        });
      }
    } else if (pola === 5) {
      bayar(sebelumBulan(bulanIni));
    }
    // pola 3: sengaja tidak membayar sama sekali.

    if (pokok && anggota.id_anggota % 3 !== 0) {
      terapkanPembayaran(idKoperasi, anggota, {
        jenis: "Pokok",
        alokasi: [{ periode: pokok.periode, nominal: pokok.nominal }],
        tanggal: `${pokok.periode}-15`,
        metode: "Transfer",
        catatan: "Pelunasan simpanan pokok",
      });
    }

    if (anggota.id_anggota % 4 === 0) {
      terapkanSukarela(idKoperasi, anggota, {
        nominal: 500000,
        tanggal: `${bulanIni}-02`,
        metode: "Tunai",
      });
    }
  }
}

if (SKENARIO_SIMPANAN === "terisi") seedSimpanan();

/* ============================================================
 * Server
 * ============================================================ */

/* ============================================================
 * Pengelola + tambah anggota/pengelola (USULAN kontrak, lihat
 * docs/api/07-usulan-pengelola.md). Satu orang boleh sekaligus anggota
 * dan pengelola.
 * ============================================================ */

const POSISI_PENGELOLA = ["Staf", "Supervisor", "Manajer", "Direktur"];

state.pengelola = [
  // Terhubung ke anggota 7 (Siti Aminah, individu 22): sudah anggota sekaligus pengelola.
  { id_karyawan: 1, id_individu: 22, nip: "NIP-0001", posisi_fungsional: "Manajer",
    id_unit_kerja: 3, status: "Aktif", tanggal_masuk_kerja: "2025-02-03", nama: null },
  // Hanya pengelola (belum anggota): dipakai menguji "Jadikan Anggota".
  { id_karyawan: 2, id_individu: 501, nip: "NIP-0002", posisi_fungsional: "Supervisor",
    id_unit_kerja: 4, status: "Aktif", tanggal_masuk_kerja: "2025-05-12", nama: "Rina Marlina" },
  { id_karyawan: 3, id_individu: 502, nip: "NIP-0003", posisi_fungsional: "Staf",
    id_unit_kerja: null, status: "Cuti", tanggal_masuk_kerja: "2026-01-20", nama: "Dedi Kurniawan" },
  { id_karyawan: 4, id_individu: 503, nip: "NIP-0004", posisi_fungsional: "Staf",
    id_unit_kerja: 5, status: "Aktif", tanggal_masuk_kerja: "2026-03-09", nama: "Maya Sari" },
];

const anggotaAktifIndividu = (idIndividu) =>
  state.anggota.find(
    (a) => a.id_individu === idIndividu && a.status_keanggotaan !== "Keluar",
  );

/** Nama individu dari data anggota atau pengelola; `null` bila tidak dikenal. */
const namaIndividu = (idIndividu) => {
  const a = state.anggota.find((x) => x.id_individu === idIndividu);
  if (a) return namaLengkap(a.individu);
  return state.pengelola.find((p) => p.id_individu === idIndividu)?.nama ?? null;
};

const tampilPengelola = (p) => ({
  id_karyawan: p.id_karyawan,
  id_individu: p.id_individu,
  nip: p.nip,
  nama: namaIndividu(p.id_individu) ?? p.nama,
  posisi_fungsional: p.posisi_fungsional,
  id_unit_kerja: p.id_unit_kerja,
  nama_unit: namaUnit(p.id_unit_kerja),
  status: p.status,
  tanggal_masuk_kerja: p.tanggal_masuk_kerja,
  id_anggota: anggotaAktifIndividu(p.id_individu)?.id_anggota ?? null,
});

function buatAnggotaDariIndividu(idIndividu, payload) {
  const id = idAnggotaBerikut();
  const asal = state.anggota.find((x) => x.id_individu === idIndividu)?.individu;
  const bagian = (namaIndividu(idIndividu) ?? "Tanpa Nama").trim().split(/\s+/);
  const depan = bagian.shift();
  const a = {
    id_anggota: id,
    id_koperasi: 3,
    id_individu: idIndividu,
    no_anggota: `KSP-2026-${pad(id, 4)}`,
    tanggal_masuk: payload.tanggal_masuk,
    tanggal_keluar: null,
    status_keanggotaan: "Aktif",
    id_jenis_anggota: Number(payload.id_jenis_anggota),
    id_unit_kerja: payload.id_unit_kerja ?? null,
    dapat_mengubah: true,
    individu: asal
      ? { ...asal }
      : {
          nama_depan: depan,
          nama_belakang: bagian.length > 0 ? bagian.join(" ") : null,
          nik: `3201${pad(900000000000 + idIndividu, 12)}`,
          tempat_lahir: "—", tanggal_lahir: "1990-01-01", jenis_kelamin: "L",
          status_hidup: "Hidup", kota: "—", kecamatan: "—", desa: "—", rt_rw: "—",
          no_telepon: [],
        },
    jabatan: [],
    berkas: [],
  };
  state.anggota.push(a);
  return a;
}

const server = createServer(async (req, res) => {
  if (req.method === "OPTIONS") { res.writeHead(204, CORS); return res.end(); }

  const url = new URL(req.url, `http://localhost:${PORT}`);
  const p = url.pathname;
  let body = "";
  for await (const chunk of req) body += chunk;
  let payload = {};
  if (body) {
    try {
      payload = JSON.parse(body);
    } catch {
      // Jangan biarkan satu body rusak mematikan seluruh server mock.
      return gagal(res, "INVALID_JSON", "Body bukan JSON yang valid");
    }
  }

  if (p === "/auth/login")
    return json(res, { success: true, data: { access_token: "test-token",
      refresh_token: "test-refresh", user: { id_user: "1", email: "ketua@example.com", status: "Aktif" } } });

  if (p === "/me")
    return json(res, { success: true, data: { id_user: 1, email: "ketua@example.com",
      username: "ketua", nama: "Budi Santoso", status: "Aktif", email_terverifikasi: true,
      // Identitas keanggotaan untuk dashboard anggota (S8). Anggota 7 =
      // KSP-2026-0007, selaras dengan data contoh `lib/dummy-koperasi.ts`.
      id_anggota: 7, id_koperasi: 3 } });

  if (p === "/me/pengurus") return json(res, { success: true, data: dataPengurus() });

  let m;

  /* ---------------- Pengelola & tambah anggota (USULAN) ---------------- */

  if ((m = p.match(/^\/koperasi\/(\d+)\/pengelola$/)) && req.method === "GET") {
    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    const status = url.searchParams.get("status");
    const idIndividu = url.searchParams.get("id_individu");
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1) || 1);
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") ?? 20) || 20));

    const hasil = state.pengelola
      .map(tampilPengelola)
      .filter((x) => !status || x.status === status)
      .filter((x) => !idIndividu || x.id_individu === Number(idIndividu))
      .filter((x) => !q || x.nama.toLowerCase().includes(q) || x.nip.toLowerCase().includes(q));

    return json(res, {
      success: true,
      data: hasil.slice((page - 1) * limit, page * limit),
      meta: { page, limit, total: hasil.length },
    });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/pengelola$/)) && req.method === "POST") {
    const idIndividu = Number(payload.id_individu);
    if (namaIndividu(idIndividu) === null)
      return gagal(res, "INDIVIDU_NOT_FOUND", "Data individu tidak ditemukan", 404);
    if (state.pengelola.some((x) => x.id_individu === idIndividu))
      return gagal(res, "PENGELOLA_EXISTS", "Orang ini sudah terdaftar sebagai pengelola", 409);

    const nip = String(payload.nip ?? "").trim();
    if (!nip) return gagal(res, "VALIDATION_ERROR", "NIP wajib diisi");
    if (state.pengelola.some((x) => x.nip === nip))
      return gagal(res, "NIP_DUPLICATE", "NIP sudah dipakai pengelola lain", 409);
    if (!POSISI_PENGELOLA.includes(payload.posisi_fungsional))
      return gagal(res, "VALIDATION_ERROR", "posisi_fungsional tidak valid");
    if (payload.id_unit_kerja != null && !UNIT_KERJA.some((u) => u.id_unit_kerja === Number(payload.id_unit_kerja)))
      return gagal(res, "VALIDATION_ERROR", "id_unit_kerja tidak dikenal");
    if (!payload.tanggal_masuk_kerja)
      return gagal(res, "VALIDATION_ERROR", "tanggal_masuk_kerja wajib diisi");

    const baru = {
      id_karyawan: state.pengelola.reduce((maks, x) => Math.max(maks, x.id_karyawan), 0) + 1,
      id_individu: idIndividu,
      nip,
      posisi_fungsional: payload.posisi_fungsional,
      id_unit_kerja: payload.id_unit_kerja == null ? null : Number(payload.id_unit_kerja),
      status: "Aktif",
      tanggal_masuk_kerja: payload.tanggal_masuk_kerja,
      nama: namaIndividu(idIndividu),
    };
    state.pengelola.push(baru);
    return json(res, { success: true, data: tampilPengelola(baru) }, 201);
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/anggota$/)) && req.method === "POST") {
    const idIndividu = Number(payload.id_individu);
    if (namaIndividu(idIndividu) === null)
      return gagal(res, "INDIVIDU_NOT_FOUND", "Data individu tidak ditemukan", 404);
    if (anggotaAktifIndividu(idIndividu))
      return gagal(res, "ANGGOTA_EXISTS", "Orang ini sudah menjadi anggota", 409);
    if (!JENIS_ANGGOTA.some((j) => j.id_jenis_anggota === Number(payload.id_jenis_anggota)))
      return gagal(res, "VALIDATION_ERROR", "id_jenis_anggota tidak dikenal");
    if (payload.id_unit_kerja != null && !UNIT_KERJA.some((u) => u.id_unit_kerja === Number(payload.id_unit_kerja)))
      return gagal(res, "VALIDATION_ERROR", "id_unit_kerja tidak dikenal");
    if (!payload.tanggal_masuk)
      return gagal(res, "VALIDATION_ERROR", "tanggal_masuk wajib diisi");

    return json(res, { success: true, data: detailAnggota(buatAnggotaDariIndividu(idIndividu, payload)) }, 201);
  }

  /* ---------------- Verifikasi pendaftaran ---------------- */

  if ((m = p.match(/^\/koperasi\/(\d+)\/pendaftaran$/))) {
    const status = url.searchParams.get("status");
    const data = state.pendaftaran
      .filter((d) => !status || d.status === status)
      .map(ringkasPendaftaran);
    return json(res, { success: true, data });
  }
  if ((m = p.match(/^\/koperasi\/(\d+)\/pendaftaran\/(\d+)\/setujui$/))) {
    const d = cariPendaftaran(m[2]);
    if (!d) return gagal(res, "PENDAFTARAN_NOT_FOUND", "Pendaftaran tidak ditemukan", 404);
    if (STATUS_PENDAFTARAN_AKHIR.includes(d.status))
      return gagal(res, "INVALID_STATUS_TRANSITION",
        `Pendaftaran sudah berstatus ${d.status}`, 409);
    d.status = "Disetujui";
    d.tanggal_verifikasi = new Date().toISOString();
    buatAnggotaDariPendaftaran(d, Number(m[1]));
    return json(res, { success: true, message: "Pendaftaran disetujui" });
  }
  if ((m = p.match(/^\/koperasi\/(\d+)\/pendaftaran\/(\d+)\/tolak$/))) {
    const d = cariPendaftaran(m[2]);
    if (!d) return gagal(res, "PENDAFTARAN_NOT_FOUND", "Pendaftaran tidak ditemukan", 404);
    if (!payload.alasan || !String(payload.alasan).trim())
      return gagal(res, "MISSING_FIELD", "alasan wajib diisi");
    if (STATUS_PENDAFTARAN_AKHIR.includes(d.status))
      return gagal(res, "INVALID_STATUS_TRANSITION",
        `Pendaftaran sudah berstatus ${d.status}`, 409);
    d.status = "Ditolak";
    d.catatan = String(payload.alasan).trim();
    d.tanggal_verifikasi = new Date().toISOString();
    return json(res, { success: true, message: "Pendaftaran ditolak" });
  }
  if ((m = p.match(/^\/koperasi\/(\d+)\/pendaftaran\/(\d+)$/))) {
    const d = cariPendaftaran(m[2]);
    if (!d) return gagal(res, "PENDAFTARAN_NOT_FOUND", "Pendaftaran tidak ditemukan", 404);
    return json(res, { success: true, data: d });
  }

  /* ---------------- Opsi dropdown ---------------- */

  if ((m = p.match(/^\/koperasi\/(\d+)\/jenis-anggota$/)))
    return json(res, { success: true, data: state.jenisAnggota });

  if ((m = p.match(/^\/koperasi\/(\d+)\/unit-kerja$/)))
    return json(res, { success: true, data: state.unitKerja });

  if ((m = p.match(/^\/koperasi\/(\d+)\/jabatan$/)))
    return json(res, { success: true, data: state.jabatan });

  /* ---------------- Peran anggota (docs/api/05 §D) ---------------- */

  if ((m = p.match(/^\/koperasi\/(\d+)\/peran$/)) && req.method === "GET")
    return json(res, { success: true, data: PERAN });

  if (
    (m = p.match(/^\/koperasi\/(\d+)\/anggota\/(\d+)\/peran$/)) &&
    req.method === "PUT"
  ) {
    const idKoperasi = Number(m[1]);
    const a = cariAnggota(m[2]);

    if (!a || (a.id_koperasi ?? 3) !== idKoperasi)
      return gagal(res, "ANGGOTA_NOT_FOUND", "Anggota tidak ditemukan", 404);

    if (a.dapat_mengubah === false)
      return gagal(res, "FORBIDDEN", "Tidak berwenang mengubah anggota ini", 403);

    const idBaru = payload.id_peran === null || payload.id_peran === undefined
      ? null
      : Number(payload.id_peran);

    if (idBaru !== null && !PERAN.some((x) => x.id_peran === idBaru))
      return gagal(res, "PERAN_NOT_FOUND", "Peran tidak ditemukan", 404);

    const periodeMulai = String(payload.periode_mulai ?? "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(periodeMulai))
      return gagal(res, "VALIDATION_ERROR", "periode_mulai harus YYYY-MM-DD");

    const sekarang = peranAktif(a);

    // Idempoten: peran sama = tidak ada efek, jabatan tidak disentuh.
    if ((sekarang?.id_peran ?? null) === idBaru)
      return json(res, {
        success: true,
        message: "Peran tidak berubah",
        data: {
          berubah: false,
          anggota: {
            id_anggota: a.id_anggota,
            peran: proyeksiPeran(sekarang),
            jabatan_diakhiri: [],
          },
        },
      });

    if (idBaru !== null && a.status_keanggotaan !== "Aktif")
      return gagal(res, "ANGGOTA_TIDAK_AKTIF",
        "Anggota tidak aktif; peran baru ditolak", 409);

    // Peran baru wajib membawa dasar SK; melepas peran tidak.
    if (idBaru !== null) {
      const noSk = String(payload.no_sk ?? "").trim();
      const tanggalSk = String(payload.tanggal_sk ?? "").trim();
      if (!noSk || !tanggalSk)
        return gagal(res, "VALIDATION_ERROR",
          "no_sk dan tanggal_sk wajib diisi saat mengganti peran");
      if (tanggalSk > periodeMulai)
        return gagal(res, "VALIDATION_ERROR",
          "tanggal_sk tidak boleh melewati periode_mulai");
    }

    if (sekarang) {
      sekarang.periode_selesai = periodeMulai;
      sekarang.status = "Selesai";
    }

    if (idBaru !== null) {
      a.riwayat_peran.push({
        id_peran: idBaru,
        periode_mulai: periodeMulai,
        periode_selesai: null,
        status: "Aktif",
        no_sk: String(payload.no_sk ?? "").trim(),
        tanggal_sk: String(payload.tanggal_sk ?? "").trim(),
      });
    }

    // Pergantian peran selalu mengakhiri jabatan aktif.
    const diakhiri = [];
    for (const j of a.jabatan ?? []) {
      if (j.periode_selesai !== null) continue;
      j.periode_selesai = periodeMulai;
      j.status = "Selesai";
      diakhiri.push({
        id_jabatan: j.id_jabatan,
        nama_jabatan: j.nama_jabatan,
        periode_selesai: periodeMulai,
      });
    }

    return json(res, {
      success: true,
      message: "Peran anggota diperbarui",
      data: {
        berubah: true,
        anggota: {
          id_anggota: a.id_anggota,
          peran: proyeksiPeran(peranAktif(a)),
          jabatan_diakhiri: diakhiri,
        },
      },
    });
  }

  /* ---------------- Buku anggota ---------------- */

  if ((m = p.match(/^\/koperasi\/(\d+)\/anggota$/))) {
    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    const status = url.searchParams.get("status");
    const idJenis = url.searchParams.get("id_jenis_anggota");
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number(url.searchParams.get("limit") ?? 20) || 20),
    );

    if (status && !STATUS_ANGGOTA.includes(status))
      return gagal(res, "VALIDATION_ERROR",
        `status harus salah satu dari ${STATUS_ANGGOTA.join(", ")}`);

    const tersaring = state.anggota
      .filter((a) => {
        if (status && a.status_keanggotaan !== status) return false;
        if (idJenis && a.id_jenis_anggota !== Number(idJenis)) return false;
        if (!q) return true;
        return (
          namaLengkap(a.individu).toLowerCase().includes(q) ||
          a.no_anggota.toLowerCase().includes(q) ||
          String(a.individu.nik).includes(q)
        );
      })
      .sort((a, b) => a.no_anggota.localeCompare(b.no_anggota));

    const mulai = (page - 1) * limit;
    const data = tersaring.slice(mulai, mulai + limit).map(ringkasAnggota);

    return json(res, {
      success: true,
      data,
      meta: { page, limit, total: tersaring.length },
    });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/anggota\/(\d+)\/jabatan$/)) && req.method === "POST") {
    const a = cariAnggota(m[2]);
    if (!a) return gagal(res, "ANGGOTA_NOT_FOUND", "Anggota tidak ditemukan", 404);
    if (a.dapat_mengubah === false)
      return gagal(res, "FORBIDDEN", "Tidak berwenang mengubah jabatan anggota ini", 403);

    const idJabatan = Number(payload.id_jabatan);
    if (!JABATAN.some((j) => j.id_jabatan === idJabatan))
      return gagal(res, "VALIDATION_ERROR", "id_jabatan tidak dikenal");
    if (!payload.periode_mulai)
      return gagal(res, "VALIDATION_ERROR", "periode_mulai wajib diisi");
    if (!payload.no_sk || !String(payload.no_sk).trim())
      return gagal(res, "VALIDATION_ERROR", "no_sk wajib diisi");
    if (!payload.tanggal_sk)
      return gagal(res, "VALIDATION_ERROR", "tanggal_sk wajib diisi");

    if (
      a.jabatan.some(
        (j) => j.id_jabatan === idJabatan && j.periode_selesai === null,
      )
    )
      return gagal(res, "JABATAN_AKTIF_DUPLICATE",
        "Anggota sudah memegang jabatan ini", 409);

    const periodeSelesai = payload.periode_selesai || null;

    a.jabatan.push({
      id_jabatan: idJabatan,
      nama_jabatan: JABATAN.find((j) => j.id_jabatan === idJabatan).nama_jabatan,
      periode_mulai: payload.periode_mulai,
      periode_selesai: periodeSelesai,
      no_sk: String(payload.no_sk).trim(),
      tanggal_sk: payload.tanggal_sk,
      status: periodeSelesai ? "Selesai" : "Aktif",
    });

    return json(res, { success: true, data: detailAnggota(a) }, 201);
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/anggota\/(\d+)\/jabatan\/(\d+)$/)) && req.method === "PATCH") {
    const a = cariAnggota(m[2]);
    if (!a) return gagal(res, "ANGGOTA_NOT_FOUND", "Anggota tidak ditemukan", 404);
    if (a.dapat_mengubah === false)
      return gagal(res, "FORBIDDEN", "Tidak berwenang mengubah jabatan anggota ini", 403);

    const idJabatan = Number(m[3]);
    // Satu anggota bisa memegang jabatan struktural yang sama di beberapa
    // periode (riwayat). Yang boleh diakhiri lewat #16 adalah periode aktif;
    // baris lama dengan id_jabatan sama tidak boleh tertimpa.
    const kandidat = a.jabatan.filter((j) => j.id_jabatan === idJabatan);
    const jabatan =
      kandidat.find((j) => j.periode_selesai === null) ??
      kandidat[kandidat.length - 1];
    if (!jabatan)
      return gagal(res, "JABATAN_ANGGOTA_NOT_FOUND", "Jabatan anggota tidak ditemukan", 404);

    if (payload.status !== undefined && !STATUS_JABATAN.includes(payload.status))
      return gagal(res, "VALIDATION_ERROR", "status jabatan tidak dikenal");

    const mulaiEfektif = payload.periode_mulai ?? jabatan.periode_mulai;
    const selesaiEfektif =
      payload.periode_selesai !== undefined
        ? payload.periode_selesai || null
        : jabatan.periode_selesai;
    if (selesaiEfektif && mulaiEfektif && selesaiEfektif < mulaiEfektif)
      return gagal(res, "VALIDATION_ERROR",
        "periode_selesai tidak boleh sebelum periode_mulai");

    for (const field of ["periode_mulai", "no_sk", "tanggal_sk", "status"]) {
      if (payload[field] !== undefined) jabatan[field] = payload[field];
    }
    if (payload.periode_selesai !== undefined)
      jabatan.periode_selesai = payload.periode_selesai || null;

    // Mengisi periode selesai tanpa status eksplisit → jabatan dianggap selesai.
    if (jabatan.periode_selesai && payload.status === undefined)
      jabatan.status = "Selesai";

    return json(res, { success: true, data: detailAnggota(a) });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/anggota\/(\d+)$/))) {
    const a = cariAnggota(m[2]);
    if (!a) return gagal(res, "ANGGOTA_NOT_FOUND", "Anggota tidak ditemukan", 404);

    if (req.method === "GET") return json(res, { success: true, data: detailAnggota(a) });

    if (req.method === "PATCH") {
      if (a.dapat_mengubah === false)
        return gagal(res, "FORBIDDEN", "Tidak berwenang mengubah anggota ini", 403);

      if (payload.no_anggota !== undefined) {
        const nomor = String(payload.no_anggota).trim();
        if (!nomor)
          return gagal(res, "VALIDATION_ERROR", "no_anggota wajib diisi");
        if (nomor.length > 50)
          return gagal(res, "VALIDATION_ERROR", "no_anggota maksimal 50 karakter");
        if (state.anggota.some((lain) =>
          lain.id_anggota !== a.id_anggota && lain.no_anggota === nomor))
          return gagal(res, "NO_ANGGOTA_DUPLICATE",
            "no_anggota sudah dipakai anggota lain", 409);
        a.no_anggota = nomor;
      }

      if (payload.id_jenis_anggota !== undefined) {
        if (!JENIS_ANGGOTA.some(
          (j) => j.id_jenis_anggota === Number(payload.id_jenis_anggota)))
          return gagal(res, "VALIDATION_ERROR", "id_jenis_anggota tidak dikenal");
        a.id_jenis_anggota = Number(payload.id_jenis_anggota);
      }

      if (payload.id_unit_kerja !== undefined) {
        if (
          payload.id_unit_kerja !== null &&
          !UNIT_KERJA.some((u) => u.id_unit_kerja === Number(payload.id_unit_kerja))
        )
          return gagal(res, "VALIDATION_ERROR", "id_unit_kerja tidak dikenal");
        a.id_unit_kerja = payload.id_unit_kerja === null
          ? null
          : Number(payload.id_unit_kerja);
      }

      if (payload.tanggal_masuk !== undefined) {
        if (!payload.tanggal_masuk)
          return gagal(res, "VALIDATION_ERROR", "tanggal_masuk wajib diisi");
        if (a.tanggal_keluar && payload.tanggal_masuk > a.tanggal_keluar)
          return gagal(res, "VALIDATION_ERROR",
            "tanggal_masuk tidak boleh setelah tanggal_keluar");
        a.tanggal_masuk = payload.tanggal_masuk;
      }

      if (payload.status_keanggotaan !== undefined) {
        if (!STATUS_ANGGOTA.includes(payload.status_keanggotaan))
          return gagal(res, "VALIDATION_ERROR",
            `status_keanggotaan harus salah satu dari ${STATUS_ANGGOTA.join(", ")}`);
        a.status_keanggotaan = payload.status_keanggotaan;
      }

      if (payload.tanggal_keluar !== undefined)
        a.tanggal_keluar = payload.tanggal_keluar || null;

      if (a.status_keanggotaan === "Keluar") {
        if (!a.tanggal_keluar)
          return gagal(res, "VALIDATION_ERROR",
            "tanggal_keluar wajib diisi untuk status Keluar");
        if (a.tanggal_keluar < a.tanggal_masuk)
          return gagal(res, "VALIDATION_ERROR",
            "tanggal_keluar tidak boleh sebelum tanggal_masuk");
      }

      return json(res, { success: true, data: detailAnggota(a) });
    }
  }

  /* ---------------- Simpanan: konfigurasi (S1-S4, S13) ---------------- */

  if ((m = p.match(/^\/koperasi\/(\d+)\/simpanan\/konfigurasi$/))) {
    const idKoperasi = Number(m[1]);

    if (req.method === "GET")
      return json(res, { success: true, data: snapshotKonfigurasi(idKoperasi) });

    if (req.method === "PUT") {
      const cek = validasiKonfigurasi(payload);
      if (!cek.nilai)
        return gagal(res, "VALIDATION_ERROR", cek.pesan);

      const dampakPenuh = hitungDampak(idKoperasi, cek.nilai);
      if (dampakPenuh.konflik_terbayar > 0)
        return gagal(
          res,
          "NOMINAL_DI_BAWAH_TERBAYAR",
          "Nominal baru lebih kecil dari nominal yang sudah terbayar",
          409,
          dampakPenuh.detail_konflik,
        );

      // `detail_konflik` sengaja tidak diteruskan: pada sukses jumlahnya 0 dan
      // detail per anggota hanya dipakai sebagai `details` galat 409.
      const dampak = {
        periode_berlaku: dampakPenuh.periode_berlaku,
        periode_selesai: dampakPenuh.periode_selesai,
        tagihan_dibuat: dampakPenuh.tagihan_dibuat,
        tagihan_dihitung_ulang: dampakPenuh.tagihan_dihitung_ulang,
        tagihan_tetap: dampakPenuh.tagihan_tetap,
        konflik_terbayar: dampakPenuh.konflik_terbayar,
        anggota_terdampak: dampakPenuh.anggota_terdampak,
        dapat_disimpan: dampakPenuh.dapat_disimpan,
      };
      const waktu = new Date().toISOString();
      const riwayat = riwayatMentah(idKoperasi);
      const baris = riwayat.find((r) => r.berlaku_mulai === cek.nilai.berlaku_mulai);

      if (baris) {
        baris.nominal_pokok = cek.nilai.nominal_pokok;
        baris.nominal_wajib = cek.nilai.nominal_wajib;
        baris.jatuh_tempo_hari = cek.nilai.jatuh_tempo_hari;
        baris.diperbarui_oleh = PENGGUNA_AKTIF;
        baris.diperbarui_pada = waktu;
      } else {
        stateSimpanan.seq.konfigurasi += 1;
        riwayat.push({
          id_konfigurasi: stateSimpanan.seq.konfigurasi,
          ...cek.nilai,
          diperbarui_oleh: PENGGUNA_AKTIF,
          diperbarui_pada: waktu,
        });
      }

      terapkanKonfigurasi(idKoperasi, cek.nilai.berlaku_mulai);

      return json(res, {
        success: true,
        data: { ...snapshotKonfigurasi(idKoperasi), dampak },
      });
    }
  }

  if (
    (m = p.match(/^\/koperasi\/(\d+)\/simpanan\/konfigurasi\/pratinjau$/)) &&
    req.method === "POST"
  ) {
    const cek = validasiKonfigurasi(payload);
    if (!cek.nilai) return gagal(res, "VALIDATION_ERROR", cek.pesan);

    const { detail_konflik, ...dampak } = hitungDampak(Number(m[1]), cek.nilai);
    return json(res, { success: true, data: { ...dampak, konflik: detail_konflik } });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/simpanan\/nominal-periode$/)) && req.method === "GET") {
    const idKoperasi = Number(m[1]);
    const dari = url.searchParams.get("dari");
    const sampai = url.searchParams.get("sampai");

    if (dari && !periodeValid(dari))
      return gagal(res, "VALIDATION_ERROR", "dari harus berformat YYYY-MM");
    if (sampai && !periodeValid(sampai))
      return gagal(res, "VALIDATION_ERROR", "sampai harus berformat YYYY-MM");

    const semua = [...petaOverride(idKoperasi).values()]
      .filter((baris) => (!dari || baris.periode >= dari) && (!sampai || baris.periode <= sampai))
      .sort((a, b) => a.periode.localeCompare(b.periode));

    const { page, limit, mulai } = ambilPaginasi(url);

    return json(res, {
      success: true,
      data: semua.slice(mulai, mulai + limit),
      meta: { page, limit, total: semua.length },
    });
  }

  if (
    (m = p.match(/^\/koperasi\/(\d+)\/simpanan\/nominal-periode\/([^/]+)$/)) &&
    req.method === "PUT"
  ) {
    const idKoperasi = Number(m[1]);
    const periode = decodeURIComponent(m[2]);
    const nominal = Number(payload.nominal_wajib);

    if (!periodeValid(periode))
      return gagal(res, "VALIDATION_ERROR", "periode harus berformat YYYY-MM");
    if (!Number.isInteger(nominal) || nominal < 0)
      return gagal(res, "VALIDATION_ERROR", "nominal_wajib harus bilangan bulat >= 0");
    if (!nominalUntukPeriode(idKoperasi, periode))
      return gagal(res, "PERIODE_TIDAK_BERLAKU",
        "Periode berada sebelum konfigurasi pertama koperasi");

    const konflik = stateSimpanan.tagihan
      .filter((t) => t.id_koperasi === idKoperasi)
      .filter((t) => t.jenis_simpanan === "Wajib" && t.periode === periode)
      .filter((t) => nominal > 0 && t.terbayar > nominal)
      .map((t) => ({
        id_anggota: t.id_anggota,
        no_anggota: t.no_anggota,
        periode: t.periode,
        terbayar: t.terbayar,
        nominal_baru: nominal,
      }));

    if (konflik.length > 0)
      return gagal(res, "NOMINAL_DI_BAWAH_TERBAYAR",
        "Nominal baru lebih kecil dari nominal yang sudah terbayar", 409, konflik);

    if (nominal === 0) petaOverride(idKoperasi).delete(periode);
    else
      petaOverride(idKoperasi).set(periode, {
        periode,
        nominal_wajib: nominal,
        diubah_oleh: PENGGUNA_AKTIF,
        diubah_pada: new Date().toISOString(),
      });

    terapkanOverride(idKoperasi, periode);

    const efektif = nominalUntukPeriode(idKoperasi, periode);
    return json(res, {
      success: true,
      data: {
        periode,
        nominal_wajib: efektif ? efektif.nominal_wajib : 0,
        diubah_oleh: PENGGUNA_AKTIF,
        diubah_pada: new Date().toISOString(),
      },
    });
  }

  /* ---------------- Simpanan: tagihan (S5-S7, S12) ---------------- */

  if (
    (m = p.match(/^\/koperasi\/(\d+)\/simpanan\/tagihan\/ringkasan$/)) &&
    req.method === "GET"
  ) {
    const idKoperasi = Number(m[1]);
    const periode = url.searchParams.get("periode") ?? bulanBerjalan();
    if (!periodeValid(periode))
      return gagal(res, "VALIDATION_ERROR", "periode harus berformat YYYY-MM");

    generateTagihan(idKoperasi, bulanBerjalan());

    const semua = stateSimpanan.tagihan
      .filter((t) => t.id_koperasi === idKoperasi)
      .map(proyeksiTagihan);

    const menunggak = new Set(
      semua.filter((t) => t.sisa > 0).map((t) => t.id_anggota),
    );

    const terbayarBulanIni = stateSimpanan.transaksi
      .filter((t) => t.id_koperasi === idKoperasi)
      .filter((t) => t.tanggal_bayar.slice(0, 7) === periode)
      .reduce(
        (total, t) => total + t.alokasi.reduce((n, a) => n + a.nominal, 0),
        0,
      );

    return json(res, {
      success: true,
      data: {
        periode_berjalan: periode,
        total_tunggakan: semua.reduce((n, t) => n + t.sisa, 0),
        jumlah_anggota_menunggak: menunggak.size,
        jumlah_tagihan_jatuh_tempo: semua.filter((t) => t.status === "Jatuh Tempo").length,
        total_terbayar_bulan_ini: terbayarBulanIni,
      },
    });
  }

  if (
    (m = p.match(/^\/koperasi\/(\d+)\/simpanan\/tagihan\/matriks$/)) &&
    req.method === "GET"
  ) {
    const idKoperasi = Number(m[1]);
    const tahun = Number(url.searchParams.get("tahun") ?? bulanBerjalan().slice(0, 4));
    const jenis = url.searchParams.get("jenis") ?? "Wajib";

    if (!Number.isInteger(tahun) || tahun < 2000 || tahun > 2100)
      return gagal(res, "VALIDATION_ERROR", "tahun tidak valid");
    if (!JENIS_TAGIHAN.includes(jenis))
      return gagal(res, "VALIDATION_ERROR", "jenis harus Pokok atau Wajib");

    generateTagihan(idKoperasi, bulanBerjalan());

    const kolom = Array.from({ length: 12 }, (_, i) => `${tahun}-${dua(i + 1)}`);
    const daftarAnggota = anggotaKoperasi(idKoperasi)
      .slice()
      .sort((a, b) => a.no_anggota.localeCompare(b.no_anggota));

    const { page, limit, mulai } = ambilPaginasi(url);
    const data = daftarAnggota.slice(mulai, mulai + limit).map((anggota) => {
      const sel = kolom.map((periode) => {
        const tagihan = cariTagihan(idKoperasi, anggota.id_anggota, jenis, periode);
        if (!tagihan)
          return {
            periode,
            id_tagihan: null,
            nominal: null,
            terbayar: null,
            sisa: null,
            jatuh_tempo: null,
            status: null,
          };

        const p = proyeksiTagihan(tagihan);
        return {
          periode,
          id_tagihan: p.id_tagihan,
          nominal: p.nominal,
          terbayar: p.terbayar,
          sisa: p.sisa,
          jatuh_tempo: p.jatuh_tempo,
          status: p.status,
        };
      });

      return {
        id_anggota: anggota.id_anggota,
        no_anggota: anggota.no_anggota,
        nama: namaLengkap(anggota.individu),
        total_sisa: sel.reduce((n, s) => n + (s.sisa ?? 0), 0),
        sel,
      };
    });

    return json(res, {
      success: true,
      data: { tahun, jenis_simpanan: jenis, kolom, baris: data },
      meta: { page, limit, total: daftarAnggota.length },
    });
  }

  if (
    (m = p.match(/^\/koperasi\/(\d+)\/simpanan\/tagihan\/generate$/)) &&
    req.method === "POST"
  ) {
    const idKoperasi = Number(m[1]);
    const sampai = payload.sampai ? String(payload.sampai) : bulanBerjalan();

    if (!periodeValid(sampai))
      return gagal(res, "VALIDATION_ERROR", "sampai harus berformat YYYY-MM");
    if (sampai > bulanBerjalan())
      return gagal(res, "VALIDATION_ERROR", "sampai tidak boleh melewati bulan berjalan");

    const jenis = payload.jenis_simpanan
      ? [String(payload.jenis_simpanan)]
      : JENIS_TAGIHAN;
    if (jenis.some((j) => !JENIS_TAGIHAN.includes(j)))
      return gagal(res, "VALIDATION_ERROR", "jenis_simpanan harus Pokok atau Wajib");

    const hasil = generateTagihan(idKoperasi, sampai, jenis);
    return json(res, { success: true, data: { sampai, ...hasil } });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/simpanan\/tagihan$/)) && req.method === "GET") {
    const idKoperasi = Number(m[1]);
    const jenis = url.searchParams.get("jenis");
    const periode = url.searchParams.get("periode");
    const status = url.searchParams.get("status");
    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    const urut = url.searchParams.get("urut") ?? "periode";
    const order = url.searchParams.get("order") ?? "desc";

    if (jenis && !JENIS_TAGIHAN.includes(jenis))
      return gagal(res, "VALIDATION_ERROR", "jenis harus Pokok atau Wajib");
    if (periode && !periodeValid(periode))
      return gagal(res, "VALIDATION_ERROR", "periode harus berformat YYYY-MM");
    if (status && !STATUS_TAGIHAN.includes(status))
      return gagal(res, "VALIDATION_ERROR",
        `status harus salah satu dari ${STATUS_TAGIHAN.join(", ")}`);
    if (!["periode", "nama", "sisa", "jatuh_tempo"].includes(urut))
      return gagal(res, "VALIDATION_ERROR", "urut tidak dikenal");
    if (!["asc", "desc"].includes(order))
      return gagal(res, "VALIDATION_ERROR", "order harus asc atau desc");

    generateTagihan(idKoperasi, bulanBerjalan());

    const pembanding = {
      periode: (a, b) => a.periode.localeCompare(b.periode) || a.nama.localeCompare(b.nama),
      nama: (a, b) => a.nama.localeCompare(b.nama) || a.periode.localeCompare(b.periode),
      sisa: (a, b) => a.sisa - b.sisa,
      jatuh_tempo: (a, b) => a.jatuh_tempo.localeCompare(b.jatuh_tempo),
    };

    const tersaring = stateSimpanan.tagihan
      .filter((t) => t.id_koperasi === idKoperasi)
      .filter((t) => !jenis || t.jenis_simpanan === jenis)
      .filter((t) => !periode || t.periode === periode)
      .map(proyeksiTagihan)
      .filter((t) => !status || t.status === status)
      .filter((t) => {
        if (!q) return true;
        return (
          t.nama.toLowerCase().includes(q) ||
          t.no_anggota.toLowerCase().includes(q) ||
          t.no_tagihan.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (order === "asc" ? 1 : -1) * pembanding[urut](a, b));

    const { page, limit, mulai } = ambilPaginasi(url);

    return json(res, {
      success: true,
      data: tersaring.slice(mulai, mulai + limit),
      meta: { page, limit, total: tersaring.length },
    });
  }

  /* ---------------- Simpanan per anggota (S8) ---------------- */

  if (
    (m = p.match(/^\/koperasi\/(\d+)\/anggota\/(\d+)\/simpanan$/)) &&
    req.method === "GET"
  ) {
    const idKoperasi = Number(m[1]);
    const anggota = cariAnggota(m[2]);

    if (!anggota || (anggota.id_koperasi ?? 3) !== idKoperasi)
      return gagal(res, "ANGGOTA_NOT_FOUND", "Anggota tidak ditemukan", 404);

    generateTagihan(idKoperasi, bulanBerjalan());

    const outstanding = stateSimpanan.tagihan
      .filter((t) => t.id_koperasi === idKoperasi)
      .filter((t) => t.id_anggota === anggota.id_anggota)
      .filter((t) => t.nominal - t.terbayar > 0)
      .sort((a, b) => a.periode.localeCompare(b.periode))
      .map(proyeksiTagihan);

    const konfigurasi = snapshotKonfigurasi(idKoperasi);
    const riwayat = stateSimpanan.transaksi
      .filter((t) => t.id_koperasi === idKoperasi)
      .filter((t) => t.id_anggota === anggota.id_anggota)
      .sort(
        (a, b) =>
          b.tanggal_bayar.localeCompare(a.tanggal_bayar) ||
          b.id_transaksi - a.id_transaksi,
      )
      .slice(0, 10);

    return json(res, {
      success: true,
      data: {
        anggota: {
          id_anggota: anggota.id_anggota,
          no_anggota: anggota.no_anggota,
          nama: namaLengkap(anggota.individu),
          status_keanggotaan: anggota.status_keanggotaan,
          tanggal_masuk: anggota.tanggal_masuk,
        },
        konfigurasi_terisi:
          konfigurasi.nominal_pokok > 0 || konfigurasi.nominal_wajib > 0,
        total_tunggakan: outstanding.reduce((n, t) => n + t.sisa, 0),
        tagihan_outstanding: outstanding,
        // Ekstensi kontrak S8: seluruh tagihan anggota termasuk yang lunas,
        // agar dashboard anggota bisa menampilkan riwayat pelunasan.
        tagihan: stateSimpanan.tagihan
          .filter((t) => t.id_koperasi === idKoperasi)
          .filter((t) => t.id_anggota === anggota.id_anggota)
          .sort((a, b) => b.periode.localeCompare(a.periode))
          .map(proyeksiTagihan),
        saldo_sukarela: saldoSukarelaAtauNull(idKoperasi, anggota),
        riwayat_transaksi: riwayat,
      },
    });
  }

  /* ---------------- Simpanan: transaksi (S9-S11) ---------------- */

  if ((m = p.match(/^\/koperasi\/(\d+)\/simpanan\/transaksi$/)) && req.method === "POST") {
    const idKoperasi = Number(m[1]);

    const kunciMentah = req.headers["idempotency-key"];
    if (!kunciMentah)
      return gagal(res, "MISSING_IDEMPOTENCY_KEY", "Header Idempotency-Key wajib dikirim");

    const kunci = String(kunciMentah).trim();
    if (!/^[A-Za-z0-9._:-]{8,255}$/.test(kunci))
      return gagal(res, "IDEMPOTENCY_KEY_INVALID",
        "Idempotency-Key harus 8-255 karakter [A-Za-z0-9._:-]");

    const idKunci = `${idKoperasi}:${kunci}`;
    const hash = hashPayload(payload);
    const tercatat = stateSimpanan.idempotensi.get(idKunci);

    if (tercatat) {
      if (tercatat.request_hash !== hash)
        return gagal(res, "IDEMPOTENCY_KEY_REUSED",
          "Idempotency-Key dipakai dengan body berbeda", 422);
      if (tercatat.status === "in_progress")
        return jsonHeader(
          res,
          {
            success: false,
            error: {
              code: "REQUEST_IN_PROGRESS",
              message: "Permintaan dengan key ini masih diproses",
            },
          },
          409,
          { "Retry-After": "2" },
        );

      return jsonHeader(res, tercatat.response_body, tercatat.http_status, {
        "Idempotency-Key": kunci,
        "Idempotent-Replayed": "true",
      });
    }

    const catatanKunci = {
      request_hash: hash,
      status: "in_progress",
      http_status: null,
      response_body: null,
    };
    stateSimpanan.idempotensi.set(idKunci, catatanKunci);

    const sukses = (body, code = 201) => {
      catatanKunci.status = "selesai";
      catatanKunci.http_status = code;
      catatanKunci.response_body = body;
      return jsonHeader(res, body, code, { "Idempotency-Key": kunci });
    };

    const gagalIdem = (code, pesan, http = 400, details) => {
      const body = {
        success: false,
        error: { code, message: pesan, ...(details === undefined ? {} : { details }) },
      };
      catatanKunci.status = "gagal";
      catatanKunci.http_status = http;
      catatanKunci.response_body = body;
      return jsonHeader(res, body, http, { "Idempotency-Key": kunci });
    };

    const jenis = payload.jenis_simpanan;
    if (!["Pokok", "Wajib", "Sukarela"].includes(jenis))
      return gagalIdem("VALIDATION_ERROR",
        "jenis_simpanan harus Pokok, Wajib, atau Sukarela");

    const anggota = cariAnggota(payload.id_anggota);
    if (!anggota || (anggota.id_koperasi ?? 3) !== idKoperasi)
      return gagalIdem("ANGGOTA_NOT_FOUND", "Anggota tidak ditemukan", 404);

    const tanggal = String(payload.tanggal_bayar ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal))
      return gagalIdem("VALIDATION_ERROR", "tanggal_bayar harus berformat YYYY-MM-DD");
    if (tanggal > tanggalJakarta())
      return gagalIdem("VALIDATION_ERROR", "tanggal_bayar tidak boleh di masa depan");

    if (!METODE_PEMBAYARAN.includes(payload.metode))
      return gagalIdem("VALIDATION_ERROR", "metode harus Tunai atau Transfer");

    const catatan = payload.catatan ? String(payload.catatan).trim() : null;

    if (jenis === "Sukarela") {
      // Penarikan ditunda (Q4). `arah: "Setor"` ditoleransi agar klien lama
      // tidak pecah; `Tarik` ditolak eksplisit supaya tidak diam-diam jadi setoran.
      if (payload.arah !== undefined && payload.arah !== "Setor")
        return gagalIdem(
          "VALIDATION_ERROR",
          "Penarikan sukarela belum tersedia; kirim body tanpa field arah atau arah Setor",
        );

      const nominal = Number(payload.nominal);
      if (!Number.isInteger(nominal) || nominal <= 0)
        return gagalIdem("VALIDATION_ERROR", "nominal harus bilangan bulat > 0");

      if (anggota.status_keanggotaan !== "Aktif")
        return gagalIdem("ANGGOTA_TIDAK_AKTIF",
          "Anggota tidak aktif; setoran baru ditolak", 409);

      const transaksi = terapkanSukarela(idKoperasi, anggota, {
        nominal,
        tanggal,
        metode: payload.metode,
        catatan,
      });

      return sukses({
        success: true,
        message: "Setoran sukarela tercatat",
        data: {
          transaksi,
          tagihan_terdampak: [],
          saldo_sukarela: saldoSukarelaAnggota(idKoperasi, anggota),
        },
      });
    }

    const alokasiMentah = Array.isArray(payload.alokasi) ? payload.alokasi : [];
    if (alokasiMentah.length === 0)
      return gagalIdem("ALOKASI_TIDAK_VALID", "alokasi minimal berisi satu periode");
    if (jenis === "Pokok" && alokasiMentah.length !== 1)
      return gagalIdem("ALOKASI_TIDAK_VALID",
        "Simpanan pokok hanya boleh satu periode");

    const periodeMaks = periodeMaksPrepayment();
    const periodeMasuk = bulanDariTanggal(anggota.tanggal_masuk);
    const konfigurasi = snapshotKonfigurasi(idKoperasi);
    const nominalKonfigurasi =
      jenis === "Pokok" ? konfigurasi.nominal_pokok : konfigurasi.nominal_wajib;

    const periodeTerpakai = new Set();
    const galatAlokasi = [];
    const rencana = [];

    // Batas prepayment adalah aturan keras: menang atas galat alokasi lain.
    const periodeLewatBatas = alokasiMentah
      .map((item) => String(item?.periode ?? ""))
      .filter((periode) => periodeValid(periode) && periode > periodeMaks);

    if (periodeLewatBatas.length > 0)
      return gagalIdem(
        "MELEBIHI_BATAS_PREPAYMENT",
        `Pembayaran di muka maksimal sampai ${periodeMaks} (bulan berjalan + 11)`,
        400,
        periodeLewatBatas.map((periode) => ({ periode, batas: periodeMaks })),
      );

    for (const item of alokasiMentah) {
      const periode = String(item?.periode ?? "");
      const nominal = Number(item?.nominal);

      if (!periodeValid(periode)) {
        galatAlokasi.push({ periode, alasan: "format periode harus YYYY-MM" });
        continue;
      }
      if (periodeTerpakai.has(periode)) {
        galatAlokasi.push({ periode, alasan: "periode duplikat" });
        continue;
      }
      periodeTerpakai.add(periode);

      if (!Number.isInteger(nominal) || nominal <= 0) {
        galatAlokasi.push({ periode, alasan: "nominal harus bilangan bulat > 0" });
        continue;
      }
      if (periode < periodeMasuk) {
        galatAlokasi.push({ periode, alasan: "periode sebelum tanggal masuk anggota" });
        continue;
      }
      if (jenis === "Pokok" && periode !== periodeMasuk) {
        galatAlokasi.push({ periode, alasan: "simpanan pokok hanya untuk periode masuk" });
        continue;
      }

      let tagihan = cariTagihan(idKoperasi, anggota.id_anggota, jenis, periode);
      if (!tagihan) {
        if (anggota.status_keanggotaan !== "Aktif")
          return gagalIdem("ANGGOTA_TIDAK_AKTIF",
            "Anggota tidak aktif; tagihan baru tidak dibuat", 409);

        tagihan = pastikanTagihan(idKoperasi, anggota, jenis, periode);
        if (!tagihan)
          return nominalKonfigurasi === 0
            ? gagalIdem("KONFIGURASI_BELUM_DIATUR", "Nominal simpanan belum diatur", 409)
            : gagalIdem("PERIODE_TIDAK_BERLAKU",
                `Periode ${periode} tidak punya nominal yang berlaku`);
      }

      const sisa = tagihan.nominal - tagihan.terbayar;
      if (sisa <= 0)
        return gagalIdem("TAGIHAN_SUDAH_LUNAS", `Tagihan ${periode} sudah lunas`, 409);

      if (jenis === "Pokok" && nominal !== sisa)
        return gagalIdem("NOMINAL_MISMATCH",
          "Simpanan pokok harus dibayar penuh sesuai sisa", 400, { periode, sisa });

      if (nominal > sisa) {
        galatAlokasi.push({ periode, alasan: "nominal melebihi sisa", sisa });
        continue;
      }

      rencana.push({ periode, nominal, tagihan });
    }

    if (galatAlokasi.length > 0)
      return gagalIdem("ALOKASI_TIDAK_VALID", "Alokasi tidak valid", 400, galatAlokasi);

    const transaksi = terapkanPembayaran(idKoperasi, anggota, {
      jenis,
      alokasi: rencana,
      tanggal,
      metode: payload.metode,
      catatan,
    });

    if (!transaksi)
      return gagalIdem("ALOKASI_TIDAK_VALID", "Tidak ada alokasi yang dapat dicatat");

    return sukses({
      success: true,
      message: "Pembayaran tercatat",
      data: {
        transaksi,
        tagihan_terdampak: rencana.map((r) => proyeksiTagihan(r.tagihan)),
        saldo_sukarela: null,
      },
    });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/simpanan\/transaksi$/)) && req.method === "GET") {
    const idKoperasi = Number(m[1]);
    const jenis = url.searchParams.get("jenis");
    const idAnggota = url.searchParams.get("id_anggota");
    const dari = url.searchParams.get("dari");
    const sampai = url.searchParams.get("sampai");

    if (jenis && !["Pokok", "Wajib", "Sukarela"].includes(jenis))
      return gagal(res, "VALIDATION_ERROR", "jenis tidak dikenal");
    if (dari && !/^\d{4}-\d{2}-\d{2}$/.test(dari))
      return gagal(res, "VALIDATION_ERROR", "dari harus berformat YYYY-MM-DD");
    if (sampai && !/^\d{4}-\d{2}-\d{2}$/.test(sampai))
      return gagal(res, "VALIDATION_ERROR", "sampai harus berformat YYYY-MM-DD");

    // Filter `arah` tidak ada: penarikan ditunda (Q4). Param asing diabaikan,
    // sama seperti pada endpoint lain.
    const tersaring = stateSimpanan.transaksi
      .filter((t) => t.id_koperasi === idKoperasi)
      .filter((t) => !jenis || t.jenis_simpanan === jenis)
      .filter((t) => !idAnggota || t.id_anggota === Number(idAnggota))
      .filter((t) => !dari || t.tanggal_bayar >= dari)
      .filter((t) => !sampai || t.tanggal_bayar <= sampai)
      .sort(
        (a, b) =>
          b.tanggal_bayar.localeCompare(a.tanggal_bayar) ||
          b.id_transaksi - a.id_transaksi,
      );

    const { page, limit, mulai } = ambilPaginasi(url);

    return json(res, {
      success: true,
      data: tersaring.slice(mulai, mulai + limit),
      meta: { page, limit, total: tersaring.length },
    });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/simpanan\/transaksi\/(\d+)$/)) && req.method === "GET") {
    const transaksi = stateSimpanan.transaksi.find(
      (t) => t.id_koperasi === Number(m[1]) && t.id_transaksi === Number(m[2]),
    );
    if (!transaksi)
      return gagal(res, "TRANSAKSI_NOT_FOUND", "Transaksi tidak ditemukan", 404);

    return json(res, { success: true, data: transaksi });
  }

  /* ---------------- Berkas ---------------- */

  if (p.startsWith("/berkas/")) {
    res.writeHead(200, { ...CORS, "Content-Type": "application/pdf",
      "Content-Disposition": "inline; filename=berkas.pdf" });
    return res.end("%PDF-1.4\n% mock berkas\n");
  }

  // everything else: 404 JSON (the app treats non-JSON 404 as BUKAN_PENGURUS)
  return gagal(res, "NOT_FOUND", "Mock: belum diimplementasikan", 404);
});

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(
      `\nPort ${PORT} sudah dipakai proses lain (kemungkinan mock lama masih berjalan).\n` +
        `Hentikan proses tersebut, atau jalankan dengan port lain:\n` +
        `  PowerShell : $env:PORT=8788; node mock-api.mjs\n` +
        `  CMD        : set PORT=8788 && node mock-api.mjs\n`,
    );
  } else {
    console.error(`Mock API gagal dijalankan: ${err.message}`);
  }
  process.exit(1);
});

const matikan = () => {
  console.log("\nMock API dihentikan.");
  server.close(() => process.exit(0));
};
process.on("SIGINT", matikan);
process.on("SIGTERM", matikan);

server.listen(PORT, () =>
  console.log(`mock API on http://localhost:${PORT} (tekan Ctrl+C untuk berhenti)`),
);
