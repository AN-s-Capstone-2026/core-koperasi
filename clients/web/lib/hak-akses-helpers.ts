import type { JenisHakIstimewa } from "@/types/hak-akses";

export const LABEL_MODUL: Record<string, string> = {
  anggota: "Keanggotaan",
  audit: "Audit & Keputusan",
  pendaftaran: "Pendaftaran Anggota",
  jenis_anggota: "Jenis Anggota",
  jabatan: "Jabatan & Struktural",
  koperasi: "Profil Koperasi",
  pengelola: "Pengelola / Karyawan",
  hak_akses: "Manajemen Hak Akses (RBAC)",
  simpanan: "Simpanan & Transaksi",
  dokumen: "Dokumen & Arsip",
  user: "Akun Pengguna",
  users: "Akun Pengguna",
  shu: "Informasi SHU",
  rat: "Rapat Anggota Tahunan (RAT)",
  unit_usaha: "Unit Usaha",
  dana_koperasi: "Dana Koperasi",
  barang: "Retail — Master Barang & Stok",
  pembelian: "Retail — Pembelian Stok",
  penjualan: "Retail — Penjualan",
  buku_kas: "Buku Kas",
  pemasok: "Retail — Master Pemasok",
  access_template: "Template Hak Akses Pengelola",
  pengurus: "Dashboard Pengurus",
  laporan: "Laporan Koperasi",
};

export type CakupanPermission =
  | "anggota-tugas"
  | "pengelola-unit"
  | "pengurus-only"
  | "pengawas-only";

export interface CakupanPermissionInfo {
  cakupan: CakupanPermission;
  label: string;
  shortLabel: string;
  badgeClass: string;
  catatan?: string;
}

const ANGGOTA_TUGAS_CODES = new Set<string>([
  "pendaftaran.review",
  "dokumen.verify",
  "anggota.update",
  "anggota.view.all",
  "anggota.manage",
  "anggota.keluarkan",
  "struktural.manage",
  "jabatan_anggota.assign",
  "jenis_anggota.manage",
  "hak_akses.view",
  "hak_akses.manage",
  "audit_log.view",
  "koperasi.update",
  "simpanan.view",
  "simpanan.record",
  "simpanan.config",
  "user.view.all",
  "user.manage",
  "shu.view",
  "rat.view",
  "rat.manage",
  "rat.document.manage",
  "rat.audit.view",
]);

const PENGELOLA_UNIT_CODES = new Set<string>([
  "unit_usaha.view",
  "unit_usaha.transaksi.view",
  "unit_usaha.transaksi.create",
  "unit_usaha.barang.view",
  "unit_usaha.barang.manage",
  "unit_usaha.pembelian.view",
  "unit_usaha.pembelian.create",
  "unit_usaha.pembelian.reverse",
  "unit_usaha.penjualan.view",
  "unit_usaha.penjualan.create",
  "unit_usaha.penjualan.reverse",
  "buku_kas.view",
  "buku_kas.export",
  "pemasok.manage",
]);

const PENGAWAS_ONLY_CODES = new Set<string>(["rat.lhp.upload"]);

const ANGGOTA_TUGAS_NOTES: Record<string, string> = {
  "anggota.view.all":
    "Membuka menu Buku Anggota dan tab Riwayat Anggota. Agar daftar Buku Anggota di API dapat dimuat, sertakan juga permission anggota.update.",
  "anggota.manage":
    "Membuka menu Buku Anggota. Sertakan juga permission anggota.update agar daftar dan perubahan anggota tidak ditolak server.",
  "anggota.keluarkan":
    "Membuka menu Buku Anggota untuk pemberhentian anggota. Sertakan juga anggota.update agar halaman Buku Anggota dapat dimuat.",
  "rat.view":
    "Anggota aktif sudah otomatis dapat melihat jadwal dan dokumen RAT di menu Rapat Anggota; tidak membuka menu kelola tambahan.",
};

/**
 * Mengklasifikasikan apakah suatu permission dapat langsung dimanfaatkan
 * oleh anggota biasa di menu Tugas & Wewenang Dashboard Anggota, atau khusus
 * untuk Pengelola Unit / Pengurus / Pengawas.
 */
