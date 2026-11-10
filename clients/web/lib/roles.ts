import type { MeResponseData } from "@/types/auth";
import type { PengurusRingkas } from "@/types/pengurus";
import type { Role, RoleInfo } from "@/types/role";

/** Halaman tujuan tiap peran. `null` = dashboard belum ada. */
export const ROLE_HOME: Record<Role, string | null> = {
  Umum: "/dashboard",
  Anggota: "/dashboard/anggota",
  Pengurus: "/dashboard/pengurus",
  Pengelola: null, // belum ada dashboard & endpoint
  Pengawas: null, // belum ada dashboard
};

export const ROLE_DESKRIPSI: Record<Role, string> = {
  Umum: "Dashboard calon anggota / pendaftaran",
  Anggota: "Dashboard anggota koperasi & simpanan",
  Pengurus: "Verifikasi pendaftaran & buku anggota",
  Pengelola: "Operasional koperasi",
  Pengawas: "Pengawasan (lihat data & laporan)",
};

/**
 * Menurut data dictionary, Pengawas adalah JABATAN (`Ketua Pengawas`,
 * `Anggota Pengawas`) pada tabel JABATAN_ANGGOTA, bukan tabel tersendiri.
 */
function adalahJabatanPengawas(namaJabatan: string): boolean {
  return /pengawas/i.test(namaJabatan);
}

/**
 * Turunkan daftar peran yang dapat diakses user di dev & produksi.
 * Untuk kemudahan pengujian di mode pengembangan (development), seluruh dashboard
 * (Umum, Anggota, Pengurus) dibuka agar dapat diuji oleh user yang sedang login.
 */
export function turunkanRole(daftar?: PengurusRingkas[]): RoleInfo[] {
  return [
    { role: "Umum", href: ROLE_HOME.Umum },
    { role: "Anggota", href: ROLE_HOME.Anggota },
    { role: "Pengurus", href: ROLE_HOME.Pengurus },
  ];
}

/**
 * Turunkan daftar peran dari respons GET /me (MeResponseData).
 * Membuka seluruh peran dashboard (Umum, Anggota, Pengurus) untuk pengujian.
 */
export function turunkanRoleDariUser(user: MeResponseData | null): RoleInfo[] {
  if (!user) return [];
  return [
    { role: "Umum", href: ROLE_HOME.Umum },
    { role: "Anggota", href: ROLE_HOME.Anggota },
    { role: "Pengurus", href: ROLE_HOME.Pengurus },
  ];
}
