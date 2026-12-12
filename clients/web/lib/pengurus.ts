import { API_BASE_URL } from "./auth";
import type { PengurusApiResponse } from "@/types/pengurus";

/** Bentuk error standar agar UI tidak perlu try/catch. */
function gagalJaringan(): PengurusApiResponse {
  return {
    success: false,
    error: {
      code: "NETWORK_ERROR",
      message: "Tidak dapat menghubungi server. Periksa koneksi Anda.",
    },
  };
}

/**
 * Ambil daftar jabatan pengurus milik user yang sedang login
 * (`GET /me/pengurus`, docs/api/06-pengurus-endpoints.md #1).
 *
 * Identitas dan koperasi diturunkan server dari sesi; klien tidak mengirim
 * `id_koperasi` maupun `id_jabatan`. Respons dikembalikan apa adanya supaya
 * halaman yang memutuskan tampilannya, termasuk keadaan normal "bukan
 * pengurus" (array kosong) dan sesi kedaluwarsa (401).
 */
export async function fetchMyPengurus(
  accessToken: string,
): Promise<PengurusApiResponse> {
  try {
    const response = await fetch(`${API_BASE_URL}/me/pengurus`, {
      method: "GET",
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (response.status === 401) {
      return {
        success: false,
        error: {
          code: "UNAUTHORIZED",
          message: "Sesi berakhir. Silakan masuk kembali.",
        },
      };
    }

    const body = (await response.json()) as PengurusApiResponse;
    return body;
  } catch {
    return gagalJaringan();
  }
}
