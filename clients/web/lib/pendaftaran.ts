import { API_BASE_URL } from "./auth";
import type {
  KonfigurasiApiResponse,
  KonfigurasiPendaftaran,
  PendaftaranAksiApiResponse,
  PendaftaranDetailApiResponse,
  PendaftaranListApiResponse,
  PendaftaranStatus,
} from "@/types/pendaftaran";

/**
 * Klien API area pengurus — pendaftaran anggota.
 *
 * Mengikuti pola `lib/auth.ts` dan `lib/pengurus.ts`: parsing JSON, tanpa
 * side-effect, tanpa menyimpan token. Semua fungsi mengembalikan respons apa
 * adanya agar halaman yang memutuskan tampilannya.
 *
 * Setiap fungsi menormalkan kegagalan jaringan / body non-JSON menjadi bentuk
 * error standar, sehingga pemanggil tidak perlu try/catch di lapisan UI.
 */

/** Hasil permintaan mentah; `null` menandai kegagalan jaringan. */
type HasilPermintaan = Response | null;

/** Kegagalan jaringan dalam bentuk respons error standar. */
function gagalJaringan<T>(): T {
  return {
    success: false,
    error: {
      code: "NETWORK_ERROR",
      message: "Tidak dapat menghubungi server. Periksa koneksi Anda.",
    },
  } as unknown as T;
}

/** Bungkus `fetch` agar kegagalan jaringan tidak melempar ke UI. */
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

/** Normalkan kegagalan fetch / body non-JSON menjadi bentuk error standar. */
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

/* ============================================================
 * Konfigurasi Pendaftaran
 * ============================================================ */

export async function fetchKonfigurasiPendaftaran(
  accessToken: string,
  idKoperasi: number,
): Promise<KonfigurasiApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/pendaftaran/konfigurasi`,
    accessToken,
    { method: "GET" },
  );
  return safeJson<KonfigurasiApiResponse>(hasil);
}

export async function simpanKonfigurasiPendaftaran(
  accessToken: string,
  idKoperasi: number,
  payload: KonfigurasiPendaftaran,
): Promise<KonfigurasiApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/pendaftaran/konfigurasi`,
    accessToken,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
  return safeJson<KonfigurasiApiResponse>(hasil);
}

/* ============================================================
 * Verifikasi Pendaftaran
 * ============================================================ */

export async function fetchDaftarPendaftaran(
  accessToken: string,
  idKoperasi: number,
  status?: PendaftaranStatus | "Semua",
): Promise<PendaftaranListApiResponse> {
  const query =
    status && status !== "Semua" ? `?status=${encodeURIComponent(status)}` : "";
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/pendaftaran${query}`,
    accessToken,
    { method: "GET" },
  );
  return safeJson<PendaftaranListApiResponse>(hasil);
}

export async function fetchDetailPendaftaran(
  accessToken: string,
  idKoperasi: number,
  idPendaftaran: number,
): Promise<PendaftaranDetailApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/pendaftaran/${idPendaftaran}`,
    accessToken,
    { method: "GET" },
  );
  return safeJson<PendaftaranDetailApiResponse>(hasil);
}

/** Ubah status formulir (dipakai untuk `Diajukan` → `Ditinjau`). */
export async function ubahStatusPendaftaran(
  accessToken: string,
  idKoperasi: number,
  idPendaftaran: number,
  status: PendaftaranStatus,
): Promise<PendaftaranAksiApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/pendaftaran/${idPendaftaran}/status`,
    accessToken,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    },
  );
  return safeJson<PendaftaranAksiApiResponse>(hasil);
}

export async function setujuiPendaftaran(
  accessToken: string,
  idKoperasi: number,
  idPendaftaran: number,
): Promise<PendaftaranAksiApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/pendaftaran/${idPendaftaran}/setujui`,
    accessToken,
    { method: "POST" },
  );
  return safeJson<PendaftaranAksiApiResponse>(hasil);
}

export async function tolakPendaftaran(
  accessToken: string,
  idKoperasi: number,
  idPendaftaran: number,
  alasan: string,
): Promise<PendaftaranAksiApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/pendaftaran/${idPendaftaran}/tolak`,
    accessToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ alasan }),
    },
  );
  return safeJson<PendaftaranAksiApiResponse>(hasil);
}

/**
 * Ambil isi berkas sebagai blob URL untuk pratinjau / unduh.
 * Mengembalikan `null` bila gagal.
 */
export async function fetchBerkasBlobUrl(
  accessToken: string,
  idBerkas: number,
): Promise<string | null> {
  const hasil = await request(
    `${API_BASE_URL}/berkas/${idBerkas}`,
    accessToken,
    { method: "GET" },
  );

  if (hasil === null || !hasil.ok) return null;

  try {
    const blob = await hasil.blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}
