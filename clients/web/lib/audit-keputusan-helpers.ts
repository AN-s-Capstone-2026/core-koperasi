import type { AnggotaHistoryItem } from "@/types/audit-keputusan";

export const ENTITAS_AUDIT_LABELS: Record<string, string> = {
  anggota: "Keanggotaan",
  jabatan_anggota: "Jabatan Pengurus",
  struktural: "Struktur Organisasi",
  jenis_anggota: "Jenis Anggota",
  pendaftaran_anggota: "Pendaftaran Anggota",
  dokumen: "Dokumen",
  hak_akses: "Hak Akses",
  hak_user_istimewa: "Hak User Istimewa",
  pengelola: "Pengelola / Karyawan",
  koperasi: "Profil Koperasi",
  users: "Akun Pengguna",
  user: "Akun Pengguna",
  auth: "Autentikasi",
};

export const AKSI_AUDIT_LABELS: Record<string, string> = {
  CREATE: "Tambah Data",
  UPDATE: "Perubahan Data",
  DELETE: "Hapus / Nonaktifkan",
  SUBMIT: "Ajukan Permohonan",
  REVIEW: "Mulai Peninjauan",
  APPROVE: "Setujui",
  REJECT: "Tolak",
  VERIFY: "Verifikasi",
  LOGIN: "Masuk Sistem",
  LOGOUT: "Keluar Sistem",
  ASSIGN: "Berikan Izin",
  REVOKE: "Cabut Izin",
  angkat: "Keputusan Pengangkatan",
  copot: "Keputusan Pencopotan",
  keluarkan: "Keputusan Pemberhentian",
  terima: "Keputusan Penerimaan",
};

export const ERROR_MESSAGES_AUDIT_KEPUTUSAN: Record<string, string> = {
  HAS_ACTIVE_JABATAN:
    "Anggota masih memiliki jabatan aktif. Copot atau akhiri seluruh jabatan aktif sebelum mengeluarkan anggota.",
  CANNOT_REMOVE_SELF:
    "Anda tidak dapat memberhentikan akun keanggotaan Anda sendiri.",
  INVALID_STATUS:
    "Status tidak memenuhi syarat untuk aksi ini (anggota sudah Keluar atau jabatan sudah tidak Aktif).",
  ANGGOTA_NOT_FOUND: "Data anggota tidak ditemukan.",
  NOT_FOUND: "Data riwayat atau log tidak ditemukan.",
  INVALID_ID: "ID parameter tidak valid.",
  FORBIDDEN:
    "Anda tidak memiliki izin yang dibutuhkan untuk melihat atau melakukan aksi ini.",
  UNAUTHORIZED: "Sesi login telah berakhir. Silakan masuk kembali.",
  NETWORK_ERROR: "Tidak dapat menghubungi server. Periksa koneksi Anda.",
};

export function terjemahkanErrorAuditKeputusan(
  code?: string,
  fallback?: string,
): string {
  if (code && ERROR_MESSAGES_AUDIT_KEPUTUSAN[code]) {
    return ERROR_MESSAGES_AUDIT_KEPUTUSAN[code];
  }
  return fallback || "Terjadi kesalahan saat memproses permintaan.";
}

export function formatLabelEntitas(entitas: string): string {
  const key = entitas.trim().toLowerCase();
  if (ENTITAS_AUDIT_LABELS[key]) return ENTITAS_AUDIT_LABELS[key];
  return entitas || "—";
}

export function formatLabelAksi(aksi: string): string {
  const trimmed = aksi.trim();
  if (AKSI_AUDIT_LABELS[trimmed]) return AKSI_AUDIT_LABELS[trimmed];
  const upper = trimmed.toUpperCase();
  if (AKSI_AUDIT_LABELS[upper]) return AKSI_AUDIT_LABELS[upper];
  return trimmed || "—";
}

export function formatRingkasJson(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed || trimmed === "null") return "—";
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      return JSON.stringify(parsed, null, 2);
    } catch {
      return trimmed;
    }
  }
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export function filterRiwayatAnggota(
  items: readonly AnggotaHistoryItem[],
  tipe: "semua" | "audit" | "keputusan",
): AnggotaHistoryItem[] {
  if (tipe === "semua") return [...items];
  return items.filter((item) => item.tipe.toLowerCase() === tipe);
}