export function getCakupanPermissionInfo(
  kodePermission: string,
): CakupanPermissionInfo {
  const code = kodePermission.trim();

  if (PENGAWAS_ONLY_CODES.has(code)) {
    return {
      cakupan: "pengawas-only",
      label: "Khusus Pengawas",
      shortLabel: "Pengawas",
      badgeClass: "border-purple-200 bg-purple-50 text-purple-800",
      catatan:
        "Hanya dapat digunakan oleh pemegang jabatan Pengawas aktif di Dashboard Pengawas → Rapat Anggota.",
    };
  }

  if (PENGELOLA_UNIT_CODES.has(code)) {
    return {
      cakupan: "pengelola-unit",
      label: "Pengelola Unit / Pengurus",
      shortLabel: "Pengelola Unit",
      badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
      catatan:
        "Tidak membuka halaman di Dashboard Anggota karena terikat pada unit usaha. Daftarkan pengguna di menu Pengelola dan atur template aksesnya agar muncul di Dashboard Pengelola.",
    };
  }

  if (ANGGOTA_TUGAS_CODES.has(code)) {
    return {
      cakupan: "anggota-tugas",
      label: "Tersedia di Tugas Anggota",
      shortLabel: "Tugas Anggota",
      badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
      catatan: ANGGOTA_TUGAS_NOTES[code],
    };
  }

  return {
    cakupan: "pengurus-only",
    label: "Khusus Pengurus",
    shortLabel: "Khusus Pengurus",
    badgeClass: "border-slate-300 bg-slate-100 text-slate-700",
    catatan:
      "Tidak membuka menu di Dashboard Anggota (khusus pemegang jabatan struktural Pengurus di Dashboard Pengurus).",
  };
}

export const PERMISSION_LABEL_INDONESIA: Record<
  string,
  { nama: string; ringkasan: string }
