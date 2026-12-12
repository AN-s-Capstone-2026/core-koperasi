import { createServer } from "node:http";
import { createHash } from "node:crypto";

import { rencanakanOverrideTagihan } from "../lib/simpanan/override.mjs";
import { filterMilikKoperasi, milikKoperasi } from "../lib/tenant-scope.mjs";
import { handleRatRequest } from "./rat-api.mjs";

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

const sekarang = () => new Date().toISOString();

/**
 * Notifikasi in-app (A3). Mock hanya menyediakan data contoh supaya panel
 * lonceng bisa dicoba tanpa backend; bentuknya sama dengan
 * `GET /me/notifikasi` pada Go API.
 */
const stateNotifikasi = [
  {
    id_notifikasi: 1,
    id_koperasi: 1,
    jenis: "RAT_SCHEDULED",
    judul: "Jadwal RAT Diterbitkan",
    pesan: "Jadwal RAT tahun buku 2026 telah diterbitkan. Periksa agenda dan dokumennya.",
    entitas: "rat",
    id_entitas: "1",
    tautan: "/dashboard/rat/1",
    dibaca_pada: null,
    created_at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
  },
  {
    id_notifikasi: 2,
    id_koperasi: 1,
    jenis: "RAT_DOCUMENT_AVAILABLE",
    judul: "Dokumen RAT Tersedia",
    pesan: "LPJ versi 1 untuk RAT tahun buku 2026 telah tersedia.",
    entitas: "rat",
    id_entitas: "1",
    tautan: "/dashboard/rat/1",
    dibaca_pada: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    created_at: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
  },
];

