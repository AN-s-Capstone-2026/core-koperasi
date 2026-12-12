import type { StatusAkunUser } from "@/types/admin-users";

export const STATUS_AKUN_OPSI: readonly StatusAkunUser[] = [
  "Aktif",
  "Nonaktif",
  "Locked",
  "Pending",
];

export const LABEL_STATUS_AKUN: Record<
  StatusAkunUser,
  { label: string; deskripsi: string; badgeClass: string; dotClass: string }
> = {
  Aktif: {
    label: "Aktif",
    deskripsi: "Akun dapat masuk dan mengakses fitur sesuai hak aksesnya.",
    badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
    dotClass: "bg-emerald-500",
  },
  Nonaktif: {
    label: "Nonaktif",
    deskripsi: "Akun dinonaktifkan pengurus dan tidak dapat digunakan untuk login.",
    badgeClass: "border-slate-200 bg-slate-100 text-slate-700",
    dotClass: "bg-slate-400",
  },
  Locked: {
    label: "Terkunci (Locked)",
    deskripsi: "Akun dikunci sementara untuk memblokir akses login.",
    badgeClass: "border-rose-200 bg-rose-50 text-rose-800",
    dotClass: "bg-rose-500",
  },
  Pending: {
    label: "Menunggu (Pending)",
    deskripsi: "Akun masih menunggu verifikasi awal sebelum aktif penuh.",
    badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
    dotClass: "bg-amber-500",
  },
};

export const ERROR_MESSAGES_ADMIN_USERS: Record<string, string> = {
  CANNOT_MODIFY_SELF: "Anda tidak dapat mengubah status akun Anda sendiri.",
  USER_NOT_FOUND: "Akun pengguna tidak ditemukan.",
  INVALID_STATUS:
    "Status akun harus berupa Aktif, Nonaktif, Locked, atau Pending.",
  MISSING_FIELD: "Status akun baru wajib dipilih.",
  INVALID_ID: "ID pengguna tidak valid.",
  FORBIDDEN:
    "Anda tidak memiliki izin untuk melihat atau mengelola akun pengguna.",
  UNAUTHORIZED: "Sesi login telah berakhir. Silakan masuk kembali.",
  NETWORK_ERROR: "Tidak dapat menghubungi server. Periksa koneksi Anda.",
};

export function terjemahkanErrorAdminUser(
  code?: string,
  fallback?: string,
): string {
  if (code && ERROR_MESSAGES_ADMIN_USERS[code]) {
    return ERROR_MESSAGES_ADMIN_USERS[code];
  }
  return fallback || "Terjadi kesalahan saat memproses data akun pengguna.";
}

export function getStatusAkunMeta(status: string): {
  label: string;
  deskripsi: string;
  badgeClass: string;
  dotClass: string;
} {
  if (
    status === "Aktif" ||
    status === "Nonaktif" ||
    status === "Locked" ||
    status === "Pending"
  ) {
    return LABEL_STATUS_AKUN[status];
  }
  return {
    label: status || "Tidak Diketahui",
    deskripsi: "Status akun khusus sistem.",
    badgeClass: "border-slate-200 bg-slate-100 text-slate-700",
    dotClass: "bg-slate-400",
  };
}

export function validasiUbahStatusUser(input: {
  currentUserId?: number | null;
  targetUserId: number;
  currentStatus: string;
  nextStatus: string;
}): string | null {
  if (!Number.isInteger(input.targetUserId) || input.targetUserId <= 0) {
    return "ID pengguna tidak valid.";
  }
  if (
    typeof input.currentUserId === "number" &&
    input.currentUserId > 0 &&
    input.currentUserId === input.targetUserId
  ) {
    return ERROR_MESSAGES_ADMIN_USERS.CANNOT_MODIFY_SELF;
  }
  if (
    !STATUS_AKUN_OPSI.includes(input.nextStatus as StatusAkunUser)
  ) {
    return ERROR_MESSAGES_ADMIN_USERS.INVALID_STATUS;
  }
  if (input.currentStatus === input.nextStatus) {
    return "Status akun yang dipilih sama dengan status saat ini.";
  }
  return null;
}
