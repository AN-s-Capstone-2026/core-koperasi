export interface TugasAnggotaNavItem {
  id: string;
  label: string;
  href: string | null;
  badge: string | null;
}

export interface TugasAnggotaModule {
  id: string;
  slug:
    | "pendaftaran"
    | "dokumen"
    | "anggota"
    | "organisasi"
    | "hak-akses"
    | "audit-log"
    | "koperasi"
    | "simpanan"
    | "pengguna"
    | "shu"
    | "rat";
  label: string;
  title: string;
  subtitle: string;
  href: string;
  requiredPermissions: readonly string[];
}

export const TUGAS_ANGGOTA_MODULES: readonly TugasAnggotaModule[] = [
  {
    id: "tugas-pendaftaran",
    slug: "pendaftaran",
    label: "Verifikasi Pendaftaran",
    title: "Verifikasi Pendaftaran Anggota",
    subtitle:
      "Tinjau berkas calon anggota serta setujui atau tolak permohonan sesuai wewenang Anda.",
    href: "/dashboard/anggota/tugas/pendaftaran",
    requiredPermissions: ["pendaftaran.review"],
  },
  {
    id: "tugas-dokumen",
    slug: "dokumen",
    label: "Verifikasi Dokumen",
    title: "Verifikasi Dokumen",
    subtitle:
      "Validasi berkas identitas dan dokumen persyaratan sesuai kewenangan yang diberikan.",
    href: "/dashboard/anggota/tugas/dokumen",
    requiredPermissions: ["dokumen.verify"],
  },
  {
    id: "tugas-anggota",
    slug: "anggota",
    label: "Buku Anggota",
    title: "Buku Anggota",
    subtitle:
      "Pantau daftar anggota koperasi serta kelola status dan penugasan sesuai hak akses Anda.",
    href: "/dashboard/anggota/tugas/anggota",
    requiredPermissions: [
      "anggota.view.all",
      "anggota.manage",
      "anggota.update",
      "anggota.keluarkan",
    ],
  },
  {
    id: "tugas-organisasi",
    slug: "organisasi",
    label: "Organisasi & Unit",
    title: "Struktur Organisasi, Jenis Anggota & Unit",
    subtitle:
      "Pengaturan struktur jabatan, penugasan pengurus, dan kategori keanggotaan koperasi.",
    href: "/dashboard/anggota/tugas/organisasi",
    requiredPermissions: [
      "struktural.manage",
      "jabatan_anggota.assign",
      "jenis_anggota.manage",
    ],
  },
  {
    id: "tugas-hak-akses",
    slug: "hak-akses",
    label: "Hak Akses (RBAC)",
    title: "Manajemen Hak Akses (RBAC)",
    subtitle:
      "Tinjau atau kelola matriks permission jabatan, pengelola, jenis anggota, dan delegasi.",
    href: "/dashboard/anggota/tugas/hak-akses",
    requiredPermissions: ["hak_akses.view", "hak_akses.manage"],
  },
  {
    id: "tugas-audit-log",
    slug: "audit-log",
    label: "Audit & Keputusan",
    title: "Audit Log & Jejak Keputusan",
    subtitle:
      "Penelusuran rekam jejak audit sistem, keputusan jabatan, dan riwayat keanggotaan.",
    href: "/dashboard/anggota/tugas/audit-log",
    requiredPermissions: ["audit_log.view", "anggota.view.all"],
  },
  {
    id: "tugas-koperasi",
    slug: "koperasi",
    label: "Profil Koperasi",
    title: "Profil Koperasi",
    subtitle:
      "Perbarui data identitas, legalitas, dan kontak resmi koperasi.",
    href: "/dashboard/anggota/tugas/koperasi",
    requiredPermissions: ["koperasi.update"],
  },
  {
    id: "tugas-simpanan",
    slug: "simpanan",
    label: "Simpanan & Tagihan",
    title: "Simpanan & Tagihan",
    subtitle: "Kelola tagihan, transaksi, dan nominal sesuai wewenang Anda.",
    href: "/dashboard/anggota/tugas/simpanan",
    requiredPermissions: ["simpanan.view", "simpanan.record", "simpanan.config"],
  },
  {
    id: "tugas-pengguna",
    slug: "pengguna",
    label: "Manajemen Pengguna",
    title: "Manajemen Akun Pengguna",
    subtitle: "Pantau dan kelola akun sesuai wewenang Anda.",
    href: "/dashboard/anggota/tugas/pengguna",
    requiredPermissions: ["user.view.all", "user.manage"],
  },
  {
    id: "tugas-shu",
    slug: "shu",
    label: "Informasi SHU",
    title: "Informasi Dasar SHU",
    subtitle:
      "Pantau ringkasan usaha dan kontribusi anggota sebagai bahan rekonsiliasi SHU.",
    href: "/dashboard/anggota/tugas/shu",
    requiredPermissions: ["shu.view"],
  },
  {
    id: "tugas-rat",
    slug: "rat",
    label: "Kelola Rapat Anggota",
    title: "Pengelolaan Rapat Anggota Tahunan (RAT)",
    subtitle:
      "Kelola jadwal, status rapat, dan dokumen RAT sesuai wewenang yang diberikan.",
    href: "/dashboard/anggota/tugas/rat",
    requiredPermissions: ["rat.manage", "rat.document.manage", "rat.audit.view"],
  },
];

/**
 * Mengembalikan `true` bila daftar permission pengguna mengandung minimal
 * satu permission dari `required`.
 */
export function hasAnyPermission(
  userPermissions: readonly string[] | null | undefined,
  required: readonly string[],
): boolean {
  if (!Array.isArray(userPermissions) || userPermissions.length === 0) {
    return false;
  }
  return required.some((perm) => userPermissions.includes(perm));
}

/**
 * Menghasilkan daftar modul tugas tambahan yang terbuka bagi anggota
 * berdasarkan permission gabungan (`/me` -> `permissions`).
 */
export function getUnlockedTugasModules(
  userPermissions: readonly string[] | null | undefined,
): TugasAnggotaModule[] {
  return TUGAS_ANGGOTA_MODULES.filter((mod) =>
    hasAnyPermission(userPermissions, mod.requiredPermissions),
  );
}

/**
 * Menghasilkan item navigasi sidebar untuk bagian "Tugas & Wewenang"
 * pada `AnggotaShell`.
 */
export function getTugasNavItemsForPermissions(
  userPermissions: readonly string[] | null | undefined,
): TugasAnggotaNavItem[] {
  return getUnlockedTugasModules(userPermissions).map((mod) => ({
    id: mod.id,
    label: mod.label,
    href: mod.href,
    badge: null,
  }));
}

/**
 * Mengembalikan modul tugas berdasarkan `slug` URL.
 */
export function findTugasModuleBySlug(
  slug: TugasAnggotaModule["slug"],
): TugasAnggotaModule {
  const found = TUGAS_ANGGOTA_MODULES.find((mod) => mod.slug === slug);
  if (!found) {
    throw new Error(`Unknown tugas module slug: ${slug}`);
  }
  return found;
}

/**
 * Mencari aksi/halaman tugas yang dapat dibuka langsung oleh anggota
 * untuk satu kode permission tertentu.
 */
export function getTugasActionForPermission(
  kodePermission: string,
): { label: string; href: string; moduleId: string } | null {
  const mod = TUGAS_ANGGOTA_MODULES.find((m) =>
    m.requiredPermissions.includes(kodePermission),
  );
  if (!mod) return null;
  return {
    label: `Buka ${mod.label}`,
    href: mod.href,
    moduleId: mod.id,
  };
}
