import { API_BASE_URL } from "./auth";
import type { ApiSuccessResponse, ApiErrorResponse } from "@/types/auth";
import type {
  KonfigurasiApiResponse,
  KonfigurasiPendaftaran,
  PendaftaranAksiApiResponse,
  PendaftaranDetailApiResponse,
  
  PendaftaranListApiResponse,
  PendaftaranStatus,
  JenisAnggotaApiResponse,
  PendaftaranAnggotaCreateApiResponse,
  PendaftaranAnggotaListApiResponse,
  PendaftaranAnggotaDetailApiResponse,
  SetujuiPendaftaranPayload,
} from "@/types/pendaftaran";

/**
 * Klien API pendaftaran anggota (Pengurus & Calon Anggota Umum).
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
  accessToken?: string,
  init?: RequestInit,
): Promise<HasilPermintaan> {
  try {
    const headers: Record<string, string> = {
      ...((init?.headers as Record<string, string>) ?? {}),
    };
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }
    const res = await fetch(url, {
      ...init,
      headers,
    });
    if (!res.ok) {
      console.warn(`[API WARN] ${init?.method ?? "GET"} ${url} returned ${res.status}`);
    }
    return res;
  } catch (err) {
    console.error(`[API NETWORK ERROR] ${init?.method ?? "GET"} ${url}:`, err);
    return null;
  }
}

/** Normalkan kegagalan fetch / body non-JSON menjadi bentuk error standar. */
async function safeJson<T extends { success: boolean }>(
  hasil: HasilPermintaan,
): Promise<T> {
  if (hasil === null) return gagalJaringan<T>();

  const rawText = await hasil.text();
  try {
    const json = JSON.parse(rawText) as T;
    if (!hasil.ok) {
      console.error(`[API ERROR ${hasil.status}] Body:`, json);
    }
    return json;
  } catch {
    console.error(`[API ERROR ${hasil.status} Non-JSON Response]:`, rawText);
    return {
      success: false,
      error: {
        code: hasil.status === 404 ? "NOT_FOUND" : "INTERNAL_ERROR",
        message: rawText || `Server mengembalikan status ${hasil.status}`,
      },
    } as unknown as T;
  }
}

/* ============================================================
 * Konfigurasi Pendaftaran (Legacy / Pengurus)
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
 * Verifikasi Pendaftaran (Legacy / Pengurus)
 * ============================================================ */

export async function fetchDaftarPendaftaran(
  accessToken: string,
  idKoperasi?: number,
  status?: string | "Semua",
): Promise<PendaftaranListApiResponse> {
  const query =
    status && status !== "Semua" ? `?status=${encodeURIComponent(status)}` : "";
  const hasil = await request(
    `${API_BASE_URL}/pendaftaran-anggota${query}`,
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
    `${API_BASE_URL}/pendaftaran-anggota/${idPendaftaran}`,
    accessToken,
    { method: "GET" },
  );
  return safeJson<PendaftaranDetailApiResponse>(hasil);
}

/** Ubah status formulir (dipakai untuk `Diajukan` → `In_Review`). */
export async function ubahStatusPendaftaran(
  accessToken: string,
  idKoperasi: number,
  idPendaftaran: number,
  status: string,
): Promise<PendaftaranAksiApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/pendaftaran-anggota/${idPendaftaran}/status`,
    accessToken,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: status === "Ditinjau" ? "In_Review" : status,
      }),
    },
  );
  return safeJson<PendaftaranAksiApiResponse>(hasil);
}

export async function setujuiPendaftaran(
  accessToken: string,
  idKoperasi: number,
  idPendaftaran: number,
  payload?: SetujuiPendaftaranPayload,
): Promise<PendaftaranAksiApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/pendaftaran-anggota/${idPendaftaran}/setujui`,
    accessToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload ?? {}),
    },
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
    `${API_BASE_URL}/pendaftaran-anggota/${idPendaftaran}/tolak`,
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

/* ============================================================
 * Alur Pendaftaran Anggota Pengguna Umum (Fase 8)
 * ============================================================ */

/**
 * Mengambil daftar jenis anggota yang aktif (publik).
 */