> = {
  "koperasi.view": {
    nama: "Lihat Profil Koperasi",
    ringkasan: "Membaca informasi profil dan badan hukum koperasi.",
  },
  "koperasi.update": {
    nama: "Ubah Profil Koperasi",
    ringkasan: "Mengubah identitas, kontak, dan alamat resmi koperasi.",
  },
  "anggota.view": {
    nama: "Lihat Data Anggota",
    ringkasan: "Mengakses daftar dan detail profil keanggotaan.",
  },
  "anggota.view.all": {
    nama: "Lihat Seluruh Anggota",
    ringkasan: "Mengakses data lengkap seluruh anggota koperasi.",
  },
  "anggota.create": {
    nama: "Tambah Anggota",
    ringkasan: "Mendaftarkan atau membuat data anggota baru.",
  },
  "anggota.update": {
    nama: "Ubah & Kelola Buku Anggota",
    ringkasan: "Memuat buku anggota koperasi serta memperbarui status dan perannya.",
  },
  "anggota.manage": {
    nama: "Kelola Data Anggota",
    ringkasan: "Memperbarui rincian dan status keanggotaan anggota.",
  },
  "anggota.keluarkan": {
    nama: "Keluarkan Anggota",
    ringkasan: "Memproses pemberhentian anggota sesuai ketentuan koperasi.",
  },
  "pendaftaran.view": {
    nama: "Lihat Pendaftaran",
    ringkasan: "Melihat antrean pengajuan calon anggota baru.",
  },
  "pendaftaran.verify": {
    nama: "Verifikasi Pendaftaran",
    ringkasan: "Menyetujui atau menolak pengajuan calon anggota.",
  },
  "pendaftaran.review": {
    nama: "Review Pendaftaran Anggota",
    ringkasan: "Memeriksa, meninjau, dan menyetujui atau menolak pendaftaran calon anggota.",
  },
  "dokumen.verify": {
    nama: "Verifikasi Dokumen",
    ringkasan: "Memvalidasi berkas KTP, KK, dan dokumen persyaratan anggota.",
  },
  "struktural.manage": {
    nama: "Kelola Struktur Jabatan",
    ringkasan: "Mengatur komposisi jabatan struktural koperasi.",
  },
  "jabatan_anggota.assign": {
    nama: "Tetapkan Jabatan Anggota",
    ringkasan: "Mengangkat atau mencopot jabatan struktural anggota.",
  },
  "audit_log.view": {
    nama: "Lihat Audit Log Sistem",
    ringkasan: "Membaca rekam jejak audit perubahan data dan keputusan sistem.",
  },
  "simpanan.view": {
    nama: "Lihat Simpanan & Tagihan",
    ringkasan: "Melihat konfigurasi nominal, tagihan, dan riwayat transaksi simpanan.",
  },
  "simpanan.record": {
    nama: "Catat Setoran Simpanan",
    ringkasan: "Mencatat setoran simpanan pokok, wajib, dan sukarela anggota.",
  },
  "simpanan.config": {
    nama: "Konfigurasi & Generator Tagihan",
    ringkasan: "Mengubah nominal simpanan dan menjalankan generator tagihan bulanan.",
  },
  "simpanan.create": {
    nama: "Catat Transaksi Simpanan",
    ringkasan: "Mencatat setoran atau penarikan simpanan.",
  },
  "simpanan.approve": {
    nama: "Setujui Transaksi Simpanan",
    ringkasan: "Memberikan persetujuan transaksi simpanan.",
  },
  "hak_akses.view": {
    nama: "Lihat Hak Akses",
    ringkasan: "Melihat katalog permission serta pemetaan hak akses RBAC.",
  },
  "hak_akses.manage": {
    nama: "Kelola Hak Akses",
    ringkasan:
      "Menetapkan dan mencabut permission jabatan, pengelola, serta user istimewa.",
  },
  "jenis_anggota.manage": {
    nama: "Kelola Jenis Anggota",
    ringkasan: "Mengatur jenis anggota beserta permission bawaannya.",
  },
  "pengelola.view.all": {
    nama: "Lihat Daftar Pengelola",
    ringkasan: "Melihat daftar seluruh karyawan/pengelola koperasi.",
  },
  "pengelola.manage": {
    nama: "Kelola Pengelola",
    ringkasan: "Menambah, mengubah, dan menonaktifkan staf pengelola unit usaha.",
  },
  "user.view.all": {
    nama: "Lihat Daftar Pengguna",
    ringkasan: "Melihat daftar akun pengguna aktif sistem.",
  },
  "user.manage": {
    nama: "Kelola Status Pengguna",
    ringkasan: "Mengubah status akun pengguna (Aktif, Nonaktif, Locked).",
  },
  "shu.view": {
    nama: "Lihat Informasi Dasar SHU",
    ringkasan: "Melihat ringkasan usaha dan kontribusi anggota untuk rekonsiliasi SHU.",
  },
  "rat.view": {
    nama: "Lihat Jadwal & Dokumen RAT",
    ringkasan: "Membaca jadwal, agenda, dan dokumen Rapat Anggota Tahunan.",
  },
  "rat.manage": {
    nama: "Kelola Jadwal & Status RAT",
    ringkasan: "Membuat, mengubah, dan mengatur status pelaksanaan RAT.",
  },
  "rat.document.manage": {
    nama: "Unggah Dokumen RAT",
    ringkasan: "Mengunggah dokumen LPJ dan Rencana Anggaran RAT.",
  },
  "rat.lhp.upload": {
    nama: "Unggah LHP Pengawas",
    ringkasan: "Mengunggah Laporan Hasil Pengawasan (khusus Pengawas).",
  },
  "rat.audit.view": {
    nama: "Lihat Audit Versi RAT",
    ringkasan: "Melihat seluruh riwayat versi dan arsip dokumen RAT.",
  },
  "unit_usaha.view": {
    nama: "Lihat Unit Usaha",
    ringkasan: "Melihat daftar unit usaha dan ringkasannya.",
  },
  "unit_usaha.manage": {
    nama: "Kelola Unit Usaha",
    ringkasan: "Membuat/mengubah unit usaha dan penugasan Pengelola.",
  },
  "unit_usaha.transaksi.view": {
    nama: "Lihat Transaksi Unit Usaha",
    ringkasan: "Melihat ledger transaksi unit usaha.",
  },
  "unit_usaha.transaksi.create": {
    nama: "Catat Transaksi Unit Usaha",
    ringkasan: "Mencatat transaksi unit usaha.",
  },
  "unit_usaha.transaksi.reverse": {
    nama: "Reversal Transaksi Unit Usaha",
    ringkasan: "Membalikkan transaksi unit usaha.",
  },
  "dana_koperasi.view": {
    nama: "Lihat Dana Koperasi",
    ringkasan: "Melihat total dana koperasi lintas unit usaha.",
  },
  "unit_usaha.barang.view": {
    nama: "Lihat Master Barang & Stok",
    ringkasan: "Melihat master barang dan posisi stok toko.",
  },
  "unit_usaha.barang.manage": {
    nama: "Kelola Master Barang",
    ringkasan: "Mengelola katalog barang dan harga jual unit toko.",
  },
  "unit_usaha.pembelian.view": {
    nama: "Lihat Pembelian Stok",
    ringkasan: "Melihat daftar pembelian stok unit toko.",
  },
  "unit_usaha.pembelian.create": {
    nama: "Catat Pembelian Stok",
    ringkasan: "Mencatat pembelian stok barang dari pemasok.",
  },
  "unit_usaha.pembelian.reverse": {
    nama: "Reversal Pembelian Stok",
    ringkasan: "Membalikkan transaksi pembelian stok unit toko.",
  },
  "unit_usaha.penjualan.view": {
    nama: "Lihat Penjualan Unit",
    ringkasan: "Melihat daftar transaksi penjualan unit toko.",
  },
  "unit_usaha.penjualan.create": {
    nama: "Catat Penjualan Unit",
    ringkasan: "Mencatat transaksi penjualan barang di unit toko.",
  },
  "unit_usaha.penjualan.reverse": {
    nama: "Reversal Penjualan Unit",
    ringkasan: "Membalikkan transaksi penjualan unit toko.",
  },
  "buku_kas.view": {
    nama: "Lihat Buku Kas",
    ringkasan: "Melihat catatan Buku Kas sesuai cakupan peran dan unit.",
  },
  "buku_kas.export": {
    nama: "Ekspor Buku Kas",
    ringkasan: "Mengekspor laporan Buku Kas koperasi.",
  },
  "pemasok.manage": {
    nama: "Kelola Master Pemasok",
    ringkasan: "Mengelola daftar pemasok barang unit usaha.",
  },
  "access_template.view": {
    nama: "Lihat Template Akses Pengelola",
    ringkasan: "Melihat daftar template hak akses pengelola unit.",
  },
  "access_template.create": {
    nama: "Buat Template Akses Pengelola",
    ringkasan: "Membuat atau menduplikasi template hak akses pengelola.",
  },
  "access_template.update": {
    nama: "Ubah Template Akses Pengelola",
    ringkasan: "Mengubah template hak akses pengelola kustom.",
  },
  "access_template.delete": {
    nama: "Hapus Template Akses Pengelola",
    ringkasan: "Menghapus template hak akses pengelola kustom.",
  },
  "unit.manager.assign": {
    nama: "Tetapkan Template Pengelola",
    ringkasan: "Menetapkan template hak akses ke pengelola unit usaha.",
  },
  "pengurus.dashboard.view": {
    nama: "Akses Dashboard Pengurus",
    ringkasan: "Penanda akses dashboard pengurus koperasi.",
  },
};

