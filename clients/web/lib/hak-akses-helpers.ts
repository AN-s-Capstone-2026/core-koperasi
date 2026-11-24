import type { JenisHakIstimewa } from "@/types/hak-akses";

export const LABEL_MODUL: Record<string, string> = {
  anggota: "Keanggotaan",
  pendaftaran: "Pendaftaran Anggota",
  jenis_anggota: "Jenis Anggota",
  jabatan: "Jabatan & Struktural",
  koperasi: "Profil Koperasi",
  pengelola: "Pengelola / Karyawan",
  hak_akses: "Manajemen Hak Akses (RBAC)",
  simpanan: "Simpanan & Transaksi",
  audit: "Audit Log & Keputusan",
  dokumen: "Dokumen & Arsip",
  user: "Akun Pengguna",
  users: "Akun Pengguna",
  laporan: "Laporan Koperasi",
};

export const PESAN_CATATAN_SIMPANAN_NON_JABATAN =
  "Catatan akses Simpanan: saat ini endpoint API Simpanan (/koperasi/:idKoperasi/simpanan/*) baru memvalidasi permission dari Jabatan Struktural aktif. Pemberian permission simpanan.* lewat jalur ini akan memunculkan menu di dashboard, namun anggota tetap memerlukan Jabatan Struktural aktif agar permintaan ke API Simpanan tidak ditolak (403).";

export function adalahPermissionSimpanan(kodePermission: string): boolean {
  return kodePermission.trim().toLowerCase().startsWith("simpanan.");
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
    nama: "Ubah Data Anggota",
    ringkasan: "Memperbarui status maupun jenis keanggotaan anggota.",
  },
  "anggota.manage": {
    nama: "Kelola Data Anggota",
    ringkasan: "Memperbarui status keanggotaan, peran, dan unit kerja anggota.",
  },
  "anggota.keluarkan": {
    nama: "Keluarkan Anggota",
    ringkasan: "Memberhentikan atau mengeluarkan anggota dari koperasi.",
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
    nama: "Tinjau & Putuskan Pendaftaran",
    ringkasan:
      "Meninjau permohonan calon anggota serta menyetujui atau menolaknya.",
  },
  "simpanan.view": {
    nama: "Lihat Simpanan & Tagihan",
    ringkasan:
      "Melihat konfigurasi nominal, tagihan, matriks iuran, dan riwayat setoran.",
  },
  "simpanan.record": {
    nama: "Catat Setoran Simpanan",
    ringkasan: "Mencatat transaksi setoran simpanan pokok, wajib, dan sukarela.",
  },
  "simpanan.config": {
    nama: "Kelola Pengaturan Simpanan",
    ringkasan:
      "Mengubah konfigurasi nominal, override per periode, dan generate tagihan.",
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
  "struktural.manage": {
    nama: "Kelola Struktur Jabatan",
    ringkasan: "Mengaktifkan dan mengatur daftar jabatan struktural koperasi.",
  },
  "jabatan_anggota.assign": {
    nama: "Tetapkan Jabatan Anggota",
    ringkasan: "Mengangkat, memperbarui, dan mencopot jabatan anggota.",
  },
  "pengelola.view.all": {
    nama: "Lihat Daftar Pengelola",
    ringkasan: "Melihat daftar seluruh karyawan/pengelola koperasi.",
  },
  "pengelola.manage": {
    nama: "Kelola Pengelola",
    ringkasan: "Menambah, mengubah, atau menonaktifkan staf pengelola.",
  },
  "audit_log.view": {
    nama: "Lihat Audit Log",
    ringkasan: "Menelusuri log aktivitas sistem dan jejak keputusan.",
  },
  "dokumen.verify": {
    nama: "Verifikasi Dokumen",
    ringkasan: "Memvalidasi dan mengesahkan dokumen persyaratan anggota.",
  },
  "user.view.all": {
    nama: "Lihat Daftar Pengguna",
    ringkasan: "Melihat daftar akun pengguna aktif sistem.",
  },
  "user.manage": {
    nama: "Kelola Akun Pengguna",
    ringkasan: "Memperbarui status aktif/nonaktif akun pengguna.",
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
