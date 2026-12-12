/**
 * Peran (role) yang dikenal frontend untuk fitur Switch Role.
 *
 * Peran di sini HANYA dipakai untuk memilih tampilan/navigasi. Hak akses yang
 * sebenarnya tetap ditentukan backend (token + endpoint ter-scope koperasi),
 * jadi memiliki nilai `Role` tidak pernah memberi akses tambahan.
 */
export type Role = "Umum" | "Anggota" | "Pengurus" | "Pengelola" | "Pengawas";

export interface RoleInfo {
  role: Role;
  /**
   * Tujuan navigasi saat peran dipilih. `null` = dashboard peran ini belum
   * tersedia, sehingga opsi ditampilkan nonaktif ("Segera").
   */
  href: string | null;
}