export const LABEL_JENIS_ISTIMEWA: Record<
  JenisHakIstimewa,
  { label: string; deskripsi: string; badgeClass: string }
> = {
  delegasi: {
    label: "Delegasi",
    deskripsi:
      "Pelimpahan wewenang sementara dari pejabat berhalangan/cuti ke pengguna lain (wajib tanggal selesai).",
    badgeClass: "bg-sky-50 border-sky-200 text-sky-800",
  },
  override: {
    label: "Override",
    deskripsi:
      "Penambahan izin sementara di luar batas jabatan/peran standar untuk kebutuhan mendesak (wajib tanggal selesai).",
    badgeClass: "bg-amber-50 border-amber-200 text-amber-800",
  },
  exception: {
    label: "Exception",
    deskripsi:
      "Pengecualian khusus bagi satu individu untuk kasus tertentu di luar prosedur standar (wajib tanggal selesai).",
    badgeClass: "bg-violet-50 border-violet-200 text-violet-800",
  },
  system: {
    label: "System",
    deskripsi:
      "Hak akses administratif tingkat sistem tanpa perlu jabatan struktural (dapat permanen tanpa tanggal selesai).",
    badgeClass: "bg-emerald-50 border-emerald-200 text-emerald-800",
  },
};

export const ERROR_MESSAGES_HAK_AKSES: Record<string, string> = {
  STRUKTURAL_NOT_ACTIVE:
    "Jabatan tersebut tidak memiliki pengisian jabatan struktural yang berstatus Aktif saat ini.",
  PERMISSION_NOT_FOUND:
    "Kode permission tidak ditemukan di katalog sistem.",
  INVALID_PERMISSION: "Kode permission tidak valid.",
  ALREADY_ASSIGNED: "Permission tersebut sudah diberikan sebelumnya.",
  NOT_ASSIGNED: "Permission tersebut memang belum dimiliki.",
  ALASAN_TOO_SHORT: "Alasan pemberian hak istimewa minimal 10 karakter.",
  INVALID_JENIS:
    "Jenis hak istimewa harus berupa delegasi, override, exception, atau system.",
  INVALID_DATE: "Format tanggal harus YYYY-MM-DD.",
  INVALID_DATES:
    "Rentang tanggal tidak valid: tanggal selesai wajib diisi (kecuali system) dan tidak boleh sebelum tanggal mulai.",
  USER_NOT_FOUND: "Pengguna target tidak ditemukan.",
  USER_NOT_ACTIVE: "Pengguna target tidak berstatus Aktif.",
  PENGELOLA_NOT_FOUND:
    "Pengelola/karyawan tersebut tidak ditemukan pada koperasi ini.",
  INVALID_STATUS: "Status hak akses ini tidak dapat dicabut.",
  NOT_FOUND: "Data hak akses yang dimaksud tidak ditemukan.",
  FORBIDDEN:
    "Anda tidak memiliki izin untuk melihat atau mengubah hak akses pada bagian ini.",
  UNAUTHORIZED: "Sesi login telah berakhir. Silakan masuk kembali.",
  NETWORK_ERROR: "Tidak dapat menghubungi server. Periksa koneksi Anda.",
};

