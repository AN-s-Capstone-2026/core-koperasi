import { API_BASE_URL } from "./auth";
import type {
  DokumenAksiApiResponse,
  DokumenDetailApiResponse,
  DokumenListApiResponse,
  DokumenUploadApiResponse,
  DokumenUploadPayload,
} from "@/types/dokumen";

type HasilPermintaan = Response | null;

function gagalJaringan<T>(): T {
  return {
    success: false,
    error: {
      code: "NETWORK_ERROR",
      message: "Tidak dapat menghubungi server. Periksa koneksi Anda.",
    },
  } as unknown as T;
}

async function request(
  url: string,
  accessToken: string,
  init?: RequestInit,
): Promise<HasilPermintaan> {
  try {
    return await fetch(url, {
      ...init,
      headers: {
        ...(init?.headers ?? {}),
        Authorization: `Bearer ${accessToken}`,
      },
    });
  } catch {
    return null;
  }
}

async function safeJson<T extends { success: boolean }>(
  hasil: HasilPermintaan,
): Promise<T> {
  if (hasil === null) return gagalJaringan<T>();

  try {
    return (await hasil.json()) as T;
  } catch {
    return {
      success: false,
      error: {
        code: hasil.status === 404 ? "NOT_FOUND" : "INTERNAL_ERROR",
        message: "Gagal membaca respons server.",
      },
    } as unknown as T;
  }
}

/**
 * Mengambil daftar dokumen yang dimiliki oleh user saat ini.
 * Mendukung filter jenis dokumen dan status aktif.
 */
export async function fetchDaftarDokumen(
  accessToken: string,
  filter?: { jenis?: string; status_aktif?: boolean },
): Promise<DokumenListApiResponse> {
  const params = new URLSearchParams();
  if (filter?.jenis) {
    params.append("jenis", filter.jenis);
  }
  if (filter?.status_aktif !== undefined) {
    params.append("status_aktif", String(filter.status_aktif));
  }

  const query = params.toString() ? `?${params.toString()}` : "";
  const hasil = await request(`${API_BASE_URL}/dokumen${query}`, accessToken, {
    method: "GET",
  });
  return safeJson<DokumenListApiResponse>(hasil);
}

/**
 * Mengambil detail satu dokumen beserta URL preview.
 */
export async function fetchDokumenById(
  accessToken: string,
  idDokumen: number,
): Promise<DokumenDetailApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/dokumen/${idDokumen}`,
    accessToken,
    { method: "GET" },
  );
  return safeJson<DokumenDetailApiResponse>(hasil);
}

/**
 * Mengunggah dokumen baru via multipart/form-data.
 * Jika dokumen dengan jenis yang sama sudah ada, dokumen lama akan dinonaktifkan
 * dan dokumen baru akan disimpan dengan status Pending.
 */
export async function uploadDokumen(
  accessToken: string,
  payload: DokumenUploadPayload,
): Promise<DokumenUploadApiResponse> {
  const formData = new FormData();
  formData.append("file", payload.file);
  formData.append("jenis", payload.jenis);
  formData.append("tujuan", payload.tujuan);
  if (payload.idPendaftaran) {
    formData.append("id_pendaftaran", String(payload.idPendaftaran));
  }

  // Penting: Jangan atur Content-Type manual agar boundary otomatis dibuat browser
  const hasil = await request(`${API_BASE_URL}/dokumen/upload`, accessToken, {
    method: "POST",
    body: formData,
  });
  return safeJson<DokumenUploadApiResponse>(hasil);
}

/**
 * Menghapus dokumen yang belum diverifikasi (status Pending).
 * Dokumen yang sudah diterima/diverifikasi tidak dapat dihapus.
 */
export async function hapusDokumen(
  accessToken: string,
  idDokumen: number,
): Promise<DokumenAksiApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/dokumen/${idDokumen}`,
    accessToken,
    { method: "DELETE" },
  );
  return safeJson<DokumenAksiApiResponse>(hasil);
}
/**
 * Verifikasi dokumen sebagai 'Diterima' atau 'Ditolak' (khusus pengurus/reviewer).
 * Endpoint: POST /dokumen/:id/verify
 */
export async function verifikasiDokumen(
  accessToken: string,
  idDokumen: number,
  status: "Diterima" | "Ditolak",
  catatan?: string,
): Promise<DokumenAksiApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/dokumen/${idDokumen}/verify`,
    accessToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status,
        ...(catatan ? { catatan } : {}),
      }),
    },
  );
  return safeJson<DokumenAksiApiResponse>(hasil);
}
