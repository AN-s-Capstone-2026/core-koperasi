import type { MeResponseData } from "@/types/auth";
import type { MeAnggotaData } from "@/types/koperasi";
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
export function adalahJabatanPengawas(namaJabatan: string): boolean {
  return /pengawas/i.test(namaJabatan);
}

/**
 * Daftar seluruh peran yang tersedia pada pemilih peran bagi akun Pengurus.
 */
function semuaPeranDashboard(): RoleInfo[] {
  return [
    { role: "Umum", href: ROLE_HOME.Umum },
    { role: "Anggota", href: ROLE_HOME.Anggota },
    { role: "Pengurus", href: ROLE_HOME.Pengurus },
  ];
}

/**
 * Menentukan apakah akun yang login benar-benar merupakan Pengurus aktif
 * berdasarkan data asli server (`GET /me`: `jabatan` aktif non-pengawas
 * atau `is_pengurus`).
 */
export function adalahAkunPengurus(user: MeResponseData | null): boolean {
  if (!user) return false;
  const jabatanAktif = (user.jabatan ?? []).filter(
    (j) => !j.status || j.status === "Aktif",
  );
  if (jabatanAktif.length > 0) {
    return jabatanAktif.some((j) => !adalahJabatanPengawas(j.nama_jabatan));
  }
  return Boolean(user.is_pengurus);
}

/**
 * Menentukan apakah akun sudah berstatus anggota aktif koperasi.
 * Prioritas pada data `GET /me/anggota`; fallback ke `user.is_anggota`.
 */
export function adalahAkunAnggota(
  user: MeResponseData | null,
  meAnggota?: MeAnggotaData | null,
): boolean {
  if (!user) return false;
  if (meAnggota) {
    return meAnggota.status_keanggotaan === "Aktif";
  }
  return user.is_anggota === true;
}

/**
 * Area Anggota (`/dashboard/anggota/*`) dapat diakses oleh anggota aktif
 * maupun pengurus aktif (yang berpindah tampilan melalui RoleSwitcher).
 */
export function bolehAksesAreaAnggota(
  user: MeResponseData | null,
  meAnggota?: MeAnggotaData | null,
): boolean {
  return adalahAkunAnggota(user, meAnggota) || adalahAkunPengurus(user);
}

/**
 * Menentukan rute dashboard awal setelah login sesuai peran akun:
 * Pengurus → `/dashboard/pengurus`, Anggota aktif → `/dashboard/anggota`,
 * pengguna umum/baru → `/dashboard`.
 */
export function tujuanDashboardSetelahLogin(
  user: MeResponseData | null,
  meAnggota?: MeAnggotaData | null,
): string {
  if (adalahAkunPengurus(user)) {
    return "/dashboard/pengurus";
  }
  if (adalahAkunAnggota(user, meAnggota)) {
    return "/dashboard/anggota";
  }
  return "/dashboard";
}

/**
 * Turunkan daftar peran untuk pemilih peran dari daftar jabatan pengurus.
 * Hanya mengembalikan opsi ganti peran bila ada jabatan Pengurus aktif
 * (bukan Pengawas).
 */
export function turunkanRole(daftar: PengurusRingkas[] = []): RoleInfo[] {
  const aktif = daftar.filter((p) => p.status === "Aktif");
  const adaPengurus = aktif.some((p) => !adalahJabatanPengawas(p.jabatan));
  return adaPengurus ? semuaPeranDashboard() : [];
}

/**
 * Turunkan daftar peran dari respons `GET /me` (`MeResponseData`).
 * Fitur ganti role (Pengurus / Anggota / Umum) hanya dibuka untuk user yang
 * login dengan akun Pengurus.
 */
export function turunkanRoleDariUser(user: MeResponseData | null): RoleInfo[] {
  return adalahAkunPengurus(user) ? semuaPeranDashboard() : [];
}