export function terjemahkanErrorHakAkses(
  code?: string,
  fallback?: string,
): string {
  if (code && ERROR_MESSAGES_HAK_AKSES[code]) {
    return ERROR_MESSAGES_HAK_AKSES[code];
  }
  return fallback || "Terjadi kesalahan saat memproses permintaan hak akses.";
}

export function namaModulIndonesia(modul: string): string {
  const key = modul.trim().toLowerCase();
  if (LABEL_MODUL[key]) return LABEL_MODUL[key];
  return key
    .split(/[_\-.]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function kelompokkanPermissionByModul<
  T extends { kode_permission: string; modul: string },
>(
  items: readonly T[],
): Array<{ modul: string; label: string; items: T[] }> {
  const map = new Map<string, T[]>();

  for (const item of items) {
    const modulKey = (item.modul || "lainnya").trim().toLowerCase();
    const list = map.get(modulKey);
    if (list) {
      list.push(item);
    } else {
      map.set(modulKey, [item]);
    }
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([modul, list]) => ({
      modul,
      label: namaModulIndonesia(modul),
      items: [...list].sort((a, b) =>
        a.kode_permission.localeCompare(b.kode_permission),
      ),
    }));
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function validasiFormUserIstimewa(input: {
  id_user: number | null;
  kode_permission: string;
  jenis: JenisHakIstimewa;
  tanggal_mulai: string;
  tanggal_selesai: string;
  alasan: string;
}): string | null {
  if (!input.id_user || input.id_user <= 0) {
    return "Pilih pengguna atau masukkan ID user yang valid.";
  }
  if (!input.kode_permission.trim()) {
    return "Pilih kode permission yang akan diberikan.";
  }
  if (!DATE_RE.test(input.tanggal_mulai)) {
    return "Tanggal mulai wajib diisi dengan format YYYY-MM-DD.";
  }
  if (input.jenis !== "system" && !input.tanggal_selesai.trim()) {
    return "Tanggal selesai wajib diisi untuk jenis delegasi, override, atau exception.";
  }
  if (input.tanggal_selesai.trim()) {
    if (!DATE_RE.test(input.tanggal_selesai.trim())) {
      return "Format tanggal selesai harus YYYY-MM-DD.";
    }
    if (input.tanggal_selesai.trim() < input.tanggal_mulai) {
      return "Tanggal selesai tidak boleh lebih awal dari tanggal mulai.";
    }
  }
  if (input.alasan.trim().length < 10) {
    return "Alasan pemberian hak istimewa minimal 10 karakter.";
  }
  return null;
}
