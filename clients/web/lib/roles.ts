import type { MeResponseData } from "@/types/auth";
import type { MeAnggotaData } from "@/types/koperasi";
import type { PengurusRingkas } from "@/types/pengurus";
import type { Role, RoleInfo } from "@/types/role";

/** Halaman tujuan tiap peran. `null` = dashboard belum ada. */
export const ROLE_HOME: Record<Role, string | null> = {
  Umum: "/dashboard",
  Anggota: "/dashboard/anggota",
  Pengurus: "/dashboard/pengurus",
  Pengelola: "/dashboard/pengelola",
  Pengawas: "/dashboard/pengawas/rapat",
};

export const ROLE_DESKRIPSI: Record<Role, string> = {
  Umum: "Dashboard calon anggota / pendaftaran",
  Anggota: "Dashboard anggota koperasi",
  Pengurus: "Verifikasi & buku anggota",
  Pengelola: "Operasional unit usaha",
  Pengawas: "Pengawasan (lihat data & laporan)",
};

/**
 * Menurut data dictionary, Pengawas adalah JABATAN (`Ketua Pengawas`,
 * `Anggota Pengawas`) pada tabel JABATAN_ANGGOTA, bukan tabel tersendiri.
 */
export function adalahJabatanPengawas(namaJabatan: string): boolean {
  return /pengawas/i.test(namaJabatan);
}

export function adalahAkunPengurus(user: MeResponseData | null): boolean {
  if (!user) return false;
  const jabatanAktif = (user.jabatan ?? []).filter(
    (jabatan) => !jabatan.status || jabatan.status === "Aktif",
  );
  if (jabatanAktif.length > 0) {
    return jabatanAktif.some(
      (jabatan) => !adalahJabatanPengawas(jabatan.nama_jabatan),
    );
  }
  return user.is_pengurus === true;
}

export function adalahAkunAnggota(
  user: MeResponseData | null,
  meAnggota?: MeAnggotaData | null,
): boolean {
  if (!user) return false;
  if (meAnggota) return meAnggota.status_keanggotaan === "Aktif";
  return user.is_anggota === true;
}

export function bolehAksesAreaAnggota(
  user: MeResponseData | null,
  meAnggota?: MeAnggotaData | null,
): boolean {
  return adalahAkunAnggota(user, meAnggota) || adalahAkunPengurus(user);
}

export function tujuanDashboardSetelahLogin(
  user: MeResponseData | null,
  meAnggota?: MeAnggotaData | null,
): string {
  if (adalahAkunPengurus(user)) return "/dashboard/pengurus";
  if (adalahAkunAnggota(user, meAnggota)) return "/dashboard/anggota";
  return "/dashboard";
}

/**
 * Turunkan daftar peran yang SAH dari jabatan yang dikirim server
 * (`GET /me/pengurus`). Fungsi ini tidak pernah menambah peran di luar yang
 * dibuktikan data:
 *
 * - Hanya jabatan berstatus `Aktif` yang dihitung.
 * - Anggota: semua pemegang jabatan otomatis anggota (aturan bisnis).
 * - Pengurus: ada jabatan aktif selain pengawas.
 * - Pengawas: ada jabatan pengawas aktif, DAN tidak merangkap pengurus.
 *   Pengurus tidak boleh menjadi pengawas, jadi bila data memuat keduanya
 *   (anomali), peran Pengawas disembunyikan, bukan dibuka.
 * - Pengelola: belum ada endpoint, jadi belum pernah muncul.
 *
 * Daftar kosong berarti tidak ada peran tambahan yang bisa dibuktikan.
 */
export function turunkanRole(daftar: PengurusRingkas[]): RoleInfo[] {
  const aktif = daftar.filter((p) => p.status === "Aktif");
  if (aktif.length === 0) return [];

  const adaPengurus = aktif.some((p) => !adalahJabatanPengawas(p.jabatan));
  const adaPengawas = aktif.some((p) => adalahJabatanPengawas(p.jabatan));

  const hasil: RoleInfo[] = [{ role: "Anggota", href: ROLE_HOME.Anggota }];
  if (adaPengurus) {
    hasil.push({ role: "Pengurus", href: ROLE_HOME.Pengurus });
  }
  if (adaPengawas && !adaPengurus) {
    hasil.push({ role: "Pengawas", href: ROLE_HOME.Pengawas });
  }
  return hasil;
}

/**
 * Turunkan daftar peran dari respons GET /me (MeResponseData).
 * Menggunakan field `jabatan`, `is_pengurus`, dan `is_anggota`.
 */
export function turunkanRoleDariUser(user: MeResponseData | null): RoleInfo[] {
  if (!user) return [];

  const hasil: RoleInfo[] = [];

  if (user.is_anggota) {
    hasil.push({ role: "Anggota", href: ROLE_HOME.Anggota });
  }
  if (user.is_pengurus) {
    hasil.push({ role: "Pengurus", href: ROLE_HOME.Pengurus });
  }
  if (user.is_pengawas) {
    hasil.push({ role: "Pengawas", href: ROLE_HOME.Pengawas });
  }
  if (user.is_pengelola) {
    hasil.push({ role: "Pengelola", href: ROLE_HOME.Pengelola });
  }

  return hasil;
}

export function memilikiRole(roles: RoleInfo[], requiredRole: Role): boolean {
  return roles.some((item) => item.role === requiredRole);
}

/** Tujuan default saat login atau saat URL dashboard tidak diizinkan. */
export function berandaRoleUtama(roles: RoleInfo[]): string {
  const prioritas: Role[] = ["Pengurus", "Pengawas", "Pengelola", "Anggota"];
  for (const role of prioritas) {
    const match = roles.find((item) => item.role === role && item.href);
    if (match?.href) return match.href;
  }
  return "/dashboard";
}

export function tujuanGuardDashboard(
  roles: RoleInfo[],
  requiredRole: Role | null,
  redirectFromGeneral = false,
): string | null {
  if (requiredRole && !memilikiRole(roles, requiredRole)) {
    return berandaRoleUtama(roles);
  }
  if (!requiredRole && redirectFromGeneral && roles.length > 0) {
    return berandaRoleUtama(roles);
  }
  return null;
}
