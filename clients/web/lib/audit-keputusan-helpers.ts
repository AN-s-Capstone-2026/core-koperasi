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

export interface DetailFieldItem {
  key: string;
  label: string;
  value: string;
}

const DETAIL_KEY_LABELS: Record<string, string> = {
  dasar: "Dasar Keputusan",
  status: "Status",
  catatan: "Catatan",
  alasan: "Alasan",
  keterangan: "Keterangan",
  id_jabatan: "ID Jabatan",
  nama_jabatan: "Jabatan",
  no_sk: "Nomor SK",
  nomor_sk: "Nomor SK",
  tanggal_sk: "Tanggal SK",
  periode_mulai: "Periode Mulai",
  periode_selesai: "Periode Selesai",
  status_keanggotaan: "Status Keanggotaan",
  no_anggota: "No. Anggota",
  tanggal_keluar: "Tanggal Keluar",
  tanggal_bergabung: "Tanggal Bergabung",
  id_peran: "ID Peran",
  nama_peran: "Peran",
  id_unit_kerja: "ID Unit Kerja",
  nama_unit: "Unit Usaha",
  id_jenis_anggota: "ID Jenis Anggota",
  nama_jenis: "Jenis Anggota",
};

const DETAIL_VALUE_LABELS: Record<string, string> = {
  sementara: "Sementara",
  definitif: "Definitif",
  final: "Final",
  disetujui: "Disetujui",
  ditolak: "Ditolak",
  bootstrap: "Bootstrap (Pengurus Pertama)",
  rat: "Rapat Anggota Tahunan (RAT)",
};

function labelDariKey(key: string): string {
  const lower = key.trim().toLowerCase();
  if (DETAIL_KEY_LABELS[lower]) return DETAIL_KEY_LABELS[lower];
  return lower
    .split("_")
    .filter(Boolean)
    .map((part) => (part === "id" ? "ID" : part === "sk" ? "SK" : part.charAt(0).toUpperCase() + part.slice(1)))
    .join(" ");
}

function formatNilaiDetail(key: string, value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "boolean") return value ? "Ya" : "Tidak";
  if (typeof value === "number") return String(value);
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return "—";
    const lowerKey = key.trim().toLowerCase();
    if (lowerKey === "status" || lowerKey === "dasar") {
      return DETAIL_VALUE_LABELS[trimmed.toLowerCase()] ?? trimmed;
    }
    return trimmed;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return "—";
    return value
      .map((item) =>
        item && typeof item === "object" ? JSON.stringify(item) : String(item),
      )
      .join(", ");
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/**
 * Mengubah objek atau string JSON (`data_lama` / `data_baru`) menjadi daftar
 * pasangan label–nilai berbahasa Indonesia agar dapat ditampilkan sebagai UI
 * terstruktur, bukan blok JSON mentah.
 */
export function ekstrakPasanganDetail(value: unknown): DetailFieldItem[] {
  if (value === null || value === undefined) return [];
  let parsed: unknown = value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed || trimmed === "null") return [];
    try {
      parsed = JSON.parse(trimmed) as unknown;
    } catch {
      return [{ key: "nilai", label: "Keterangan", value: trimmed }];
    }
  }
  if (parsed === null || parsed === undefined) return [];
  if (typeof parsed !== "object" || Array.isArray(parsed)) {
    return [{ key: "nilai", label: "Detail", value: formatNilaiDetail("nilai", parsed) }];
  }
  const entries = Object.entries(parsed as Record<string, unknown>);
  return entries.map(([key, val]) => ({
    key,
    label: labelDariKey(key),
    value: formatNilaiDetail(key, val),
  }));
}

export function filterRiwayatAnggota(
  items: readonly AnggotaHistoryItem[],
  tipe: "semua" | "audit" | "keputusan",
): AnggotaHistoryItem[] {
  if (tipe === "semua") return [...items];
  return items.filter((item) => item.tipe.toLowerCase() === tipe);
}