export async function fetchDaftarJenisAnggota(
  accessToken?: string,
): Promise<JenisAnggotaApiResponse> {
  const hasil = await request(`${API_BASE_URL}/jenis-anggota`, accessToken, {
    method: "GET",
  });
  return safeJson<JenisAnggotaApiResponse>(hasil);
}

/**
 * Membuat draft pendaftaran anggota baru (T-937).
 * Syarat:
 * 1. Profil individu lengkap (NIK, nama, TTL, JK, kota, kec, desa, RT/RW, minimal 1 no telepon).
 * 2. KTP dan KK aktif berstatus Diterima.
 * 3. Belum memiliki permohonan pendaftaran aktif.
 */
export async function buatDraftPendaftaran(
  accessToken: string,
  idJenisAnggota: number,
): Promise<PendaftaranAnggotaCreateApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/pendaftaran-anggota`,
    accessToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id_jenis_anggota: idJenisAnggota }),
    },
  );
  return safeJson<PendaftaranAnggotaCreateApiResponse>(hasil);
}

/**
 * Mengambil daftar pendaftaran milik pengguna saat ini (T-938).
 */
export async function fetchRiwayatPendaftaranSaya(
  accessToken: string,
  filter?: { status?: string; page?: number; limit?: number },
): Promise<PendaftaranAnggotaListApiResponse> {
  const params = new URLSearchParams();
  if (filter?.status) params.append("status", filter.status);
  if (filter?.page) params.append("page", String(filter.page));
  if (filter?.limit) params.append("limit", String(filter.limit));

  const query = params.toString() ? `?${params.toString()}` : "";
  const hasil = await request(
    `${API_BASE_URL}/pendaftaran-anggota${query}`,
    accessToken,
    { method: "GET" },
  );
  return safeJson<PendaftaranAnggotaListApiResponse>(hasil);
}

/**
 * Mengambil detail pendaftaran anggota berdasarkan ID (T-939).
 */
export async function fetchDetailPendaftaranSaya(
  accessToken: string,
  idPendaftaran: number,
): Promise<PendaftaranAnggotaDetailApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/pendaftaran-anggota/${idPendaftaran}`,
    accessToken,
    { method: "GET" },
  );
  return safeJson<PendaftaranAnggotaDetailApiResponse>(hasil);
}

/**
 * Mengirimkan permohonan pendaftaran ke pengurus (T-940).
 * Status berubah dari 'Draft' atau 'Revision' menjadi 'Submitted'.
 */
export async function submitPengajuanPendaftaran(
  accessToken: string,
  idPendaftaran: number,
): Promise<PendaftaranAksiApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/pendaftaran-anggota/${idPendaftaran}/submit`,
    accessToken,
    { method: "POST" },
  );
  return safeJson<PendaftaranAksiApiResponse>(hasil);
}

/**
 * Membatalkan / menghapus permohonan pendaftaran (T-942).
 * Hanya dapat dilakukan untuk permohonan dengan status 'Draft', 'Submitted', atau 'Revision'.
 */
export async function batalkanPendaftaranSaya(
  accessToken: string,
  idPendaftaran: number,
): Promise<PendaftaranAksiApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/pendaftaran-anggota/${idPendaftaran}`,
    accessToken,
    { method: "DELETE" },
  );
  return safeJson<PendaftaranAksiApiResponse>(hasil);
}

/* ============================================================
 * Operasi Verifikasi & Persetujuan Pengurus (Fase 8 / OpenAPI)
 * ============================================================ */

/**
 * Mengambil seluruh pendaftaran anggota bagi pengurus (T-938).
 */
export async function fetchDaftarPendaftaranPengurus(
  accessToken: string,
  filter?: { status?: string; page?: number; limit?: number },
): Promise<PendaftaranAnggotaListApiResponse> {
  const params = new URLSearchParams();
  if (filter?.status && filter.status !== "Semua") {
    params.append("status", filter.status);
  }
  if (filter?.page) params.append("page", String(filter.page));
  if (filter?.limit) params.append("limit", String(filter.limit));

  const query = params.toString() ? `?${params.toString()}` : "";
  const hasil = await request(
    `${API_BASE_URL}/pendaftaran-anggota${query}`,
    accessToken,
    { method: "GET" },
  );
  return safeJson<PendaftaranAnggotaListApiResponse>(hasil);
}