const state = {
  pengurus: [
    { id_koperasi: 1, id_jabatan: 1, jabatan: "Ketua",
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
  id_koperasi: 1, id_jabatan: id, jabatan: nama,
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
    id_koperasi: 1,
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
    id_anggota: 4,
    id_koperasi: 1,
    id_individu: 22,
    no_anggota: "KSP-2026-0004",
    tanggal_masuk: "2026-03-01",
    tanggal_keluar: null,
    status_keanggotaan: "Aktif",
    id_jenis_anggota: 1,
    id_unit_kerja: 3,
    dapat_mengubah: true,
    individu: {
      nama_depan: "Siti",
      nama_belakang: "Anggota",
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
    jabatan: [],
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

const anggotaAkun = state.anggota[0];
state.anggota.unshift(
  {
    ...anggotaAkun,
    id_anggota: 2,
    id_individu: 2,
    no_anggota: "KSP-2026-0002",
    individu: {
      ...anggotaAkun.individu,
      nama_depan: "Dewi",
      nama_belakang: "Pengurus",
      nik: "3201010101011001",
    },
    jabatan: [{
      id_jabatan: 1,
      nama_jabatan: "Ketua",
      periode_mulai: "2026-01-15",
      periode_selesai: null,
      no_sk: "01/SK/KSP/2026",
      tanggal_sk: "2026-01-10",
      status: "Aktif",
    }],
    berkas: [],
  },
  {
    ...anggotaAkun,
    id_anggota: 3,
    id_individu: 3,
    no_anggota: "KSP-2026-0003",
    individu: {
      ...anggotaAkun.individu,
      nama_depan: "Budi",
      nama_belakang: "Pengawas",
      nik: "3201010101011002",
    },
    jabatan: [{
      id_jabatan: 4,
      nama_jabatan: "Ketua Pengawas",
      periode_mulai: "2026-01-15",
      periode_selesai: null,
      no_sk: "01/SK/PENGAWAS/2026",
      tanggal_sk: "2026-01-10",
      status: "Aktif",
    }],
    berkas: [],
  },
);

/**
 * Peran contoh per anggota (docs/api/05 §D).
 *
 * Peran adalah kolom tersendiri pada keanggotaan, bukan turunan jabatan.
 * - Anggota 2 memegang `Pengurus` (punya jabatan Ketua).
 * - Anggota 3 memegang `Pengawas` (punya jabatan Ketua Pengawas).
 * - Anggota 21 memegang `Pengawas` — badge "Pengurus" tidak boleh muncul.
 * - Sebagian anggota tanpa peran, agar dropdown "Tanpa Peran" teruji.
 */
const peranAwal = new Map([
  [2, { id_peran: 1, periode_mulai: "2026-01-15",
    no_sk: "01/SK/KSP/2026", tanggal_sk: "2026-01-10" }],
  [3, { id_peran: 2, periode_mulai: "2026-01-15",
    no_sk: "01/SK/PENGAWAS/2026", tanggal_sk: "2026-01-10" }],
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
function buatAnggotaDariPendaftaran(pendaftaran, idKoperasi = 1) {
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
  filterMilikKoperasi(state.anggota, idKoperasi);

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
function nominalRiwayatUntukPeriode(idKoperasi, periode) {
  if (!periodeValid(periode)) return null;

  let dasar = null;
  for (const baris of riwayatKonfigurasi(idKoperasi)) {
    if (baris.berlaku_mulai <= periode) dasar = baris;
  }
  if (!dasar) return null;

  return {
    nominal_pokok: dasar.nominal_pokok,
    nominal_wajib: dasar.nominal_wajib,
    jatuh_tempo_hari: dasar.jatuh_tempo_hari,
    berlaku_mulai: dasar.berlaku_mulai,
  };
}

function nominalUntukPeriode(idKoperasi, periode) {
  const dasar = nominalRiwayatUntukPeriode(idKoperasi, periode);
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

/** Hitung ulang semua tagihan di jendela efektif baris konfigurasi. */
function terapkanKonfigurasi(idKoperasi, periode) {
  const baris = riwayatMentah(idKoperasi).find((r) => r.berlaku_mulai === periode);
  if (!baris) return;

  const { akhirHitung } = jendelaEfektif(idKoperasi, periode);

  for (const tagihan of stateSimpanan.tagihan) {
    if (tagihan.id_koperasi !== idKoperasi) continue;
    if (tagihan.periode < periode || tagihan.periode > akhirHitung) continue;

    const nominalBaru =
      tagihan.jenis_simpanan === "Pokok" ? baris.nominal_pokok : baris.nominal_wajib;

    // 0 = nonaktif: jangan pernah menghapus tagihan yang sudah ada.
    if (nominalBaru <= 0) continue;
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
    if (nominalBaru <= 0) {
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

/** Terapkan nominal efektif ke semua tagihan Wajib pada satu periode. */
function terapkanOverride(idKoperasi, periode, nominalWajib, jatuhTempoHari) {
  const terdampak = stateSimpanan.tagihan.filter(
    (tagihan) =>
      tagihan.id_koperasi === idKoperasi &&
      tagihan.jenis_simpanan === "Wajib" &&
      tagihan.periode === periode,
  );
  const rencana = rencanakanOverrideTagihan(
    terdampak,
    nominalWajib,
    tanggalJatuhTempo(periode, jatuhTempoHari),
  );

  if (rencana.konflik.length > 0) return rencana;

  const perubahan = new Map(
    rencana.perubahan.map((baris) => [baris.id_tagihan, baris]),
  );
  for (const tagihan of terdampak) {
    const baru = perubahan.get(tagihan.id_tagihan);
    tagihan.nominal = baru.nominal;
    tagihan.jatuh_tempo = baru.jatuh_tempo;
  }

  if (periode <= bulanBerjalan()) generateTagihan(idKoperasi, bulanBerjalan());
  return rencana;
}

/* ---------------- Seed skenario ---------------- */

const SKENARIO_SIMPANAN = process.env.SKENARIO_SIMPANAN || "kosong";

/**
 * `SKENARIO_SIMPANAN=terisi` mengisi nominal contoh + variasi tunggakan,
 * pelunasan, dan pembayaran di muka untuk menguji UI.
 */
function seedSimpanan() {
  const idKoperasi = 1;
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
 * Unit Usaha — kontrak frontend baru (docs/api/07)
 * ============================================================ */

const stateUnitUsaha = {
  units: [
    { id_unit_usaha: 3, id_koperasi: 1, nama_unit: "Unit Simpan Pinjam", jenis_utama: "SIMPAN_PINJAM", modul_aktif: ["BUKU_KAS", "TIM_PENGELOLA", "PRODUK_SIMPANAN", "PINJAMAN", "ANGSURAN", "PENAGIHAN"], deskripsi: "Layanan simpan pinjam anggota", alamat: "Kantor Pusat", status: "Aktif", saldo_awal: 8000000, updated_at: "2026-11-01T08:00:00+07:00" },
    { id_unit_usaha: 4, id_koperasi: 1, nama_unit: "Unit Toko", jenis_utama: "TOKO_BARANG", modul_aktif: ["BUKU_KAS", "TIM_PENGELOLA", "KATALOG_BARANG", "PEMBELIAN", "PENJUALAN", "INVENTARIS", "HARGA_ANGGOTA"], deskripsi: "Penjualan kebutuhan anggota", alamat: "Jl. Merdeka 10", status: "Aktif", saldo_awal: 10000000, updated_at: "2026-11-02T08:00:00+07:00" },
    { id_unit_usaha: 5, id_koperasi: 1, nama_unit: "Unit Jasa", jenis_utama: "JASA", modul_aktif: ["BUKU_KAS", "TIM_PENGELOLA", "KATALOG_LAYANAN", "BOOKING", "PPOB"], deskripsi: "Layanan jasa koperasi", alamat: null, status: "Aktif", saldo_awal: 6000000, updated_at: "2026-11-03T08:00:00+07:00" },
    { id_unit_usaha: 6, id_koperasi: 1, nama_unit: "Toko Cabang Timur", jenis_utama: "TOKO_BARANG", modul_aktif: ["BUKU_KAS", "TIM_PENGELOLA", "KATALOG_BARANG", "PEMBELIAN", "PENJUALAN", "INVENTARIS"], deskripsi: "Toko kebutuhan harian cabang timur", alamat: "Jl. Timur 8", status: "Aktif", saldo_awal: 5000000, updated_at: "2026-11-04T08:00:00+07:00" },
  ],
  pengelola: [
    { id_pengelola: 7, id_koperasi: 1, nip: "K-0007", nama: "Siti Aminah", posisi_fungsional: "Kepala Unit", role_unit: "ADMINISTRASI_UNIT", id_template: "system:administrasi-unit", status: "Aktif", id_unit_usaha: 5 },
    { id_pengelola: 8, id_koperasi: 1, nip: "K-0008", nama: "Agus Salim", posisi_fungsional: "Staf Operasional", role_unit: "PETUGAS_OPERASIONAL", id_template: "system:petugas-operasional", status: "Aktif", id_unit_usaha: 4 },
    { id_pengelola: 9, id_koperasi: 1, nip: "K-0009", nama: "Rina Wulandari", posisi_fungsional: "Administrasi Unit", role_unit: "ADMINISTRASI_UNIT", id_template: "system:administrasi-unit", status: "Aktif", id_unit_usaha: 4 },
  ],
  categories: [
    { id_kategori: 1, kode: "PENJUALAN", nama: "Penjualan", jenis: "Pemasukan" },
    { id_kategori: 2, kode: "JASA", nama: "Pendapatan Jasa", jenis: "Pemasukan" },
    { id_kategori: 3, kode: "MODAL", nama: "Tambahan Modal", jenis: "Pemasukan" },
    { id_kategori: 4, kode: "OPERASIONAL", nama: "Biaya Operasional", jenis: "Pengeluaran" },
    { id_kategori: 5, kode: "PEMBELIAN", nama: "Pembelian Stok", jenis: "Pengeluaran" },
    { id_kategori: 6, kode: "GAJI", nama: "Gaji Pengelola", jenis: "Pengeluaran" },
  ],
  transactions: [],
  idempotency: new Map(),
  nextUnit: 7,
  nextTransaction: 1,
};

const JENIS_UNIT_USAHA = [
  { kode: "TOKO_BARANG", nama: "Toko / Barang", deskripsi: "Pengadaan, penjualan, dan inventaris barang.", modul_default: ["BUKU_KAS", "TIM_PENGELOLA", "KATALOG_BARANG", "PEMBELIAN", "PENJUALAN", "INVENTARIS", "HARGA_ANGGOTA"], status: "Aktif" },
  { kode: "SIMPAN_PINJAM", nama: "Simpan Pinjam", deskripsi: "Simpanan, pembiayaan, angsuran, dan penagihan.", modul_default: ["BUKU_KAS", "TIM_PENGELOLA", "PRODUK_SIMPANAN", "PINJAMAN", "ANALISIS_PINJAMAN", "ANGSURAN", "PENAGIHAN"], status: "Aktif" },
  { kode: "PEMASARAN", nama: "Pemasaran", deskripsi: "Penerimaan, grading, pengemasan, dan distribusi hasil anggota.", modul_default: ["BUKU_KAS", "TIM_PENGELOLA", "PENERIMAAN_HASIL", "GRADING", "PACKAGING", "OFFTAKER", "DISTRIBUSI_HASIL"], status: "Aktif" },
  { kode: "PRODUKSI_PENGOLAHAN", nama: "Produksi & Pengolahan", deskripsi: "Bahan baku, batch produksi, hasil, dan quality control.", modul_default: ["BUKU_KAS", "TIM_PENGELOLA", "BAHAN_BAKU", "BATCH_PRODUKSI", "HASIL_PRODUKSI", "QUALITY_CONTROL", "ASET_PRODUKSI"], status: "Aktif" },
  { kode: "JASA", nama: "Jasa", deskripsi: "Katalog layanan, booking, penyewaan, PPOB, dan pemeliharaan.", modul_default: ["BUKU_KAS", "TIM_PENGELOLA", "KATALOG_LAYANAN", "BOOKING", "PENYEWAAN_ASET", "PPOB", "PEMELIHARAAN"], status: "Aktif" },
];
// Kode permission identik dengan katalog backend (scripts/09) dan seed
// template sistem (scripts/10): `unit_usaha.*`, `buku_kas.*`, `pemasok.manage`.
const PERMISSION_PENGELOLA = [
  ["unit_usaha.view", "unit_usaha", "Lihat unit usaha"], ["unit_usaha.manage", "unit_usaha", "Kelola unit usaha"],
  ["unit_usaha.transaksi.view", "unit_usaha", "Lihat transaksi unit"], ["unit_usaha.transaksi.create", "unit_usaha", "Catat transaksi unit"], ["unit_usaha.transaksi.reverse", "unit_usaha", "Balikkan transaksi unit"],
  ["unit_usaha.barang.view", "barang", "Lihat barang"], ["unit_usaha.barang.manage", "barang", "Kelola barang"],
  ["unit_usaha.pembelian.view", "pembelian", "Lihat pembelian"], ["unit_usaha.pembelian.create", "pembelian", "Catat pembelian"], ["unit_usaha.pembelian.reverse", "pembelian", "Balikkan pembelian"],
  ["unit_usaha.penjualan.view", "penjualan", "Lihat penjualan"], ["unit_usaha.penjualan.create", "penjualan", "Catat penjualan"], ["unit_usaha.penjualan.reverse", "penjualan", "Balikkan penjualan"],
  ["buku_kas.view", "buku_kas", "Lihat Buku Kas"], ["buku_kas.export", "buku_kas", "Ekspor Buku Kas"],
  ["pemasok.manage", "pemasok", "Kelola pemasok"],
].map(([code, group, label]) => ({ code, resource: code.split(".").slice(0, -1).join("."), action: code.split(".").at(-1), label, description: label, group }));
const PETUGAS_OPERASIONAL = ["unit_usaha.view", "unit_usaha.transaksi.view", "unit_usaha.transaksi.create", "buku_kas.view"];
const ADMINISTRASI_UNIT = ["unit_usaha.view", "unit_usaha.barang.view", "unit_usaha.barang.manage", "unit_usaha.pembelian.view", "pemasok.manage"];
const timestampTemplate = "2026-11-22T00:00:00.000Z";
const stateAccess = {
  templates: [
    { id_template: "system:petugas-operasional", id_koperasi: null, code: "PETUGAS_OPERASIONAL", name: "Petugas Operasional", description: "Pencatatan transaksi harian unit.", source: "SYSTEM", is_editable: false, is_deletable: false, permissions: PETUGAS_OPERASIONAL, created_at: timestampTemplate, updated_at: timestampTemplate },
    { id_template: "system:administrasi-unit", id_koperasi: null, code: "ADMINISTRASI_UNIT", name: "Administrasi Unit", description: "Administrasi unit dan hubungan pemasok.", source: "SYSTEM", is_editable: false, is_deletable: false, permissions: ADMINISTRASI_UNIT, created_at: timestampTemplate, updated_at: timestampTemplate },
  ],
  nextTemplate: 1,
};
const templateFor = (idKoperasi, idTemplate) => stateAccess.templates.find((item) => item.id_template === idTemplate && (item.source === "SYSTEM" || item.id_koperasi === Number(idKoperasi)));
const templateProjection = (template, idKoperasi) => ({ ...template, assigned_manager_count: stateUnitUsaha.pengelola.filter((manager) => manager.id_koperasi === Number(idKoperasi) && manager.id_template === template.id_template).length });
const managerPermissions = (manager) => templateFor(manager.id_koperasi, manager.id_template)?.permissions ?? [];

const stateRetail = {
  products: [
    { id_barang: 1, id_koperasi: 1, id_unit_usaha: 4, kode_barang: "BRG-IND-001", nama_barang: "Indomie Goreng", merek: "Indomie", jenis: "Mi instan", varian: "Goreng", ukuran: "85 gram", satuan: "bungkus", harga_jual_aktif: 3500, stok_saat_ini: 48, nilai_persediaan: 144000, status: "Aktif", updated_at: "2026-11-08T09:00:00+07:00" },
    { id_barang: 2, id_koperasi: 1, id_unit_usaha: 4, kode_barang: "BRG-BRS-001", nama_barang: "Beras Premium", merek: "Koperasi", jenis: "Sembako", varian: null, ukuran: "5 kilogram", satuan: "karung", harga_jual_aktif: 75000, stok_saat_ini: 0, nilai_persediaan: 0, status: "Aktif", updated_at: "2026-11-08T09:00:00+07:00" },
  ],
  suppliers: [
    { id_pemasok: 1, id_koperasi: 1, nama: "Toko Grosir Makmur", alamat: "Bandung", nomor_telepon: "081200000001", status: "Aktif", updated_at: "2026-11-08T09:00:00+07:00" },
  ],
  purchases: [],
  sales: [],
  stockMovements: [],
  cashbook: [],
  idempotency: new Map(),
  nextProduct: 3,
  nextSupplier: 2,
  nextPurchase: 1,
  nextSale: 1,
  nextSaleDetail: 1,
  nextPurchaseDetail: 1,
  nextStockMovement: 1,
  nextCashbook: 1,
};

const actorPengurus = { id_user: 1, nama: "Budi Santoso", peran: "Pengurus" };
const actorPengelola = { id_user: 15, nama: "Siti Aminah", peran: "Pengelola" };
const seedMember = state.anggota.find((x) => x.id_koperasi === 1 && x.status_keanggotaan === "Aktif");
if (seedMember) {
  const customer = { jenis: "Anggota", id_anggota: seedMember.id_anggota, no_anggota: seedMember.no_anggota, nama: namaLengkap(seedMember.individu) };
  const baseSale = { id_koperasi: 1, metode: "Tunai", referensi_eksternal: null, items: [], dicatat_oleh: actorPengurus, created_at: "2026-06-15T09:00:00+07:00", pembalikan: null };
  stateRetail.sales.push(
    { ...baseSale, id_penjualan: 1, id_unit_usaha: 4, no_referensi: "JUAL/2026/0001", unit: { id_unit_usaha: 4, nama_unit: "Unit Toko" }, tanggal_penjualan: "2026-06-15", pelanggan: customer, total_penjualan: 185000, total_hpp: 120000, laba: 65000, status: "Tercatat", baris_buku_kas: { id_baris: 1, debit: 185000, kredit: 0, saldo_setelah: 10185000 } },
    { ...baseSale, id_penjualan: 2, id_unit_usaha: 6, no_referensi: "JUAL/2026/0002", unit: { id_unit_usaha: 6, nama_unit: "Toko Cabang Timur" }, tanggal_penjualan: "2026-08-20", pelanggan: customer, total_penjualan: 95000, total_hpp: 60000, laba: 35000, status: "Tercatat", baris_buku_kas: { id_baris: 2, debit: 95000, kredit: 0, saldo_setelah: 5095000 } },
    { ...baseSale, id_penjualan: 3, id_unit_usaha: 4, no_referensi: "JUAL/2026/0003", unit: { id_unit_usaha: 4, nama_unit: "Unit Toko" }, tanggal_penjualan: "2026-09-01", pelanggan: customer, total_penjualan: 50000, total_hpp: 30000, laba: 20000, status: "Dibalik", pembalikan: { no_referensi: "REV/JUAL/2026/0003", alasan: "Salah input", dibalik_oleh: actorPengurus, dibalik_pada: "2026-09-01T10:00:00+07:00" }, baris_buku_kas: { id_baris: 3, debit: 50000, kredit: 0, saldo_setelah: 10235000 } },
  );
  stateRetail.nextSale = 4;
}
const isPengelolaRequest = (req) => req.headers.authorization === "Bearer pengelola-token";
const isPengawasRequest = (req) => req.headers.authorization === "Bearer pengawas-token";
const assignedUnitForRequest = (req) => isPengelolaRequest(req) ? 4 : null;
const unitById = (idKoperasi, idUnit) => stateUnitUsaha.units.find(
  (u) => u.id_koperasi === Number(idKoperasi) && u.id_unit_usaha === Number(idUnit),
);
const transactionNet = (t) =>
  t.status === "Dibalik" ? 0 : (t.jenis === "Pemasukan" ? t.nominal : -t.nominal);
const unitBalance = (unit) => unit.saldo_awal + stateUnitUsaha.transactions
  .filter((t) => t.id_koperasi === unit.id_koperasi && t.id_unit_usaha === unit.id_unit_usaha)
  .reduce((total, t) => total + transactionNet(t), 0);
const unitProjection = (unit) => {
  const managers = stateUnitUsaha.pengelola.filter(
    (p) => p.id_koperasi === unit.id_koperasi && p.id_unit_usaha === unit.id_unit_usaha && p.status === "Aktif",
  );
  const jenis = JENIS_UNIT_USAHA.find((item) => item.kode === unit.jenis_utama);
  return {
    id_unit_usaha: unit.id_unit_usaha,
    nama_unit: unit.nama_unit,
    jenis_utama: unit.jenis_utama,
    jenis_label: jenis?.nama ?? unit.jenis_utama,
    modul_aktif: unit.modul_aktif,
    deskripsi: unit.deskripsi,
    alamat: unit.alamat,
    status: unit.status,
    saldo_saat_ini: unitBalance(unit),
    jumlah_transaksi: stateUnitUsaha.transactions.filter(
      (t) => t.id_koperasi === unit.id_koperasi && t.id_unit_usaha === unit.id_unit_usaha,
    ).length,
    pengelola: managers.map((manager) => ({
      id_pengelola: manager.id_pengelola, nip: manager.nip, nama: manager.nama,
      posisi_fungsional: manager.posisi_fungsional, role_unit: manager.role_unit,
      id_template: manager.id_template, access_template: templateFor(manager.id_koperasi, manager.id_template),
      permissions_efektif: managerPermissions(manager), status: manager.status,
    })),
    updated_at: unit.updated_at,
  };
};
const retailUnitForRequest = (req, res, idKoperasi, idUnit) => {
  const unit = unitById(idKoperasi, idUnit);
  if (!unit) {
    gagal(res, "UNIT_USAHA_NOT_FOUND", "Unit usaha tidak ditemukan", 404);
    return null;
  }
  if (isPengelolaRequest(req) && unit.id_unit_usaha !== assignedUnitForRequest(req)) {
    gagal(res, "FORBIDDEN", "Anda tidak berwenang mengakses unit usaha ini", 403);
    return null;
  }
  return unit;
};
const productProjection = (product) => ({
  id_barang: product.id_barang,
  kode_barang: product.kode_barang,
  nama_barang: product.nama_barang,
  merek: product.merek,
  jenis: product.jenis,
  varian: product.varian,
  ukuran: product.ukuran,
  satuan: product.satuan,
  harga_jual_aktif: product.harga_jual_aktif,
  stok_saat_ini: product.stok_saat_ini,
  status: product.status,
  updated_at: product.updated_at,
});
const supplierProjection = (supplier) => ({
  id_pemasok: supplier.id_pemasok,
  nama: supplier.nama,
  alamat: supplier.alamat,
  nomor_telepon: supplier.nomor_telepon,
  status: supplier.status,
  unit_usaha: [...new Map(stateRetail.purchases
    .filter((purchase) => purchase.id_koperasi === supplier.id_koperasi && purchase.pemasok.id_pemasok === supplier.id_pemasok)
    .map((purchase) => [purchase.unit.id_unit_usaha, purchase.unit])).values()],
  updated_at: supplier.updated_at,
});
const stockMovementProjection = (movement) => ({
  id_mutasi: movement.id_mutasi,
  barang: movement.barang,
  jenis: movement.jenis,
  jumlah_masuk: movement.jumlah_masuk,
  jumlah_keluar: movement.jumlah_keluar,
  stok_setelah: movement.stok_setelah,
  sumber: movement.sumber,
  created_at: movement.created_at,
});
const normalizeRetailText = (value) => String(value ?? "").trim().replace(/\s+/g, " ");
const invoiceKey = ({ id_koperasi, id_unit_usaha, id_pemasok, nama_pemasok, nomor_faktur }) => {
  const invoice = normalizeRetailText(nomor_faktur).toUpperCase();
  if (!invoice) return null;
  const supplier = id_pemasok === null || id_pemasok === undefined
    ? `nama:${normalizeRetailText(nama_pemasok).toLowerCase()}`
    : `id:${id_pemasok}`;
  return `${id_koperasi}:${id_unit_usaha}:${supplier}:${invoice}`;
};
const cashbookBalance = (idKoperasi, idUnit) => {
  const unit = unitById(idKoperasi, idUnit);
  if (!unit) return 0;
  return unit.saldo_awal + stateRetail.cashbook
    .filter((x) => x.id_koperasi === Number(idKoperasi) && x.id_unit_usaha === Number(idUnit))
    .reduce((sum, x) => sum + x.debit - x.kredit, 0);
};
const appendCashbook = ({ idKoperasi, idUnit, tanggal, keterangan, kategori, debit, kredit, sumber, pelaku, createdAt }) => {
  const row = {
    id_baris: stateRetail.nextCashbook++, id_koperasi: Number(idKoperasi), id_unit_usaha: Number(idUnit),
    tanggal, keterangan, kategori, pelaku, debit, kredit,
    saldo_setelah: cashbookBalance(idKoperasi, idUnit) + debit - kredit,
    sumber, status: "Tercatat", created_at: createdAt ?? new Date().toISOString(),
  };
  stateRetail.cashbook.push(row);
  return row;
};
const cashbookProjection = (row) => ({
  id_baris: row.id_baris,
  tanggal: row.tanggal,
  keterangan: row.keterangan,
  kategori: row.kategori,
  pelaku: row.pelaku,
  debit: row.debit,
  kredit: row.kredit,
  saldo_setelah: row.saldo_setelah,
  sumber: row.sumber,
  status: row.status,
  created_at: row.created_at,
});
const purchaseProjection = (purchase) => ({
  id_pembelian: purchase.id_pembelian,
  no_referensi: purchase.no_referensi,
  unit: purchase.unit,
  tanggal_pembelian: purchase.tanggal_pembelian,
  pemasok: purchase.pemasok,
  nomor_faktur: purchase.nomor_faktur,
  total_pembelian: purchase.total_pembelian,
  status: purchase.status,
  items: purchase.items,
  baris_buku_kas: purchase.baris_buku_kas,
  dicatat_oleh: purchase.dicatat_oleh,
  pembalikan: purchase.pembalikan,
  created_at: purchase.created_at,
});
const saleProjection = (sale) => ({
  id_penjualan: sale.id_penjualan, no_referensi: sale.no_referensi, unit: sale.unit,
  tanggal_penjualan: sale.tanggal_penjualan, metode: sale.metode, pelanggan: sale.pelanggan,
  referensi_eksternal: sale.referensi_eksternal, total_penjualan: sale.total_penjualan,
  total_hpp: sale.total_hpp, laba: sale.laba, status: sale.status, items: sale.items,
  baris_buku_kas: sale.baris_buku_kas, dicatat_oleh: sale.dicatat_oleh,
  pembalikan: sale.pembalikan, created_at: sale.created_at,
});
const seedUnitTransaction = (idUnit, jenis, idKategori, nominal, tanggal, deskripsi) => {
  const id = stateUnitUsaha.nextTransaction++;
  const unit = unitById(1, idUnit);
  const category = stateUnitUsaha.categories.find((k) => k.id_kategori === idKategori);
  stateUnitUsaha.transactions.push({
    id_transaksi: id,
    id_koperasi: 1,
    id_unit_usaha: idUnit,
    no_referensi: `UUT/2026/11/${pad(id, 4)}`,
    unit: { id_unit_usaha: idUnit, nama_unit: unit.nama_unit },
    jenis,
    kategori: { id_kategori: idKategori, nama: category.nama },
    nominal,
    tanggal_transaksi: tanggal,
    metode: "Transfer",
    referensi_eksternal: null,
    deskripsi,
    status: "Tercatat",
    dicatat_oleh: actorPengurus,
    pembalikan: null,
    created_at: `${tanggal}T09:00:00+07:00`,
  });
};

seedUnitTransaction(4, "Pemasukan", 1, 4000000, "2026-11-03", "Penjualan awal bulan");
seedUnitTransaction(4, "Pengeluaran", 5, 1500000, "2026-11-04", "Pembelian stok");
seedUnitTransaction(5, "Pemasukan", 2, 2000000, "2026-11-05", "Pendapatan jasa");

for (const transaction of stateUnitUsaha.transactions) {
  appendCashbook({
    idKoperasi: transaction.id_koperasi,
    idUnit: transaction.id_unit_usaha,
    tanggal: transaction.tanggal_transaksi,
    keterangan: transaction.deskripsi,
    kategori: transaction.kategori.nama,
    debit: transaction.jenis === "Pemasukan" ? transaction.nominal : 0,
    kredit: transaction.jenis === "Pengeluaran" ? transaction.nominal : 0,
    sumber: { jenis: transaction.jenis === "Pemasukan" ? "Penjualan" : "Pembelian", id_transaksi: transaction.id_transaksi, no_referensi: transaction.no_referensi },
    pelaku: transaction.dicatat_oleh,
    createdAt: transaction.created_at,
  });
}

appendCashbook({
  idKoperasi: 1,
  idUnit: 4,
  tanggal: "2026-11-02",
  keterangan: "Setoran simpanan anggota",
  kategori: "Simpanan Anggota",
  debit: 500000,
  kredit: 0,
  sumber: { jenis: "Simpanan", id_transaksi: 1, no_referensi: "SIMP/2026/11/0001" },
  pelaku: actorPengurus,
  createdAt: "2026-11-02T08:00:00+07:00",
});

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

const tampilPengelolaUnit = (p) => ({
  id_karyawan: p.id_pengelola,
  id_pengelola: p.id_pengelola,
  id_individu: p.id_individu ?? null,
  nip: p.nip,
  nama: p.nama,
  posisi_fungsional: p.posisi_fungsional,
  id_unit_kerja: p.id_unit_usaha,
  id_unit_usaha: p.id_unit_usaha,
  nama_unit: unitById(p.id_koperasi, p.id_unit_usaha)?.nama_unit ?? null,
  role_unit: p.role_unit,
  id_template: p.id_template,
  access_template: templateFor(p.id_koperasi, p.id_template),
  permissions_efektif: managerPermissions(p),
  status: p.status,
  tanggal_masuk_kerja: p.tanggal_masuk_kerja ?? null,
  id_anggota: p.id_individu == null
    ? null
    : (anggotaAktifIndividu(p.id_individu)?.id_anggota ?? null),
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
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const rawBody = Buffer.concat(chunks);
  const contentType = String(req.headers["content-type"] ?? "");
  let payload = {};
  if (rawBody.length > 0) {
    if (contentType.toLowerCase().startsWith("multipart/form-data")) {
      // Kontrak produksi R5 mengirim multipart (`jenis` + `file`). Body biner
      // tidak boleh dipaksa menjadi JSON; parser-nya ada di rat-api.mjs.
      payload = { __multipart: rawBody, __contentType: contentType };
    } else {
      try {
        payload = JSON.parse(rawBody.toString("utf8"));
      } catch {
        // Jangan biarkan satu body rusak mematikan seluruh server mock.
        return gagal(res, "INVALID_JSON", "Body bukan JSON yang valid");
      }
    }
  }

  if (p === "/auth/login")
    return json(res, { success: true, data: { access_token: "test-token",
      refresh_token: "test-refresh", user: { id_user: "1", email: "ketua@example.com", status: "Aktif" } } });

  if (p === "/me")
    return json(res, { success: true, data: { id_user: 1, email: "ketua@example.com",
      username: "ketua", nama: "Budi Santoso", status: "Aktif", email_terverifikasi: true,
      // Identitas keanggotaan akun Anggota aktif untuk dashboard anggota (S8).
      id_anggota: 4, id_koperasi: 1 } });

  if (p === "/me/pengurus") return json(res, { success: true, data: dataPengurus() });

  if (p === "/me/pengelola") {
    const manager = stateUnitUsaha.pengelola.find((item) => item.id_pengelola === 8);
    const unit = unitById(manager.id_koperasi, manager.id_unit_usaha);
    const accessTemplate = templateFor(manager.id_koperasi, manager.id_template);
    const jenis = unit ? JENIS_UNIT_USAHA.find((item) => item.kode === unit.jenis_utama) : null;
    return json(res, { success: true, data: {
      id_pengelola: manager.id_pengelola, id_koperasi: manager.id_koperasi,
      nama_koperasi: "Koperasi Sejahtera", status: manager.status,
      unit_usaha: unit ? { id_unit_usaha: unit.id_unit_usaha, nama_unit: unit.nama_unit, jenis_label: jenis?.nama ?? unit.jenis_utama, alamat: unit.alamat, status: unit.status, modul_aktif: unit.modul_aktif } : null,
      access_template: accessTemplate ? { id_template: accessTemplate.id_template, code: accessTemplate.code, name: accessTemplate.name, source: accessTemplate.source } : null,
      permissions: managerPermissions(manager),
    } });
  }

  let m;

  /* ---------------- Pengelola & tambah anggota (USULAN) ---------------- */

  if ((m = p.match(/^\/koperasi\/(\d+)\/pengelola$/)) && req.method === "GET") {
    const idKoperasi = Number(m[1]);
    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    const status = url.searchParams.get("status");
    const idIndividu = url.searchParams.get("id_individu");
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1) || 1);
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") ?? 20) || 20));

    const pengelolaKeanggotaan = state.pengelola.map((item) => ({
      ...tampilPengelola(item),
      id_pengelola: item.id_karyawan,
      id_unit_usaha: item.id_unit_kerja,
      role_unit: null,
      id_template: null,
      access_template: null,
      permissions_efektif: [],
    }));
    const pengelolaUnit = stateUnitUsaha.pengelola
      .filter((item) => item.id_koperasi === idKoperasi)
      .map(tampilPengelolaUnit);
    const hasil = [...pengelolaKeanggotaan, ...pengelolaUnit]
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
    stateUnitUsaha.pengelola.push({
      id_pengelola: baru.id_karyawan,
      id_koperasi: Number(m[1]),
      id_individu: baru.id_individu,
      nip: baru.nip,
      nama: baru.nama,
      posisi_fungsional: baru.posisi_fungsional,
      role_unit: "PETUGAS_OPERASIONAL",
      id_template: "system:petugas-operasional",
      status: baru.status,
      id_unit_usaha: baru.id_unit_kerja,
      tanggal_masuk_kerja: baru.tanggal_masuk_kerja,
    });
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

  /* ---------------- Notifikasi in-app (A3 pada spec integrasi) ---------------- */

  if (p === "/me/notifikasi/jumlah" && req.method === "GET") {
    return json(res, { success: true, data: { belum_dibaca: stateNotifikasi.filter((n) => !n.dibaca_pada).length } });
  }

  if (p === "/me/notifikasi" && req.method === "GET") {
    const belumDibaca = url.searchParams.get("belum_dibaca") === "true";
    const data = stateNotifikasi
      .filter((n) => !belumDibaca || !n.dibaca_pada)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    return json(res, { success: true, data, meta: { page: 1, limit: data.length, total: data.length } });
  }

  if ((m = p.match(/^\/me\/notifikasi\/(\d+)\/dibaca$/)) && req.method === "PATCH") {
    const item = stateNotifikasi.find((n) => n.id_notifikasi === Number(m[1]));
    if (!item) return gagal(res, "NOTIFIKASI_NOT_FOUND", "Notifikasi tidak ditemukan", 404);
    item.dibaca_pada = item.dibaca_pada ?? sekarang();
    return json(res, { success: true, message: "Notifikasi ditandai sudah dibaca" });
  }

  if (p === "/me/notifikasi/dibaca-semua" && req.method === "POST") {
    const waktu = sekarang();
    let ditandai = 0;
    for (const n of stateNotifikasi) if (!n.dibaca_pada) { n.dibaca_pada = waktu; ditandai += 1; }
    return json(res, { success: true, data: { ditandai } });
  }

  if (await handleRatRequest({ req, res, url, payload, json, gagal, cors: CORS })) return;

  /* ---------------- Pengelola access model (docs/api/11) ---------------- */

  if (p === "/permissions/pengelola" && req.method === "GET") {
    return json(res, { success: true, data: PERMISSION_PENGELOLA });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/access-templates$/)) && req.method === "GET") {
    const idKoperasi = Number(m[1]);
    const templates = stateAccess.templates
      .filter((item) => item.source === "SYSTEM" || item.id_koperasi === idKoperasi)
      .sort((a, b) => (a.source === b.source ? a.name.localeCompare(b.name) : a.source === "SYSTEM" ? -1 : 1))
      .map((item) => templateProjection(item, idKoperasi));
    return json(res, { success: true, data: templates });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/access-templates$/)) && req.method === "POST") {
    const idKoperasi = Number(m[1]);
    const name = String(payload.name ?? "").trim();
    const source = payload.duplicate_from ? templateFor(idKoperasi, String(payload.duplicate_from)) : null;
    const permissions = Array.isArray(payload.permissions) && payload.permissions.length ? payload.permissions : source?.permissions;
    if (name.length < 3 || !permissions?.length || permissions.some((code) => !PERMISSION_PENGELOLA.some((item) => item.code === code))) return gagal(res, "VALIDATION_ERROR", "Nama atau hak akses template tidak valid", 400);
    const now = new Date().toISOString();
    const template = { id_template: `custom:${idKoperasi}:${stateAccess.nextTemplate++}`, id_koperasi: idKoperasi, code: `CUSTOM_${Date.now()}`, name, description: payload.description ? String(payload.description).trim() : null, source: "CUSTOM", is_editable: true, is_deletable: true, permissions: [...new Set(permissions)], created_at: now, updated_at: now };
    stateAccess.templates.push(template);
    return json(res, { success: true, data: templateProjection(template, idKoperasi) }, 201);
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/access-templates\/([^/]+)$/)) && req.method === "GET") {
    const template = templateFor(m[1], decodeURIComponent(m[2]));
    if (!template) return gagal(res, "ACCESS_TEMPLATE_NOT_FOUND", "Template tidak ditemukan", 404);
    return json(res, { success: true, data: templateProjection(template, m[1]) });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/access-templates\/([^/]+)$/)) && req.method === "PATCH") {
    const template = templateFor(m[1], decodeURIComponent(m[2]));
    if (!template) return gagal(res, "ACCESS_TEMPLATE_NOT_FOUND", "Template tidak ditemukan", 404);
    if (template.source === "SYSTEM") return gagal(res, "SYSTEM_TEMPLATE_IMMUTABLE", "Template bawaan tidak dapat diubah", 403);
    if (payload.name !== undefined) template.name = String(payload.name).trim();
    if (payload.description !== undefined) template.description = payload.description ? String(payload.description).trim() : null;
    if (payload.permissions !== undefined) {
      if (!Array.isArray(payload.permissions) || payload.permissions.length === 0 || payload.permissions.some((code) => !PERMISSION_PENGELOLA.some((item) => item.code === code))) return gagal(res, "VALIDATION_ERROR", "Hak akses tidak valid", 400);
      template.permissions = [...new Set(payload.permissions)];
    }
    template.updated_at = new Date().toISOString();
    return json(res, { success: true, data: templateProjection(template, m[1]) });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/access-templates\/([^/]+)$/)) && req.method === "DELETE") {
    const template = templateFor(m[1], decodeURIComponent(m[2]));
    if (!template) return gagal(res, "ACCESS_TEMPLATE_NOT_FOUND", "Template tidak ditemukan", 404);
    if (template.source === "SYSTEM") return gagal(res, "SYSTEM_TEMPLATE_IMMUTABLE", "Template bawaan tidak dapat dihapus", 403);
    const count = templateProjection(template, m[1]).assigned_manager_count;
    if (count > 0) return gagal(res, "TEMPLATE_IN_USE", "Template masih digunakan", 409, { assigned_manager_count: count });
    stateAccess.templates = stateAccess.templates.filter((item) => item.id_template !== template.id_template);
    return json(res, { success: true, data: templateProjection(template, m[1]) });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/pengelola\/(\d+)\/access-template$/)) && req.method === "PATCH") {
    const manager = stateUnitUsaha.pengelola.find((item) => item.id_koperasi === Number(m[1]) && item.id_pengelola === Number(m[2]));
    if (!manager) return gagal(res, "PENGELOLA_NOT_FOUND", "Pengelola tidak ditemukan", 404);
    const template = templateFor(m[1], String(payload.id_template ?? ""));
    if (!template) return gagal(res, "ACCESS_TEMPLATE_NOT_FOUND", "Template tidak ditemukan", 404);
    manager.id_template = template.id_template;
    manager.role_unit = template.code;
    return json(res, { success: true, data: templateProjection(template, m[1]) });
  }

  /* ---------------- Unit Usaha (docs/api/07) ---------------- */

  if ((m = p.match(/^\/koperasi\/(\d+)\/jenis-unit-usaha$/)) && req.method === "GET") {
    return json(res, { success: true, data: JENIS_UNIT_USAHA });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/unit-usaha$/)) && req.method === "GET") {
    const idKoperasi = Number(m[1]);
    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    const jenis = url.searchParams.get("jenis");
    const status = url.searchParams.get("status");
    const { page, limit, mulai } = ambilPaginasi(url);
    const units = stateUnitUsaha.units
      .filter((u) => u.id_koperasi === idKoperasi)
      .filter((u) => !q || `${u.nama_unit} ${u.deskripsi ?? ""}`.toLowerCase().includes(q))
      .filter((u) => !jenis || u.jenis_utama === jenis)
      .filter((u) => !status || u.status === status)
      .map(unitProjection);
    return json(res, { success: true, data: units.slice(mulai, mulai + limit), meta: { page, limit, total: units.length } });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/unit-usaha$/)) && req.method === "POST") {
    const idKoperasi = Number(m[1]);
    const nama = String(payload.nama_unit ?? "").trim();
    const legacyJenis = { Toko: "TOKO_BARANG", Keuangan: "SIMPAN_PINJAM", Produksi: "PRODUKSI_PENGOLAHAN", Jasa: "JASA", Pemasaran: "PEMASARAN" };
    const jenisUtama = String(payload.jenis_utama ?? legacyJenis[payload.jenis] ?? "").trim();
    const katalog = JENIS_UNIT_USAHA.find((item) => item.kode === jenisUtama && item.status === "Aktif");
    if (!nama || !katalog) return gagal(res, "VALIDATION_ERROR", "nama_unit dan jenis_utama yang valid wajib diisi");
    if (stateUnitUsaha.units.some((u) => u.id_koperasi === idKoperasi && u.nama_unit.toLowerCase() === nama.toLowerCase()))
      return gagal(res, "UNIT_USAHA_EXISTS", "Nama unit usaha sudah digunakan", 409);
    const now = new Date().toISOString();
    const modulAktif = Array.isArray(payload.modul_aktif) ? payload.modul_aktif : katalog.modul_default;
    if (modulAktif.some((kode) => !katalog.modul_default.includes(kode))) return gagal(res, "VALIDATION_ERROR", "modul_aktif tidak sesuai jenis utama");
    const unit = { id_unit_usaha: stateUnitUsaha.nextUnit++, id_koperasi: idKoperasi, nama_unit: nama, jenis_utama: jenisUtama, modul_aktif: [...modulAktif], deskripsi: payload.deskripsi ? String(payload.deskripsi).trim() : null, alamat: payload.alamat ? String(payload.alamat).trim() : null, status: "Aktif", saldo_awal: 0, updated_at: now };
    stateUnitUsaha.units.push(unit);
    return json(res, { success: true, data: unitProjection(unit) }, 201);
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/pengelola\/(\d+)$/)) && req.method === "PATCH") {
    const manager = stateUnitUsaha.pengelola.find((x) => x.id_koperasi === Number(m[1]) && x.id_pengelola === Number(m[2]));
    if (!manager) return gagal(res, "PENGELOLA_NOT_FOUND", "Pengelola tidak ditemukan", 404);
    if (manager.status !== "Aktif") return gagal(res, "PENGELOLA_NONAKTIF", "Pengelola tidak aktif", 409);
    const idUnit = payload.id_unit_usaha === null ? null : Number(payload.id_unit_usaha);
    if (idUnit !== null) {
      const unit = unitById(m[1], idUnit);
      if (!unit) return gagal(res, "UNIT_USAHA_NOT_FOUND", "Unit usaha tidak ditemukan", 404);
      if (unit.status !== "Aktif") return gagal(res, "UNIT_USAHA_NONAKTIF", "Unit usaha tidak aktif", 409);
    }
    manager.id_unit_usaha = idUnit;
    if (payload.id_template !== undefined) {
      const template = templateFor(m[1], String(payload.id_template));
      if (!template) return gagal(res, "ACCESS_TEMPLATE_NOT_FOUND", "Template tidak ditemukan", 404);
      manager.id_template = template.id_template;
      manager.role_unit = template.code;
    }
    return json(res, { success: true, data: { ...manager, access_template: templateFor(m[1], manager.id_template), permissions_efektif: managerPermissions(manager), nama_unit: unitById(m[1], idUnit)?.nama_unit ?? null } });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/unit-usaha\/kategori-transaksi$/)) && req.method === "GET") {
    const jenis = url.searchParams.get("jenis");
    return json(res, { success: true, data: stateUnitUsaha.categories.filter((k) => !jenis || k.jenis === jenis) });
  }

  /* ---------------- Retail catalog (docs/api/09) ---------------- */

  if ((m = p.match(/^\/koperasi\/(\d+)\/unit-usaha\/(\d+)\/barang$/)) && req.method === "GET") {
    const unit = retailUnitForRequest(req, res, m[1], m[2]);
    if (!unit) return;
    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    const status = url.searchParams.get("status");
    const stok = url.searchParams.get("stok");
    const { page, limit, mulai } = ambilPaginasi(url);
    const products = stateRetail.products
      .filter((x) => x.id_koperasi === unit.id_koperasi && x.id_unit_usaha === unit.id_unit_usaha)
      .filter((x) => !q || `${x.kode_barang} ${x.nama_barang} ${x.merek ?? ""}`.toLowerCase().includes(q))
      .filter((x) => !status || x.status === status)
      .filter((x) => !stok || (stok === "tersedia" && x.stok_saat_ini > 0) || (stok === "habis" && x.stok_saat_ini === 0) || (stok === "menipis" && x.stok_saat_ini > 0 && x.stok_saat_ini <= 10))
      .sort((a, b) => a.nama_barang.localeCompare(b.nama_barang));
    return json(res, { success: true, data: products.slice(mulai, mulai + limit).map(productProjection), meta: { page, limit, total: products.length } });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/unit-usaha\/(\d+)\/barang$/)) && req.method === "POST") {
    const unit = retailUnitForRequest(req, res, m[1], m[2]);
    if (!unit) return;
    if (unit.status !== "Aktif") return gagal(res, "UNIT_USAHA_NONAKTIF", "Unit usaha tidak aktif", 409);
    const code = String(payload.kode_barang ?? "").trim().toUpperCase();
    const name = String(payload.nama_barang ?? "").trim();
    const satuan = String(payload.satuan ?? "").trim();
    const price = payload.harga_jual_aktif === null || payload.harga_jual_aktif === undefined ? null : Number(payload.harga_jual_aktif);
    if (!code || !name || !satuan || (price !== null && (!Number.isSafeInteger(price) || price <= 0)))
      return gagal(res, "VALIDATION_ERROR", "kode_barang, nama_barang, satuan, atau harga jual tidak valid");
    if (stateRetail.products.some((x) => x.id_koperasi === unit.id_koperasi && x.id_unit_usaha === unit.id_unit_usaha && x.kode_barang.toUpperCase() === code))
      return gagal(res, "BARANG_EXISTS", "Kode barang sudah digunakan pada unit ini", 409);
    const now = new Date().toISOString();
    const product = {
      id_barang: stateRetail.nextProduct++, id_koperasi: unit.id_koperasi, id_unit_usaha: unit.id_unit_usaha,
      kode_barang: code, nama_barang: name,
      merek: payload.merek ? String(payload.merek).trim() : null,
      jenis: payload.jenis ? String(payload.jenis).trim() : null,
      varian: payload.varian ? String(payload.varian).trim() : null,
      ukuran: payload.ukuran ? String(payload.ukuran).trim() : null,
      satuan, harga_jual_aktif: price, stok_saat_ini: 0, nilai_persediaan: 0, status: "Aktif", updated_at: now,
    };
    stateRetail.products.push(product);
    return json(res, { success: true, data: productProjection(product) }, 201);
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/unit-usaha\/(\d+)\/barang\/(\d+)$/)) && req.method === "GET") {
    const unit = retailUnitForRequest(req, res, m[1], m[2]);
    if (!unit) return;
    const product = stateRetail.products.find((x) => x.id_koperasi === unit.id_koperasi && x.id_unit_usaha === unit.id_unit_usaha && x.id_barang === Number(m[3]));
    if (!product) return gagal(res, "BARANG_NOT_FOUND", "Barang tidak ditemukan", 404);
    return json(res, { success: true, data: productProjection(product) });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/unit-usaha\/(\d+)\/barang\/(\d+)$/)) && req.method === "PATCH") {
    const unit = retailUnitForRequest(req, res, m[1], m[2]);
    if (!unit) return;
    const product = stateRetail.products.find((x) => x.id_koperasi === unit.id_koperasi && x.id_unit_usaha === unit.id_unit_usaha && x.id_barang === Number(m[3]));
    if (!product) return gagal(res, "BARANG_NOT_FOUND", "Barang tidak ditemukan", 404);
    if (Object.hasOwn(payload, "stok_saat_ini")) return gagal(res, "VALIDATION_ERROR", "Stok hanya dapat berubah melalui transaksi");
    if (payload.kode_barang !== undefined) {
      const code = String(payload.kode_barang).trim().toUpperCase();
      if (!code) return gagal(res, "VALIDATION_ERROR", "kode_barang tidak boleh kosong");
      if (stateRetail.products.some((x) => x.id_koperasi === unit.id_koperasi && x.id_unit_usaha === unit.id_unit_usaha && x.id_barang !== product.id_barang && x.kode_barang.toUpperCase() === code))
        return gagal(res, "BARANG_EXISTS", "Kode barang sudah digunakan pada unit ini", 409);
      product.kode_barang = code;
    }
    for (const field of ["nama_barang", "satuan"]) {
      if (payload[field] !== undefined) {
        const value = String(payload[field]).trim();
        if (!value) return gagal(res, "VALIDATION_ERROR", `${field} tidak boleh kosong`);
        product[field] = value;
      }
    }
    for (const field of ["merek", "jenis", "varian", "ukuran"])
      if (payload[field] !== undefined) product[field] = payload[field] === null ? null : String(payload[field]).trim() || null;
    if (payload.harga_jual_aktif !== undefined) {
      const price = payload.harga_jual_aktif === null ? null : Number(payload.harga_jual_aktif);
      if (price !== null && (!Number.isSafeInteger(price) || price <= 0)) return gagal(res, "VALIDATION_ERROR", "harga_jual_aktif harus integer positif");
      product.harga_jual_aktif = price;
    }
    if (payload.status !== undefined) {
      if (!["Aktif", "Nonaktif"].includes(payload.status)) return gagal(res, "VALIDATION_ERROR", "status tidak dikenal");
      product.status = payload.status;
    }
    product.updated_at = new Date().toISOString();
    return json(res, { success: true, data: productProjection(product) });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/pemasok$/)) && req.method === "GET") {
    const idKoperasi = Number(m[1]);
    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    const status = url.searchParams.get("status");
    const { page, limit, mulai } = ambilPaginasi(url);
    const suppliers = stateRetail.suppliers
      .filter((x) => x.id_koperasi === idKoperasi)
      .filter((x) => !q || `${x.nama} ${x.alamat ?? ""} ${x.nomor_telepon ?? ""}`.toLowerCase().includes(q))
      .filter((x) => !status || x.status === status)
      .sort((a, b) => a.nama.localeCompare(b.nama));
    return json(res, { success: true, data: suppliers.slice(mulai, mulai + limit).map(supplierProjection), meta: { page, limit, total: suppliers.length } });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/pemasok$/)) && req.method === "POST") {
    if (isPengelolaRequest(req)) return gagal(res, "FORBIDDEN", "Master pemasok hanya dapat dikelola Pengurus", 403);
    const idKoperasi = Number(m[1]);
    const name = String(payload.nama ?? "").trim();
    if (!name) return gagal(res, "VALIDATION_ERROR", "nama pemasok wajib diisi");
    if (stateRetail.suppliers.some((x) => x.id_koperasi === idKoperasi && x.nama.toLowerCase() === name.toLowerCase()))
      return gagal(res, "PEMASOK_EXISTS", "Nama pemasok sudah digunakan", 409);
    const supplier = { id_pemasok: stateRetail.nextSupplier++, id_koperasi: idKoperasi, nama: name, alamat: payload.alamat ? String(payload.alamat).trim() : null, nomor_telepon: payload.nomor_telepon ? String(payload.nomor_telepon).trim() : null, status: "Aktif", updated_at: new Date().toISOString() };
    stateRetail.suppliers.push(supplier);
    return json(res, { success: true, data: supplierProjection(supplier) }, 201);
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/pemasok\/(\d+)$/)) && req.method === "PATCH") {
    if (isPengelolaRequest(req)) return gagal(res, "FORBIDDEN", "Master pemasok hanya dapat dikelola Pengurus", 403);
    const supplier = stateRetail.suppliers.find((x) => x.id_koperasi === Number(m[1]) && x.id_pemasok === Number(m[2]));
    if (!supplier) return gagal(res, "PEMASOK_NOT_FOUND", "Pemasok tidak ditemukan", 404);
    if (payload.nama !== undefined) {
      const name = String(payload.nama).trim();
      if (!name) return gagal(res, "VALIDATION_ERROR", "nama pemasok tidak boleh kosong");
      if (stateRetail.suppliers.some((x) => x.id_koperasi === supplier.id_koperasi && x.id_pemasok !== supplier.id_pemasok && x.nama.toLowerCase() === name.toLowerCase()))
        return gagal(res, "PEMASOK_EXISTS", "Nama pemasok sudah digunakan", 409);
      supplier.nama = name;
    }
    for (const field of ["alamat", "nomor_telepon"])
      if (payload[field] !== undefined) supplier[field] = payload[field] === null ? null : String(payload[field]).trim() || null;
    if (payload.status !== undefined) {
      if (!["Aktif", "Nonaktif"].includes(payload.status)) return gagal(res, "VALIDATION_ERROR", "status tidak dikenal");
      supplier.status = payload.status;
    }
    supplier.updated_at = new Date().toISOString();
    return json(res, { success: true, data: supplierProjection(supplier) });
  }

  /* ---------------- Purchase, stock, and cashbook (docs/api/09) ---------------- */

  if ((m = p.match(/^\/koperasi\/(\d+)\/unit-usaha\/(\d+)\/pembelian$/)) && req.method === "GET") {
    const unit = retailUnitForRequest(req, res, m[1], m[2]);
    if (!unit) return;
    const dari = url.searchParams.get("dari");
    const sampai = url.searchParams.get("sampai");
    const supplierId = url.searchParams.get("id_pemasok");
    const status = url.searchParams.get("status");
    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    const { page, limit, mulai } = ambilPaginasi(url);
    const rows = stateRetail.purchases
      .filter((x) => x.id_koperasi === unit.id_koperasi && x.id_unit_usaha === unit.id_unit_usaha)
      .filter((x) => !dari || x.tanggal_pembelian >= dari)
      .filter((x) => !sampai || x.tanggal_pembelian <= sampai)
      .filter((x) => !supplierId || x.pemasok.id_pemasok === Number(supplierId))
      .filter((x) => !status || x.status === status)
      .filter((x) => !q || `${x.no_referensi} ${x.nomor_faktur ?? ""} ${x.pemasok.nama}`.toLowerCase().includes(q))
      .sort((a, b) => b.tanggal_pembelian.localeCompare(a.tanggal_pembelian) || b.id_pembelian - a.id_pembelian);
    return json(res, { success: true, data: rows.slice(mulai, mulai + limit).map(purchaseProjection), meta: { page, limit, total: rows.length } });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/unit-usaha\/(\d+)\/pembelian$/)) && req.method === "POST") {
    const unit = retailUnitForRequest(req, res, m[1], m[2]);
    if (!unit) return;
    if (unit.status !== "Aktif") return gagal(res, "UNIT_USAHA_NONAKTIF", "Unit usaha tidak aktif", 409);
    const key = String(req.headers["idempotency-key"] ?? "").trim();
    if (!key) return gagal(res, "MISSING_IDEMPOTENCY_KEY", "Idempotency-Key wajib diisi");
    const scopedKey = `purchase:${unit.id_koperasi}:${unit.id_unit_usaha}:${key}`;
    const requestHash = hashPayload(payload);
    const existing = stateRetail.idempotency.get(scopedKey);
    if (existing) {
      if (existing.hash !== requestHash) return gagal(res, "IDEMPOTENCY_KEY_REUSED", "Key dipakai dengan payload berbeda", 422);
      return jsonHeader(res, existing.body, existing.status, { "Idempotency-Key": key, "Idempotent-Replayed": "true" });
    }

    const date = String(payload.tanggal_pembelian ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Array.isArray(payload.items) || payload.items.length === 0)
      return gagal(res, "VALIDATION_ERROR", "Tanggal dan minimal satu item pembelian wajib diisi");
    const supplierId = payload.id_pemasok === null || payload.id_pemasok === undefined ? null : Number(payload.id_pemasok);
    const supplier = supplierId === null ? null : stateRetail.suppliers.find((x) => x.id_koperasi === unit.id_koperasi && x.id_pemasok === supplierId);
    if (supplierId !== null && !supplier) return gagal(res, "PEMASOK_NOT_FOUND", "Pemasok tidak ditemukan", 404);
    if (supplier && supplier.status !== "Aktif") return gagal(res, "PEMASOK_NONAKTIF", "Pemasok tidak aktif", 409);
    const supplierName = supplier?.nama ?? normalizeRetailText(payload.nama_pemasok);
    if (!supplierName) return gagal(res, "VALIDATION_ERROR", "Pemasok wajib diisi");
    const invoice = normalizeRetailText(payload.nomor_faktur) || null;
    const duplicateKey = invoiceKey({ id_koperasi: unit.id_koperasi, id_unit_usaha: unit.id_unit_usaha, id_pemasok: supplierId, nama_pemasok: supplierName, nomor_faktur: invoice });
    if (duplicateKey && stateRetail.purchases.some((x) => x.invoice_key === duplicateKey))
      return gagal(res, "DUPLICATE_INVOICE", "Nomor faktur pemasok sudah pernah dicatat", 409);

    const seenProducts = new Set();
    const validatedItems = [];
    let total = 0;
    for (const item of payload.items) {
      const productId = Number(item.id_barang);
      if (seenProducts.has(productId)) return gagal(res, "VALIDATION_ERROR", "Barang yang sama tidak boleh muncul dua kali");
      seenProducts.add(productId);
      const product = stateRetail.products.find((x) => x.id_koperasi === unit.id_koperasi && x.id_unit_usaha === unit.id_unit_usaha && x.id_barang === productId);
      if (!product) return gagal(res, "BARANG_NOT_FOUND", "Barang tidak ditemukan", 404);
      if (product.status !== "Aktif") return gagal(res, "BARANG_NONAKTIF", `${product.nama_barang} tidak aktif`, 409);
      const quantity = Number(item.jumlah);
      const purchasePrice = Number(item.harga_beli_per_unit);
      const sellingPrice = item.harga_jual_baru === null || item.harga_jual_baru === undefined ? null : Number(item.harga_jual_baru);
      if (!Number.isSafeInteger(quantity) || quantity <= 0 || !Number.isSafeInteger(purchasePrice) || purchasePrice <= 0 || (sellingPrice !== null && (!Number.isSafeInteger(sellingPrice) || sellingPrice <= 0)))
        return gagal(res, "VALIDATION_ERROR", "Jumlah dan harga harus integer positif");
      const subtotal = quantity * purchasePrice;
      if (!Number.isSafeInteger(subtotal) || !Number.isSafeInteger(total + subtotal)) return gagal(res, "VALIDATION_ERROR", "Total pembelian melewati batas aman");
      total += subtotal;
      validatedItems.push({ product, quantity, purchasePrice, sellingPrice, subtotal });
    }
    const balance = cashbookBalance(unit.id_koperasi, unit.id_unit_usaha);
    if (balance < total) return gagal(res, "SALDO_BUKU_KAS_TIDAK_CUKUP", "Saldo Buku Kas unit tidak cukup untuk pembelian ini", 409, { saldo_saat_ini: balance, total_pembelian: total, kekurangan: total - balance });

    const now = new Date().toISOString();
    const id = stateRetail.nextPurchase++;
    const reference = `BELI/${date.slice(0, 4)}/${date.slice(5, 7)}/${pad(id, 4)}`;
    const items = validatedItems.map(({ product, quantity, purchasePrice, sellingPrice, subtotal }) => {
      product.stok_saat_ini += quantity;
      product.nilai_persediaan += subtotal;
      if (sellingPrice !== null) product.harga_jual_aktif = sellingPrice;
      product.updated_at = now;
      const detail = { id_detail: stateRetail.nextPurchaseDetail++, barang: { id_barang: product.id_barang, kode_barang: product.kode_barang, nama_barang: product.nama_barang }, jumlah: quantity, harga_beli_per_unit: purchasePrice, harga_jual_ditetapkan: sellingPrice, subtotal };
      stateRetail.stockMovements.push({ id_mutasi: stateRetail.nextStockMovement++, id_koperasi: unit.id_koperasi, id_unit_usaha: unit.id_unit_usaha, id_barang: product.id_barang, barang: detail.barang, jenis: "Pembelian", jumlah_masuk: quantity, jumlah_keluar: 0, stok_setelah: product.stok_saat_ini, sumber: { jenis: "Pembelian", id_transaksi: id, no_referensi: reference }, created_at: now });
      return detail;
    });
    const genericId = stateUnitUsaha.nextTransaction++;
    const genericTransaction = { id_transaksi: genericId, id_koperasi: unit.id_koperasi, id_unit_usaha: unit.id_unit_usaha, no_referensi: reference, unit: { id_unit_usaha: unit.id_unit_usaha, nama_unit: unit.nama_unit }, jenis: "Pengeluaran", kategori: { id_kategori: 5, nama: "Pembelian Stok" }, nominal: total, tanggal_transaksi: date, metode: "Transfer", referensi_eksternal: invoice, deskripsi: `Pembelian stok dari ${supplierName}`, status: "Tercatat", dicatat_oleh: isPengelolaRequest(req) ? actorPengelola : actorPengurus, pembalikan: null, created_at: now };
    stateUnitUsaha.transactions.push(genericTransaction);
    const cashRow = appendCashbook({ idKoperasi: unit.id_koperasi, idUnit: unit.id_unit_usaha, tanggal: date, keterangan: `Pembelian stok${invoice ? ` ${invoice}` : ""}`, kategori: "Pembelian Stok Unit Usaha", debit: 0, kredit: total, sumber: { jenis: "Pembelian", id_transaksi: id, no_referensi: reference }, pelaku: genericTransaction.dicatat_oleh, createdAt: now });
    const purchase = { id_pembelian: id, id_koperasi: unit.id_koperasi, id_unit_usaha: unit.id_unit_usaha, no_referensi: reference, unit: { id_unit_usaha: unit.id_unit_usaha, nama_unit: unit.nama_unit }, tanggal_pembelian: date, pemasok: { id_pemasok: supplierId, nama: supplierName }, nomor_faktur: invoice, invoice_key: duplicateKey, total_pembelian: total, status: "Tercatat", items, baris_buku_kas: { id_baris: cashRow.id_baris, debit: cashRow.debit, kredit: cashRow.kredit, saldo_setelah: cashRow.saldo_setelah }, dicatat_oleh: genericTransaction.dicatat_oleh, pembalikan: null, generic_transaction_id: genericId, audit: { aksi: "CREATE", dicatat_pada: now }, created_at: now };
    stateRetail.purchases.push(purchase);
    unit.updated_at = now;
    const response = { success: true, data: purchaseProjection(purchase) };
    stateRetail.idempotency.set(scopedKey, { hash: requestHash, body: response, status: 201 });
    return jsonHeader(res, response, 201, { "Idempotency-Key": key });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/unit-usaha\/(\d+)\/pembelian\/(\d+)\/reversal$/)) && req.method === "POST") {
    if (isPengelolaRequest(req)) return gagal(res, "FORBIDDEN", "Pembalikan pembelian hanya untuk Pengurus", 403);
    const unit = retailUnitForRequest(req, res, m[1], m[2]);
    if (!unit) return;
    const key = String(req.headers["idempotency-key"] ?? "").trim();
    if (!key) return gagal(res, "MISSING_IDEMPOTENCY_KEY", "Idempotency-Key wajib diisi");
    const scopedKey = `purchase-reversal:${unit.id_koperasi}:${unit.id_unit_usaha}:${key}`;
    const requestHash = hashPayload(payload);
    const existing = stateRetail.idempotency.get(scopedKey);
    if (existing) {
      if (existing.hash !== requestHash) return gagal(res, "IDEMPOTENCY_KEY_REUSED", "Key dipakai dengan payload berbeda", 422);
      return jsonHeader(res, existing.body, existing.status, { "Idempotency-Key": key, "Idempotent-Replayed": "true" });
    }
    const purchase = stateRetail.purchases.find((x) => x.id_koperasi === unit.id_koperasi && x.id_unit_usaha === unit.id_unit_usaha && x.id_pembelian === Number(m[3]));
    if (!purchase) return gagal(res, "PEMBELIAN_NOT_FOUND", "Pembelian tidak ditemukan", 404);
    if (purchase.status === "Dibalik") return gagal(res, "PEMBELIAN_ALREADY_REVERSED", "Pembelian sudah dibalik", 409);
    const reason = normalizeRetailText(payload.alasan);
    if (!reason) return gagal(res, "VALIDATION_ERROR", "alasan wajib diisi");
    const productPairs = purchase.items.map((item) => ({ item, product: stateRetail.products.find((x) => x.id_koperasi === unit.id_koperasi && x.id_unit_usaha === unit.id_unit_usaha && x.id_barang === item.barang.id_barang) }));
    const insufficient = productPairs.filter(({ item, product }) => !product || product.stok_saat_ini < item.jumlah);
    if (insufficient.length > 0) return gagal(res, "STOK_TIDAK_CUKUP_UNTUK_REVERSAL", "Stok tidak cukup untuk membalik pembelian", 409, { items: insufficient.map(({ item, product }) => ({ id_barang: item.barang.id_barang, nama_barang: item.barang.nama_barang, diperlukan: item.jumlah, tersedia: product?.stok_saat_ini ?? 0 })) });
    const now = new Date().toISOString();
    for (const { item, product } of productPairs) {
      product.stok_saat_ini -= item.jumlah;
      product.nilai_persediaan -= item.subtotal;
      product.updated_at = now;
      stateRetail.stockMovements.push({ id_mutasi: stateRetail.nextStockMovement++, id_koperasi: unit.id_koperasi, id_unit_usaha: unit.id_unit_usaha, id_barang: product.id_barang, barang: item.barang, jenis: "Pembalikan Pembelian", jumlah_masuk: 0, jumlah_keluar: item.jumlah, stok_setelah: product.stok_saat_ini, sumber: { jenis: "Pembalikan", id_transaksi: purchase.id_pembelian, no_referensi: `REV/${purchase.no_referensi}`, id_transaksi_asal: purchase.id_pembelian, no_referensi_asal: purchase.no_referensi }, created_at: now });
    }
    const genericTransaction = stateUnitUsaha.transactions.find((x) => x.id_transaksi === purchase.generic_transaction_id);
    if (genericTransaction) {
      genericTransaction.status = "Dibalik";
      genericTransaction.pembalikan = { no_referensi: `REV/${purchase.no_referensi}`, alasan: reason, dibalik_oleh: actorPengurus, dibalik_pada: now };
    }
    const originalCashRow = stateRetail.cashbook.find((x) => x.id_baris === purchase.baris_buku_kas.id_baris);
    if (originalCashRow) originalCashRow.status = "Dibalik";
    appendCashbook({ idKoperasi: unit.id_koperasi, idUnit: unit.id_unit_usaha, tanggal: now.slice(0, 10), keterangan: `Pembalikan ${purchase.no_referensi}`, kategori: "Pembalikan Pembelian Stok", debit: purchase.total_pembelian, kredit: 0, sumber: { jenis: "Pembalikan", id_transaksi: purchase.id_pembelian, no_referensi: `REV/${purchase.no_referensi}`, id_transaksi_asal: purchase.id_pembelian, no_referensi_asal: purchase.no_referensi, alasan: reason, dibalik_oleh: actorPengurus, dibalik_pada: now }, pelaku: actorPengurus, createdAt: now });
    purchase.status = "Dibalik";
    purchase.pembalikan = { no_referensi: `REV/${purchase.no_referensi}`, alasan: reason, dibalik_oleh: actorPengurus, dibalik_pada: now };
    unit.updated_at = now;
    const response = { success: true, data: purchaseProjection(purchase) };
    stateRetail.idempotency.set(scopedKey, { hash: requestHash, body: response, status: 200 });
    return jsonHeader(res, response, 200, { "Idempotency-Key": key });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/unit-usaha\/(\d+)\/pembelian\/(\d+)$/)) && req.method === "GET") {
    const unit = retailUnitForRequest(req, res, m[1], m[2]);
    if (!unit) return;
    const purchase = stateRetail.purchases.find((x) => x.id_koperasi === unit.id_koperasi && x.id_unit_usaha === unit.id_unit_usaha && x.id_pembelian === Number(m[3]));
    if (!purchase) return gagal(res, "PEMBELIAN_NOT_FOUND", "Pembelian tidak ditemukan", 404);
    return json(res, { success: true, data: purchaseProjection(purchase) });
  }

  /* ---------------- Sales, moving-average HPP, and reversal ---------------- */

  if ((m = p.match(/^\/koperasi\/(\d+)\/unit-usaha\/(\d+)\/penjualan$/)) && req.method === "GET") {
    const unit = retailUnitForRequest(req, res, m[1], m[2]);
    if (!unit) return;
    const dari = url.searchParams.get("dari");
    const sampai = url.searchParams.get("sampai");
    const status = url.searchParams.get("status");
    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    const { page, limit, mulai } = ambilPaginasi(url);
    const rows = stateRetail.sales.filter((x) => x.id_koperasi === unit.id_koperasi && x.id_unit_usaha === unit.id_unit_usaha)
      .filter((x) => !dari || x.tanggal_penjualan >= dari).filter((x) => !sampai || x.tanggal_penjualan <= sampai)
      .filter((x) => !status || x.status === status)
      .filter((x) => !q || `${x.no_referensi} ${x.referensi_eksternal ?? ""}`.toLowerCase().includes(q))
      .sort((a, b) => b.tanggal_penjualan.localeCompare(a.tanggal_penjualan) || b.id_penjualan - a.id_penjualan);
    return json(res, { success: true, data: rows.slice(mulai, mulai + limit).map(saleProjection), meta: { page, limit, total: rows.length } });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/unit-usaha\/(\d+)\/penjualan$/)) && req.method === "POST") {
    const unit = retailUnitForRequest(req, res, m[1], m[2]);
    if (!unit) return;
    if (unit.status !== "Aktif") return gagal(res, "UNIT_USAHA_NONAKTIF", "Unit usaha tidak aktif", 409);
    const key = String(req.headers["idempotency-key"] ?? "").trim();
    if (!key) return gagal(res, "MISSING_IDEMPOTENCY_KEY", "Idempotency-Key wajib diisi");
    const scopedKey = `sale:${unit.id_koperasi}:${unit.id_unit_usaha}:${key}`;
    const requestHash = hashPayload(payload);
    const existing = stateRetail.idempotency.get(scopedKey);
    if (existing) {
      if (existing.hash !== requestHash) return gagal(res, "IDEMPOTENCY_KEY_REUSED", "Key dipakai dengan payload berbeda", 422);
      return jsonHeader(res, existing.body, existing.status, { "Idempotency-Key": key, "Idempotent-Replayed": "true" });
    }
    const date = String(payload.tanggal_penjualan ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !["Tunai", "Transfer"].includes(payload.metode) || !Array.isArray(payload.items) || payload.items.length === 0)
      return gagal(res, "VALIDATION_ERROR", "Tanggal, metode, dan minimal satu item penjualan wajib diisi");
    const customerType = payload.jenis_pelanggan === "Anggota" ? "Anggota" : "Umum";
    const member = customerType === "Anggota"
      ? state.anggota.find((x) => x.id_koperasi === unit.id_koperasi && x.id_anggota === Number(payload.id_anggota) && x.status_keanggotaan === "Aktif")
      : null;
    if (customerType === "Anggota" && !member) return gagal(res, "ANGGOTA_NOT_ACTIVE", "Pilih anggota koperasi yang aktif", 400);
    const customer = member ? {
      jenis: "Anggota", id_anggota: member.id_anggota, no_anggota: member.no_anggota,
      nama: [member.individu.nama_depan, member.individu.nama_belakang].filter(Boolean).join(" "),
    } : { jenis: "Umum", id_anggota: null, no_anggota: null, nama: null };
    const seen = new Set();
    const validated = [];
    let totalSale = 0;
    let totalHpp = 0;
    for (const item of payload.items) {
      const productId = Number(item.id_barang);
      if (seen.has(productId)) return gagal(res, "VALIDATION_ERROR", "Barang yang sama tidak boleh muncul dua kali");
      seen.add(productId);
      const product = stateRetail.products.find((x) => x.id_koperasi === unit.id_koperasi && x.id_unit_usaha === unit.id_unit_usaha && x.id_barang === productId);
      if (!product) return gagal(res, "BARANG_NOT_FOUND", "Barang tidak ditemukan", 404);
      if (product.status !== "Aktif") return gagal(res, "BARANG_NONAKTIF", `${product.nama_barang} tidak aktif`, 409);
      const quantity = Number(item.jumlah);
      const sellingPrice = item.harga_jual_per_unit === undefined ? product.harga_jual_aktif : Number(item.harga_jual_per_unit);
      if (!Number.isSafeInteger(quantity) || quantity <= 0 || !Number.isSafeInteger(sellingPrice) || sellingPrice <= 0)
        return gagal(res, "VALIDATION_ERROR", "Jumlah dan harga jual harus integer positif");
      if (product.stok_saat_ini < quantity)
        return gagal(res, "STOK_TIDAK_CUKUP", "Stok barang tidak cukup", 409, { items: [{ id_barang: product.id_barang, nama_barang: product.nama_barang, diperlukan: quantity, tersedia: product.stok_saat_ini }] });
      const hppPerUnit = product.stok_saat_ini === 0 ? 0 : Math.round(product.nilai_persediaan / product.stok_saat_ini);
      const subtotal = quantity * sellingPrice;
      const itemHpp = quantity * hppPerUnit;
      if (![subtotal, itemHpp, totalSale + subtotal, totalHpp + itemHpp].every(Number.isSafeInteger)) return gagal(res, "VALIDATION_ERROR", "Nilai penjualan melewati batas aman");
      totalSale += subtotal; totalHpp += itemHpp;
      validated.push({ product, quantity, sellingPrice, subtotal, hppPerUnit, itemHpp });
    }
    const now = new Date().toISOString();
    const id = stateRetail.nextSale++;
    const reference = `JUAL/${date.slice(0, 4)}/${date.slice(5, 7)}/${pad(id, 4)}`;
    const items = validated.map(({ product, quantity, sellingPrice, subtotal, hppPerUnit, itemHpp }) => {
      product.stok_saat_ini -= quantity; product.nilai_persediaan -= itemHpp; product.updated_at = now;
      const detail = { id_detail: stateRetail.nextSaleDetail++, barang: { id_barang: product.id_barang, kode_barang: product.kode_barang, nama_barang: product.nama_barang }, jumlah: quantity, harga_jual_per_unit: sellingPrice, subtotal, hpp_per_unit: hppPerUnit, total_hpp: itemHpp, laba: subtotal - itemHpp };
      stateRetail.stockMovements.push({ id_mutasi: stateRetail.nextStockMovement++, id_koperasi: unit.id_koperasi, id_unit_usaha: unit.id_unit_usaha, id_barang: product.id_barang, barang: detail.barang, jenis: "Penjualan", jumlah_masuk: 0, jumlah_keluar: quantity, stok_setelah: product.stok_saat_ini, sumber: { jenis: "Penjualan", id_transaksi: id, no_referensi: reference }, created_at: now });
      return detail;
    });
    const actor = isPengelolaRequest(req) ? actorPengelola : actorPengurus;
    const cashRow = appendCashbook({ idKoperasi: unit.id_koperasi, idUnit: unit.id_unit_usaha, tanggal: date, keterangan: `Penjualan ${reference}`, kategori: "Penjualan Unit Usaha", debit: totalSale, kredit: 0, sumber: { jenis: "Penjualan", id_transaksi: id, no_referensi: reference }, pelaku: actor, createdAt: now });
    const sale = { id_penjualan: id, id_koperasi: unit.id_koperasi, id_unit_usaha: unit.id_unit_usaha, no_referensi: reference, unit: { id_unit_usaha: unit.id_unit_usaha, nama_unit: unit.nama_unit }, tanggal_penjualan: date, metode: payload.metode, pelanggan: customer, referensi_eksternal: normalizeRetailText(payload.referensi_eksternal) || null, total_penjualan: totalSale, total_hpp: totalHpp, laba: totalSale - totalHpp, status: "Tercatat", items, baris_buku_kas: { id_baris: cashRow.id_baris, debit: cashRow.debit, kredit: cashRow.kredit, saldo_setelah: cashRow.saldo_setelah }, dicatat_oleh: actor, pembalikan: null, created_at: now };
    stateRetail.sales.push(sale);
    const response = { success: true, data: saleProjection(sale) };
    stateRetail.idempotency.set(scopedKey, { hash: requestHash, body: response, status: 201 });
    return jsonHeader(res, response, 201, { "Idempotency-Key": key });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/unit-usaha\/(\d+)\/penjualan\/(\d+)\/reversal$/)) && req.method === "POST") {
    if (isPengelolaRequest(req)) return gagal(res, "FORBIDDEN", "Pembalikan penjualan hanya untuk Pengurus", 403);
    const unit = retailUnitForRequest(req, res, m[1], m[2]);
    if (!unit) return;
    const key = String(req.headers["idempotency-key"] ?? "").trim();
    if (!key) return gagal(res, "MISSING_IDEMPOTENCY_KEY", "Idempotency-Key wajib diisi");
    const scopedKey = `sale-reversal:${unit.id_koperasi}:${unit.id_unit_usaha}:${key}`;
    const requestHash = hashPayload(payload);
    const existing = stateRetail.idempotency.get(scopedKey);
    if (existing) {
      if (existing.hash !== requestHash) return gagal(res, "IDEMPOTENCY_KEY_REUSED", "Key dipakai dengan payload berbeda", 422);
      return jsonHeader(res, existing.body, existing.status, { "Idempotency-Key": key, "Idempotent-Replayed": "true" });
    }
    const sale = stateRetail.sales.find((x) => x.id_koperasi === unit.id_koperasi && x.id_unit_usaha === unit.id_unit_usaha && x.id_penjualan === Number(m[3]));
    if (!sale) return gagal(res, "PENJUALAN_NOT_FOUND", "Penjualan tidak ditemukan", 404);
    if (sale.status === "Dibalik") return gagal(res, "PENJUALAN_ALREADY_REVERSED", "Penjualan sudah dibalik", 409);
    const reason = normalizeRetailText(payload.alasan);
    if (!reason) return gagal(res, "VALIDATION_ERROR", "alasan wajib diisi");
    const now = new Date().toISOString();
    for (const item of sale.items) {
      const product = stateRetail.products.find((x) => x.id_barang === item.barang.id_barang && x.id_unit_usaha === unit.id_unit_usaha);
      product.stok_saat_ini += item.jumlah; product.nilai_persediaan += item.total_hpp; product.updated_at = now;
      stateRetail.stockMovements.push({ id_mutasi: stateRetail.nextStockMovement++, id_koperasi: unit.id_koperasi, id_unit_usaha: unit.id_unit_usaha, id_barang: product.id_barang, barang: item.barang, jenis: "Pembalikan Penjualan", jumlah_masuk: item.jumlah, jumlah_keluar: 0, stok_setelah: product.stok_saat_ini, sumber: { jenis: "Pembalikan", id_transaksi: sale.id_penjualan, no_referensi: `REV/${sale.no_referensi}`, id_transaksi_asal: sale.id_penjualan, no_referensi_asal: sale.no_referensi }, created_at: now });
    }
    const originalCash = stateRetail.cashbook.find((x) => x.id_baris === sale.baris_buku_kas.id_baris);
    if (originalCash) originalCash.status = "Dibalik";
    appendCashbook({ idKoperasi: unit.id_koperasi, idUnit: unit.id_unit_usaha, tanggal: now.slice(0, 10), keterangan: `Pembalikan ${sale.no_referensi}`, kategori: "Pembalikan Penjualan", debit: 0, kredit: sale.total_penjualan, sumber: { jenis: "Pembalikan", id_transaksi: sale.id_penjualan, no_referensi: `REV/${sale.no_referensi}`, id_transaksi_asal: sale.id_penjualan, no_referensi_asal: sale.no_referensi, alasan: reason, dibalik_oleh: actorPengurus, dibalik_pada: now }, pelaku: actorPengurus, createdAt: now });
    sale.status = "Dibalik"; sale.pembalikan = { no_referensi: `REV/${sale.no_referensi}`, alasan: reason, dibalik_oleh: actorPengurus, dibalik_pada: now };
    const response = { success: true, data: saleProjection(sale) };
    stateRetail.idempotency.set(scopedKey, { hash: requestHash, body: response, status: 200 });
    return jsonHeader(res, response, 200, { "Idempotency-Key": key });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/unit-usaha\/(\d+)\/penjualan\/(\d+)$/)) && req.method === "GET") {
    const unit = retailUnitForRequest(req, res, m[1], m[2]);
    if (!unit) return;
    const sale = stateRetail.sales.find((x) => x.id_koperasi === unit.id_koperasi && x.id_unit_usaha === unit.id_unit_usaha && x.id_penjualan === Number(m[3]));
    if (!sale) return gagal(res, "PENJUALAN_NOT_FOUND", "Penjualan tidak ditemukan", 404);
    return json(res, { success: true, data: saleProjection(sale) });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/unit-usaha\/(\d+)\/stok$/)) && req.method === "GET") {
    const unit = retailUnitForRequest(req, res, m[1], m[2]);
    if (!unit) return;
    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    const status = url.searchParams.get("status");
    const { page, limit, mulai } = ambilPaginasi(url);
    const rows = stateRetail.products
      .filter((x) => x.id_koperasi === unit.id_koperasi && x.id_unit_usaha === unit.id_unit_usaha)
      .filter((x) => !q || `${x.kode_barang} ${x.nama_barang}`.toLowerCase().includes(q))
      .filter((x) => !status || (status === "tersedia" && x.stok_saat_ini > 0) || (status === "habis" && x.stok_saat_ini === 0) || (status === "menipis" && x.stok_saat_ini > 0 && x.stok_saat_ini <= 10))
      .map(productProjection);
    return json(res, { success: true, data: rows.slice(mulai, mulai + limit), meta: { page, limit, total: rows.length } });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/unit-usaha\/(\d+)\/stok\/mutasi$/)) && req.method === "GET") {
    const unit = retailUnitForRequest(req, res, m[1], m[2]);
    if (!unit) return;
    const productId = url.searchParams.get("id_barang");
    const jenis = url.searchParams.get("jenis");
    const dari = url.searchParams.get("dari");
    const sampai = url.searchParams.get("sampai");
    const { page, limit, mulai } = ambilPaginasi(url);
    const rows = stateRetail.stockMovements
      .filter((x) => x.id_koperasi === unit.id_koperasi && x.id_unit_usaha === unit.id_unit_usaha)
      .filter((x) => !productId || x.id_barang === Number(productId))
      .filter((x) => !jenis || x.jenis === jenis)
      .filter((x) => !dari || x.created_at.slice(0, 10) >= dari)
      .filter((x) => !sampai || x.created_at.slice(0, 10) <= sampai)
      .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id_mutasi - a.id_mutasi)
      .map(stockMovementProjection);
    return json(res, { success: true, data: rows.slice(mulai, mulai + limit), meta: { page, limit, total: rows.length } });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/buku-kas\/ringkasan$/)) && req.method === "GET") {
    const idKoperasi = Number(m[1]);
    const idUnit = Number(url.searchParams.get("id_unit_usaha"));
    if (!Number.isInteger(idUnit) || idUnit <= 0) return gagal(res, "VALIDATION_ERROR", "id_unit_usaha wajib diisi");
    if (!retailUnitForRequest(req, res, idKoperasi, idUnit)) return;
    const dari = url.searchParams.get("dari");
    const sampai = url.searchParams.get("sampai");
    const rows = stateRetail.cashbook.filter((x) => x.id_koperasi === idKoperasi && x.id_unit_usaha === idUnit).filter((x) => !dari || x.tanggal >= dari).filter((x) => !sampai || x.tanggal <= sampai);
    const totalDebit = rows.reduce((sum, x) => sum + x.debit, 0);
    const totalCredit = rows.reduce((sum, x) => sum + x.kredit, 0);
    const unit = unitById(idKoperasi, idUnit);
    return json(res, { success: true, data: { as_of: `${url.searchParams.get("as_of") ?? new Date().toISOString().slice(0, 10)}T23:59:59+07:00`, saldo_awal: unit.saldo_awal, total_debit: totalDebit, total_kredit: totalCredit, saldo_sekarang: unit.saldo_awal + totalDebit - totalCredit, versi_perhitungan: "buku-kas-v1" } });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/buku-kas$/)) && req.method === "GET") {
    const idKoperasi = Number(m[1]);
    const idUnitParam = url.searchParams.get("id_unit_usaha");
    const idUnit = idUnitParam ? Number(idUnitParam) : null;
    if (isPengelolaRequest(req) && idUnit !== assignedUnitForRequest(req)) return gagal(res, "FORBIDDEN", "Anda tidak berwenang mengakses Buku Kas ini", 403);
    const dari = url.searchParams.get("dari");
    const sampai = url.searchParams.get("sampai");
    const kategori = url.searchParams.get("kategori");
    const sisi = url.searchParams.get("sisi");
    const actorId = url.searchParams.get("id_pelaku");
    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    const { page, limit, mulai } = ambilPaginasi(url);
    const rows = stateRetail.cashbook.filter((x) => x.id_koperasi === idKoperasi)
      .filter((x) => idUnit === null || x.id_unit_usaha === idUnit)
      .filter((x) => !dari || x.tanggal >= dari).filter((x) => !sampai || x.tanggal <= sampai)
      .filter((x) => !kategori || x.kategori === kategori)
      .filter((x) => !sisi || (sisi === "Debit" ? x.debit > 0 : x.kredit > 0))
      .filter((x) => !actorId || x.pelaku.id_user === Number(actorId))
      .filter((x) => !q || `${x.keterangan} ${x.sumber.no_referensi}`.toLowerCase().includes(q))
      .sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.created_at.localeCompare(b.created_at) || a.id_baris - b.id_baris);
    return json(res, { success: true, data: rows.slice(mulai, mulai + limit).map(cashbookProjection), meta: { page, limit, total: rows.length }, access: isPengawasRequest(req) ? { read_only: true, can_export: false, watermark: "PENGAWAS • READ ONLY" } : { read_only: false, can_export: true, watermark: null } });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/buku-kas\/pelaku$/)) && req.method === "GET") {
    const idKoperasi = Number(m[1]);
    const idUnit = url.searchParams.get("id_unit_usaha");
    const rows = stateRetail.cashbook.filter((row) => row.id_koperasi === idKoperasi && (!idUnit || row.id_unit_usaha === Number(idUnit)));
    const actors = [...new Map(rows.map((row) => [row.pelaku.id_user, row.pelaku])).values()].sort((a, b) => a.nama.localeCompare(b.nama));
    return json(res, { success: true, data: actors });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/buku-kas\/(\d+)$/)) && req.method === "GET") {
    const row = stateRetail.cashbook.find((x) => x.id_koperasi === Number(m[1]) && x.id_baris === Number(m[2]));
    if (!row) return gagal(res, "BUKU_KAS_NOT_FOUND", "Baris Buku Kas tidak ditemukan", 404);
    if (isPengelolaRequest(req) && row.id_unit_usaha !== assignedUnitForRequest(req)) return gagal(res, "FORBIDDEN", "Anda tidak berwenang mengakses Buku Kas ini", 403);
    return json(res, { success: true, data: cashbookProjection(row) });
  }

  const listUnitTransactions = (req, res, idKoperasi, idUnit = null) => {
    if (isPengelolaRequest(req) && Number(idUnit) !== assignedUnitForRequest(req))
      return gagal(res, "FORBIDDEN", "Anda tidak berwenang mengakses unit usaha ini", 403);
    const jenis = url.searchParams.get("jenis");
    const kategori = url.searchParams.get("id_kategori");
    const dari = url.searchParams.get("dari");
    const sampai = url.searchParams.get("sampai");
    const q = (url.searchParams.get("q") ?? "").toLowerCase();
    const { page, limit, mulai } = ambilPaginasi(url);
    const rows = stateUnitUsaha.transactions
      .filter((t) => t.id_koperasi === Number(idKoperasi))
      .filter((t) => idUnit === null || t.id_unit_usaha === Number(idUnit))
      .filter((t) => !jenis || t.jenis === jenis)
      .filter((t) => !kategori || t.kategori.id_kategori === Number(kategori))
      .filter((t) => !dari || t.tanggal_transaksi >= dari)
      .filter((t) => !sampai || t.tanggal_transaksi <= sampai)
      .filter((t) => !q || `${t.no_referensi} ${t.deskripsi}`.toLowerCase().includes(q))
      .sort((a, b) => b.tanggal_transaksi.localeCompare(a.tanggal_transaksi) || b.id_transaksi - a.id_transaksi);
    return json(res, { success: true, data: rows.slice(mulai, mulai + limit), meta: { page, limit, total: rows.length } });
  };

  if ((m = p.match(/^\/koperasi\/(\d+)\/unit-usaha\/transaksi$/)) && req.method === "GET") {
    if (isPengelolaRequest(req)) return gagal(res, "FORBIDDEN", "Ledger lintas unit hanya untuk Pengurus", 403);
    return listUnitTransactions(req, res, m[1]);
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/unit-usaha\/(\d+)\/transaksi$/)) && req.method === "GET")
    return listUnitTransactions(req, res, m[1], m[2]);

  if ((m = p.match(/^\/koperasi\/(\d+)\/unit-usaha\/(\d+)\/transaksi$/)) && req.method === "POST") {
    const idKoperasi = Number(m[1]);
    const idUnit = Number(m[2]);
    if (isPengelolaRequest(req) && idUnit !== assignedUnitForRequest(req))
      return gagal(res, "FORBIDDEN", "Anda tidak berwenang mengakses unit usaha ini", 403);
    const unit = unitById(idKoperasi, idUnit);
    if (!unit) return gagal(res, "UNIT_USAHA_NOT_FOUND", "Unit usaha tidak ditemukan", 404);
    if (unit.status !== "Aktif") return gagal(res, "UNIT_USAHA_NONAKTIF", "Unit usaha tidak aktif", 409);
    const key = String(req.headers["idempotency-key"] ?? "").trim();
    if (!key) return gagal(res, "MISSING_IDEMPOTENCY_KEY", "Idempotency-Key wajib diisi");
    const requestHash = hashPayload(payload);
    const existing = stateUnitUsaha.idempotency.get(key);
    if (existing) {
      if (existing.hash !== requestHash) return gagal(res, "IDEMPOTENCY_KEY_REUSED", "Key dipakai dengan payload berbeda", 422);
      return jsonHeader(res, existing.body, existing.status, { "Idempotency-Key": key, "Idempotent-Replayed": "true" });
    }
    const nominal = Number(payload.nominal);
    const category = stateUnitUsaha.categories.find((k) => k.id_kategori === Number(payload.id_kategori));
    if (!["Pemasukan", "Pengeluaran"].includes(payload.jenis) || !category || category.jenis !== payload.jenis || !Number.isInteger(nominal) || nominal <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(String(payload.tanggal_transaksi ?? "")) || !["Tunai", "Transfer"].includes(payload.metode) || !String(payload.deskripsi ?? "").trim())
      return gagal(res, "VALIDATION_ERROR", "Data transaksi tidak valid");
    const id = stateUnitUsaha.nextTransaction++;
    const transaction = { id_transaksi: id, id_koperasi: idKoperasi, id_unit_usaha: idUnit, no_referensi: `UUT/2026/11/${pad(id, 4)}`, unit: { id_unit_usaha: idUnit, nama_unit: unit.nama_unit }, jenis: payload.jenis, kategori: { id_kategori: category.id_kategori, nama: category.nama }, nominal, tanggal_transaksi: payload.tanggal_transaksi, metode: payload.metode, referensi_eksternal: payload.referensi_eksternal ? String(payload.referensi_eksternal).trim() : null, deskripsi: String(payload.deskripsi).trim(), status: "Tercatat", dicatat_oleh: isPengelolaRequest(req) ? actorPengelola : actorPengurus, pembalikan: null, created_at: new Date().toISOString() };
    stateUnitUsaha.transactions.push(transaction);
    appendCashbook({
      idKoperasi,
      idUnit,
      tanggal: transaction.tanggal_transaksi,
      keterangan: transaction.deskripsi,
      kategori: transaction.kategori.nama,
      debit: transaction.jenis === "Pemasukan" ? transaction.nominal : 0,
      kredit: transaction.jenis === "Pengeluaran" ? transaction.nominal : 0,
      sumber: { jenis: "Transaksi Unit", id_transaksi: transaction.id_transaksi, no_referensi: transaction.no_referensi },
      pelaku: transaction.dicatat_oleh,
      createdAt: transaction.created_at,
    });
    unit.updated_at = new Date().toISOString();
    const response = { success: true, data: transaction };
    stateUnitUsaha.idempotency.set(key, { hash: requestHash, body: response, status: 201 });
    return jsonHeader(res, response, 201, { "Idempotency-Key": key });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/unit-usaha\/(\d+)\/transaksi\/(\d+)\/reversal$/)) && req.method === "POST") {
    if (isPengelolaRequest(req)) return gagal(res, "FORBIDDEN", "Pembalikan hanya untuk Pengurus", 403);
    const key = String(req.headers["idempotency-key"] ?? "").trim();
    if (!key) return gagal(res, "MISSING_IDEMPOTENCY_KEY", "Idempotency-Key wajib diisi");
    const scopedKey = `reversal:${key}`;
    const requestHash = hashPayload(payload);
    const existing = stateUnitUsaha.idempotency.get(scopedKey);
    if (existing) {
      if (existing.hash !== requestHash) return gagal(res, "IDEMPOTENCY_KEY_REUSED", "Key dipakai dengan payload berbeda", 422);
      return jsonHeader(res, existing.body, existing.status, { "Idempotency-Key": key, "Idempotent-Replayed": "true" });
    }
    const transaction = stateUnitUsaha.transactions.find((t) => t.id_koperasi === Number(m[1]) && t.id_unit_usaha === Number(m[2]) && t.id_transaksi === Number(m[3]));
    if (!transaction) return gagal(res, "TRANSAKSI_NOT_FOUND", "Transaksi tidak ditemukan", 404);
    if (transaction.status === "Dibalik") return gagal(res, "TRANSAKSI_ALREADY_REVERSED", "Transaksi sudah dibalik", 409);
    const reason = String(payload.alasan ?? "").trim();
    if (!reason) return gagal(res, "VALIDATION_ERROR", "alasan wajib diisi");
    transaction.status = "Dibalik";
    transaction.pembalikan = { no_referensi: `REV/${transaction.no_referensi}`, alasan: reason, dibalik_oleh: actorPengurus, dibalik_pada: new Date().toISOString() };
    const originalCash = stateRetail.cashbook.find((row) => row.sumber.id_transaksi === transaction.id_transaksi && row.sumber.no_referensi === transaction.no_referensi);
    if (originalCash) originalCash.status = "Dibalik";
    appendCashbook({
      idKoperasi: transaction.id_koperasi,
      idUnit: transaction.id_unit_usaha,
      tanggal: transaction.pembalikan.dibalik_pada.slice(0, 10),
      keterangan: `Pembalikan ${transaction.no_referensi}: ${reason}`,
      kategori: `Pembalikan ${transaction.kategori.nama}`,
      debit: transaction.jenis === "Pengeluaran" ? transaction.nominal : 0,
      kredit: transaction.jenis === "Pemasukan" ? transaction.nominal : 0,
      sumber: { jenis: "Pembalikan", id_transaksi: transaction.id_transaksi, no_referensi: transaction.pembalikan.no_referensi, id_transaksi_asal: transaction.id_transaksi, no_referensi_asal: transaction.no_referensi, alasan: reason, dibalik_oleh: actorPengurus, dibalik_pada: transaction.pembalikan.dibalik_pada },
      pelaku: actorPengurus,
      createdAt: transaction.pembalikan.dibalik_pada,
    });
    const response = { success: true, data: transaction };
    stateUnitUsaha.idempotency.set(scopedKey, { hash: requestHash, body: response, status: 200 });
    return jsonHeader(res, response, 200, { "Idempotency-Key": key });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/unit-usaha\/(\d+)\/transaksi\/(\d+)$/)) && req.method === "GET") {
    const transaction = stateUnitUsaha.transactions.find((t) => t.id_koperasi === Number(m[1]) && t.id_unit_usaha === Number(m[2]) && t.id_transaksi === Number(m[3]));
    if (!transaction) return gagal(res, "TRANSAKSI_NOT_FOUND", "Transaksi tidak ditemukan", 404);
    if (isPengelolaRequest(req) && transaction.id_unit_usaha !== assignedUnitForRequest(req)) return gagal(res, "FORBIDDEN", "Anda tidak berwenang mengakses unit usaha ini", 403);
    return json(res, { success: true, data: transaction });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/unit-usaha\/(\d+)\/ringkasan$/)) && req.method === "GET") {
    const unit = unitById(m[1], m[2]);
    if (!unit) return gagal(res, "UNIT_USAHA_NOT_FOUND", "Unit usaha tidak ditemukan", 404);
    if (isPengelolaRequest(req) && unit.id_unit_usaha !== assignedUnitForRequest(req)) return gagal(res, "FORBIDDEN", "Anda tidak berwenang mengakses unit usaha ini", 403);
    const dari = url.searchParams.get("dari") ?? "2026-11-01";
    const sampai = url.searchParams.get("sampai") ?? "2026-11-30";
    const rows = stateUnitUsaha.transactions.filter((t) => t.id_koperasi === unit.id_koperasi && t.id_unit_usaha === unit.id_unit_usaha && t.tanggal_transaksi >= dari && t.tanggal_transaksi <= sampai && t.status !== "Dibalik");
    const income = rows.filter((t) => t.jenis === "Pemasukan").reduce((n, t) => n + t.nominal, 0);
    const expense = rows.filter((t) => t.jenis === "Pengeluaran").reduce((n, t) => n + t.nominal, 0);
    return json(res, { success: true, data: { id_unit_usaha: unit.id_unit_usaha, dari, sampai, saldo_awal: unit.saldo_awal, total_pemasukan: income, total_pengeluaran: expense, saldo_akhir: unitBalance(unit), jumlah_transaksi: rows.length } });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/unit-usaha\/(\d+)$/)) && req.method === "GET") {
    const unit = unitById(m[1], m[2]);
    if (!unit) return gagal(res, "UNIT_USAHA_NOT_FOUND", "Unit usaha tidak ditemukan", 404);
    if (isPengelolaRequest(req) && unit.id_unit_usaha !== assignedUnitForRequest(req)) return gagal(res, "FORBIDDEN", "Anda tidak berwenang mengakses unit usaha ini", 403);
    return json(res, { success: true, data: unitProjection(unit) });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/unit-usaha\/(\d+)$/)) && req.method === "PATCH") {
    const unit = unitById(m[1], m[2]);
    if (!unit) return gagal(res, "UNIT_USAHA_NOT_FOUND", "Unit usaha tidak ditemukan", 404);
    if (payload.nama_unit !== undefined) {
      const name = String(payload.nama_unit).trim();
      if (!name) return gagal(res, "VALIDATION_ERROR", "nama_unit tidak boleh kosong");
      if (stateUnitUsaha.units.some((u) => u.id_koperasi === unit.id_koperasi && u.id_unit_usaha !== unit.id_unit_usaha && u.nama_unit.toLowerCase() === name.toLowerCase())) return gagal(res, "UNIT_USAHA_EXISTS", "Nama unit usaha sudah digunakan", 409);
      unit.nama_unit = name;
    }
    for (const field of ["deskripsi", "alamat"]) if (payload[field] !== undefined) unit[field] = payload[field] === null ? null : String(payload[field]).trim();
    if (payload.jenis_utama !== undefined) {
      const katalog = JENIS_UNIT_USAHA.find((item) => item.kode === payload.jenis_utama);
      if (!katalog) return gagal(res, "VALIDATION_ERROR", "jenis_utama tidak dikenal");
      unit.jenis_utama = katalog.kode;
      unit.modul_aktif = [...katalog.modul_default];
    }
    if (payload.modul_aktif !== undefined) {
      const katalog = JENIS_UNIT_USAHA.find((item) => item.kode === unit.jenis_utama);
      if (!Array.isArray(payload.modul_aktif) || payload.modul_aktif.some((kode) => !katalog.modul_default.includes(kode))) return gagal(res, "VALIDATION_ERROR", "modul_aktif tidak sesuai jenis utama");
      unit.modul_aktif = [...payload.modul_aktif];
    }
    if (payload.status !== undefined) {
      if (!["Aktif", "Nonaktif"].includes(payload.status)) return gagal(res, "VALIDATION_ERROR", "status tidak dikenal");
      unit.status = payload.status;
    }
    unit.updated_at = new Date().toISOString();
    return json(res, { success: true, data: unitProjection(unit) });
  }

  if ((m = p.match(/^\/koperasi\/(\d+)\/dana\/ringkasan$/)) && req.method === "GET") {
    if (isPengelolaRequest(req)) return gagal(res, "FORBIDDEN", "Ringkasan dana hanya untuk Pengurus", 403);
    const idKoperasi = Number(m[1]);
    const asOf = url.searchParams.get("as_of") ?? tanggalJakarta();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf) || Number.isNaN(Date.parse(`${asOf}T00:00:00Z`))) return gagal(res, "VALIDATION_ERROR", "as_of harus berupa tanggal YYYY-MM-DD yang valid");
    const units = stateUnitUsaha.units.filter((u) => u.id_koperasi === idKoperasi);
    const perUnit = units.map((u) => {
      const mutasi = stateUnitUsaha.transactions
        .filter((t) => t.id_koperasi === idKoperasi && t.id_unit_usaha === u.id_unit_usaha && t.tanggal_transaksi <= asOf)
        .reduce((total, t) => total + transactionNet(t), 0);
      return { id_unit_usaha: u.id_unit_usaha, nama_unit: u.nama_unit, saldo: u.saldo_awal + mutasi };
    });
    const operational = perUnit.reduce((n, u) => n + u.saldo, 0);
    const savings = stateSimpanan.transaksi
      .filter((t) => t.id_koperasi === idKoperasi && t.tanggal_bayar <= asOf)
      .reduce((hasil, t) => {
        if (t.jenis_simpanan === "Pokok") hasil.pokok += t.nominal;
        if (t.jenis_simpanan === "Wajib") hasil.wajib += t.nominal;
        if (t.jenis_simpanan === "Sukarela") hasil.sukarela += t.nominal;
        hasil.total += t.nominal;
        return hasil;
      }, { total: 0, pokok: 0, wajib: 0, sukarela: 0 });
    const elimination = stateRetail.cashbook
      .filter((row) => row.id_koperasi === idKoperasi && row.tanggal <= asOf && row.sumber.jenis === "Simpanan" && row.status !== "Dibalik")
      .reduce((total, row) => total + row.debit - row.kredit, 0);
    return json(res, { success: true, data: { as_of: `${asOf}T23:59:59+07:00`, mata_uang: "IDR", total_dana_koperasi: savings.total + operational - elimination, total_simpanan_anggota: savings, dana_operasional_unit_usaha: { total: operational, per_unit: perUnit }, eliminasi_internal: elimination, versi_perhitungan: "dana-koperasi-v2-as-of" } });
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

    if (!a || !milikKoperasi(a, idKoperasi))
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
    const idKoperasi = Number(m[1]);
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

    const tersaring = filterMilikKoperasi(state.anggota, idKoperasi)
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
    if (!a || !milikKoperasi(a, m[1])) return gagal(res, "ANGGOTA_NOT_FOUND", "Anggota tidak ditemukan", 404);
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
    if (!a || !milikKoperasi(a, m[1])) return gagal(res, "ANGGOTA_NOT_FOUND", "Anggota tidak ditemukan", 404);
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
    if (!a || !milikKoperasi(a, m[1])) return gagal(res, "ANGGOTA_NOT_FOUND", "Anggota tidak ditemukan", 404);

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
    const nominalRiwayat = nominalRiwayatUntukPeriode(idKoperasi, periode);
    if (!nominalRiwayat)
      return gagal(res, "PERIODE_TIDAK_BERLAKU",
        "Periode berada sebelum konfigurasi pertama koperasi");

    const nominalEfektifBaru = nominal === 0 ? nominalRiwayat.nominal_wajib : nominal;
    const tagihanTerdampak = stateSimpanan.tagihan.filter(
      (t) =>
        t.id_koperasi === idKoperasi &&
        t.jenis_simpanan === "Wajib" &&
        t.periode === periode,
    );
    const rencana = rencanakanOverrideTagihan(
      tagihanTerdampak,
      nominalEfektifBaru,
      tanggalJatuhTempo(periode, nominalRiwayat.jatuh_tempo_hari),
    );

    if (rencana.konflik.length > 0)
      return gagal(res, "NOMINAL_DI_BAWAH_TERBAYAR",
        "Nominal efektif baru lebih kecil dari nominal yang sudah terbayar", 409,
        rencana.konflik);

    if (nominal === 0) petaOverride(idKoperasi).delete(periode);
    else
      petaOverride(idKoperasi).set(periode, {
        periode,
        nominal_wajib: nominal,
        diubah_oleh: PENGGUNA_AKTIF,
        diubah_pada: new Date().toISOString(),
      });

    terapkanOverride(
      idKoperasi,
      periode,
      nominalEfektifBaru,
      nominalRiwayat.jatuh_tempo_hari,
    );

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

    if (!anggota || !milikKoperasi(anggota, idKoperasi))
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
    if (!anggota || !milikKoperasi(anggota, idKoperasi))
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

  /* Informasi dasar SHU — agregat read-only untuk frontend. */
  const shuMatch = p.match(/^\/koperasi\/(\d+)\/shu\/informasi\/(ringkasan|unit-usaha|anggota)(?:\/(\d+))?$/);
  if (shuMatch && req.method === "GET") {
    if (isPengelolaRequest(req)) return gagal(res, "FORBIDDEN", "Informasi SHU hanya dapat diakses Pengurus", 403);
    const idKoperasi = Number(shuMatch[1]);
    const sumber = shuMatch[2];
    const idAnggotaDetail = shuMatch[3] ? Number(shuMatch[3]) : null;
    const mulai = url.searchParams.get("tanggal_mulai");
    const selesai = url.searchParams.get("tanggal_selesai");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(mulai ?? "") || !/^\d{4}-\d{2}-\d{2}$/.test(selesai ?? "") || selesai < mulai)
      return gagal(res, "VALIDATION_ERROR", "Rentang tanggal SHU tidak valid");

    const units = stateUnitUsaha.units.filter((x) => x.id_koperasi === idKoperasi && x.modul_aktif.includes("PENJUALAN"));
    const unitIds = new Set(units.map((x) => x.id_unit_usaha));
    const sales = stateRetail.sales.filter((x) => x.id_koperasi === idKoperasi && unitIds.has(x.id_unit_usaha) && x.status !== "Dibalik" && x.tanggal_penjualan >= mulai && x.tanggal_penjualan <= selesai);
    const expenses = stateRetail.cashbook.filter((x) => x.id_koperasi === idKoperasi && unitIds.has(x.id_unit_usaha) && x.status !== "Dibalik" && x.tanggal >= mulai && x.tanggal <= selesai && x.kredit > 0 && !["Pembelian Stok", "Pembalikan Penjualan"].includes(x.kategori));
    const calculatedAt = new Date().toISOString();
    const period = { tanggal_mulai: mulai, tanggal_selesai: selesai };

    const unitRows = units.map((unit) => {
      const ownSales = sales.filter((x) => x.id_unit_usaha === unit.id_unit_usaha);
      const revenue = ownSales.reduce((sum, x) => sum + x.total_penjualan, 0);
      const hpp = ownSales.reduce((sum, x) => sum + x.total_hpp, 0);
      const burden = expenses.filter((x) => x.id_unit_usaha === unit.id_unit_usaha).reduce((sum, x) => sum + x.kredit, 0);
      return { id_unit_usaha: unit.id_unit_usaha, nama_unit: unit.nama_unit, jumlah_transaksi: ownSales.length, total_pendapatan: revenue, total_hpp: hpp, total_beban: burden, penghasilan_bersih: revenue - hpp - burden };
    });

    const memberRows = state.anggota.filter((x) => x.id_koperasi === idKoperasi).map((member) => {
      const ownSales = sales.filter((x) => x.pelanggan?.jenis === "Anggota" && x.pelanggan.id_anggota === member.id_anggota);
      const savings = stateSimpanan.transaksi.filter((x) => x.id_koperasi === idKoperasi && x.id_anggota === member.id_anggota && x.jenis_simpanan === "Sukarela" && x.tanggal_bayar >= mulai && x.tanggal_bayar <= selesai);
      const dates = ownSales.map((x) => x.tanggal_penjualan).sort();
      const savingDates = savings.map((x) => x.tanggal_bayar).sort();
      return {
        id_anggota: member.id_anggota, no_anggota: member.no_anggota, nama: namaLengkap(member.individu),
        transaksi_toko: { jumlah_transaksi: ownSales.length, total_nominal: ownSales.reduce((sum, x) => sum + x.total_penjualan, 0), transaksi_terakhir: dates.at(-1) ?? null },
        simpanan_sukarela: { jumlah_setoran: savings.length, total_setoran: savings.reduce((sum, x) => sum + x.nominal, 0), setoran_terakhir: savingDates.at(-1) ?? null },
      };
    });

    if (sumber === "ringkasan") {
      const total = (key) => unitRows.reduce((sum, row) => sum + row[key], 0);
      return json(res, { success: true, data: { periode: period, zona_waktu: "Asia/Jakarta", dihitung_pada: calculatedAt, versi_perhitungan: "shu-toko-v1", jumlah_unit_toko: unitRows.length, total_pendapatan: total("total_pendapatan"), total_hpp: total("total_hpp"), total_beban: total("total_beban"), penghasilan_bersih: total("penghasilan_bersih") } });
    }
    if (sumber === "unit-usaha") return json(res, { success: true, data: unitRows, meta: { page: 1, limit: Math.max(1, unitRows.length), total: unitRows.length } });
    if (idAnggotaDetail !== null) {
      const member = memberRows.find((x) => x.id_anggota === idAnggotaDetail);
      if (!member) return gagal(res, "ANGGOTA_NOT_FOUND", "Anggota tidak ditemukan", 404);
      const perUnit = units.map((unit) => {
        const rows = sales.filter((x) => x.id_unit_usaha === unit.id_unit_usaha && x.pelanggan?.id_anggota === idAnggotaDetail);
        return { id_unit_usaha: unit.id_unit_usaha, nama_unit: unit.nama_unit, jumlah_transaksi: rows.length, total_nominal: rows.reduce((sum, x) => sum + x.total_penjualan, 0), transaksi_terakhir: rows.map((x) => x.tanggal_penjualan).sort().at(-1) ?? null };
      }).filter((x) => x.jumlah_transaksi > 0);
      return json(res, { success: true, data: { ...member, periode: period, unit_usaha: perUnit } });
    }
    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    const order = url.searchParams.get("urut") ?? "nama";
    const direction = url.searchParams.get("arah") === "desc" ? -1 : 1;
    const value = (row) => ({ nama: row.nama, jumlah_transaksi: row.transaksi_toko.jumlah_transaksi, total_transaksi: row.transaksi_toko.total_nominal, total_simpanan: row.simpanan_sukarela.total_setoran, transaksi_terakhir: row.transaksi_toko.transaksi_terakhir ?? "" })[order] ?? row.nama;
    const rows = memberRows.filter((x) => !q || `${x.no_anggota} ${x.nama}`.toLowerCase().includes(q)).sort((a, b) => String(value(a)).localeCompare(String(value(b)), "id", { numeric: true }) * direction);
    const pagination = ambilPaginasi(url);
    return json(res, { success: true, data: rows.slice(pagination.mulai, pagination.mulai + pagination.limit), meta: { page: pagination.page, limit: pagination.limit, total: rows.length } });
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
