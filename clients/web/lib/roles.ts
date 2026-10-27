import type { PengurusRingkas } from "@/types/pengurus";
import type { Role, RoleInfo } from "@/types/role";

/** Halaman tujuan tiap peran. `null` = dashboard belum ada. */
export const ROLE_HOME: Record<Role, string | null> = {
  Anggota: "/dashboard/anggota",
  Pengurus: "/dashboard/pengurus",
  Pengelola: null, // belum ada dashboard & endpoint
  Pengawas: null, // belum ada dashboard
};

export const ROLE_DESKRIPSI: Record<Role, string> = {
  Anggota: "Dashboard anggota koperasi",
  Pengurus: "Verifikasi & buku anggota",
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
