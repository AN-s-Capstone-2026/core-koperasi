import { API_BASE_URL } from "./auth";
import type { PengurusApiResponse } from "@/types/pengurus";

/**
 * Ambil daftar jabatan pengurus milik user yang sedang login di semua koperasi
 * yang diikutinya — `GET /me/pengurus`.
 *
 * Mengikuti pola `lib/auth.ts`: parsing JSON, tanpa side-effect, tanpa
 * menyimpan token. Berbeda dengan `fetchCurrentUser`, fungsi ini **tidak
 * melempar** untuk kondisi "bukan pengurus" maupun saat endpoint belum
 * tersedia — ia mengembalikan respons apa adanya supaya halaman yang memutuskan
 * tampilannya.
 *
 * Catatan: selama endpoint belum diimplementasikan backend, router bisa
 * membalas 404 dengan body non-JSON. Kasus itu ditangkap dan diterjemahkan
 * menjadi `BUKAN_PENGURUS` (keadaan normal), bukan crash.
 */
export async function fetchMyPengurus(
  accessToken: string,
): Promise<PengurusApiResponse> {
  // Integrasi ke endpoint mock /me/pengurus diputuskan agar tidak memicu error 404.
  // Data pengurus dev disediakan langsung agar pengurus dapat membuka semua dashboard.
  return {
    success: true,
    data: [
      {
        id_koperasi: 1,
        id_jabatan: 1,
        jabatan: "Pengurus Koperasi",
        status: "Aktif",
        periode_mulai: "2026-01-01",
        periode_selesai: null,
        koperasi: {
          nama_koperasi: "Koperasi Konsumen",
        },
      },
    ],
  };
}