/**
 * Mengambil detail permohonan pendaftaran anggota bagi pengurus (T-939).
 */
export async function fetchDetailPendaftaranPengurus(
  accessToken: string,
  idPendaftaran: number,
): Promise<PendaftaranAnggotaDetailApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/pendaftaran-anggota/${idPendaftaran}`,
    accessToken,
    { method: "GET" },
  );
  return safeJson<PendaftaranAnggotaDetailApiResponse>(hasil);
}

/**
 * Pengurus memindahkan status formulir dari 'Submitted' menjadi 'In_Review' (T-941).
 */
export async function mulaiReviewPendaftaran(
  accessToken: string,
  idPendaftaran: number,
): Promise<PendaftaranAksiApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/pendaftaran-anggota/${idPendaftaran}/status`,
    accessToken,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "In_Review" }),
    },
  );
  return safeJson<PendaftaranAksiApiResponse>(hasil);
}

export interface SetujuiPendaftaranData {
  id_anggota: number;
  no_anggota: string;
  id_jenis_anggota_diajukan: number;
  id_jenis_anggota_final: number;
  alasan_pengecualian?: string;
  status_ratifikasi: string;
  catatan: string;
}

export type SetujuiPendaftaranApiResponse =
  | (ApiSuccessResponse<SetujuiPendaftaranData> & {
      data: SetujuiPendaftaranData;
    })
  | ApiErrorResponse;

/**
 * Menyetujui pendaftaran anggota baru (T-943) dengan menetapkan jenis
 * keanggotaan final (`id_jenis_anggota_final`) dan alasan pengecualian bila
 * ditetapkan sebagai Anggota Luar Biasa.
 * Jika permohonan masih 'Submitted', dipindahkan ke 'In_Review' lebih dulu.
 */
export async function setujuiPendaftaranAnggota(
  accessToken: string,
  idPendaftaran: number,
  statusSaatIni: string,
  payload: SetujuiPendaftaranPayload,
): Promise<SetujuiPendaftaranApiResponse> {
  // 1. Jika masih Submitted, pindahkan ke In_Review terlebih dahulu
  if (statusSaatIni === "Submitted") {
    const moveRes = await mulaiReviewPendaftaran(accessToken, idPendaftaran);
    if (!moveRes.success) {
      return moveRes as unknown as SetujuiPendaftaranApiResponse;
    }
  }

  // 2. Kirim permintaan persetujuan pendaftaran beserta jenis anggota final
  const bodyPayload: SetujuiPendaftaranPayload = {
    id_jenis_anggota_final: payload.id_jenis_anggota_final,
    ...(payload.alasan_pengecualian?.trim()
      ? { alasan_pengecualian: payload.alasan_pengecualian.trim() }
      : {}),
  };

  const hasil = await request(
    `${API_BASE_URL}/pendaftaran-anggota/${idPendaftaran}/setujui`,
    accessToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(bodyPayload),
    },
  );
  return safeJson<SetujuiPendaftaranApiResponse>(hasil);
}

/**
 * Menolak permohonan pendaftaran anggota dengan alasan wajib (T-944).
 * Jika permohonan masih 'Submitted', akan dipindahkan ke 'In_Review' terlebih dahulu.
 */
export async function tolakPendaftaranAnggota(
  accessToken: string,
  idPendaftaran: number,
  statusSaatIni: string,
  alasan: string,
): Promise<PendaftaranAksiApiResponse> {
  if (statusSaatIni === "Submitted") {
    const moveRes = await mulaiReviewPendaftaran(accessToken, idPendaftaran);
    if (!moveRes.success) {
      return moveRes;
    }
  }

  const hasil = await request(
    `${API_BASE_URL}/pendaftaran-anggota/${idPendaftaran}/tolak`,
    accessToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ alasan }),
    },
  );
  return safeJson<PendaftaranAksiApiResponse>(hasil);
}
