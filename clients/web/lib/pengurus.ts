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
  const response = await fetch(`${API_BASE_URL}/me/pengurus`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  try {
    return (await response.json()) as PengurusApiResponse;
  } catch {
    // Body bukan JSON (mis. 404 text/plain dari router saat endpoint belum ada,
    // atau 502 dari proxy). Terjemahkan ke bentuk yang aman dikonsumsi UI.
    return {
      success: false,
      error: {
        code: response.status === 404 ? "BUKAN_PENGURUS" : "INTERNAL_ERROR",
        message:
          response.status === 404
            ? "Anda tidak terdaftar sebagai pengurus koperasi mana pun"
            : "Gagal mengambil data pengurus.",
      },
    };
  }
}
