import { API_BASE_URL } from "./auth";
import type {
  KoperasiApiResponse,
  KoperasiPublicData,
  MeAnggotaApiResponse,
  MeAnggotaData,
  JabatanAnggotaApiResponse,
  JabatanAnggotaItem,
  StrukturalApiResponse,
  StrukturalItem,
  UpdateKoperasiPayload,
} from "@/types/koperasi";

function gagalJaringan<T>(): T {
  return {
    success: false,
    error: {
      code: "NETWORK_ERROR",
      message: "Tidak dapat menghubungi server. Periksa koneksi Anda.",
    },
  } as unknown as T;
}

async function safeJson<T extends { success: boolean }>(
  res: Response | null,
): Promise<T> {
  if (res === null) return gagalJaringan<T>();

  try {
    return (await res.json()) as T;
  } catch {
    return {
      success: false,
      error: {
        code: res.status === 404 ? "NOT_FOUND" : "INTERNAL_ERROR",
        message: "Gagal membaca respons server.",
      },
    } as unknown as T;
  }
}

/**
 * Mengambil profil publik resmi koperasi dari backend (GET /koperasi).
 */
export async function fetchProfilKoperasi(): Promise<KoperasiPublicData | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/koperasi`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
      },
      cache: "no-store",
    });

    if (!res.ok) return null;
    const json = (await res.json()) as KoperasiApiResponse;
    if (json.success && json.data) {
      return json.data;
    }
    return null;
  } catch (err) {
    console.error("Gagal mengambil data profil koperasi:", err);
    return null;
  }
}

/**
 * Mengambil detail profil koperasi beserta rincian error terstruktur (GET /koperasi).
 */
export async function fetchDetailKoperasi(): Promise<KoperasiApiResponse> {
  let res: Response | null = null;
  try {
    res = await fetch(`${API_BASE_URL}/koperasi`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
      },
      cache: "no-store",
    });
  } catch {
    res = null;
  }

  return safeJson<KoperasiApiResponse>(res);
}

/**
 * Memperbarui profil resmi koperasi (PATCH /koperasi — butuh izin `koperasi.update`).
 */
export async function updateProfilKoperasi(
  accessToken: string,
  payload: UpdateKoperasiPayload,
): Promise<KoperasiApiResponse> {
  let res: Response | null = null;
  try {
    res = await fetch(`${API_BASE_URL}/koperasi`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    });
  } catch {
    res = null;
  }

  return safeJson<KoperasiApiResponse>(res);
}

/**
 * Mengambil informasi keanggotaan pengguna saat ini dari backend (GET /me/anggota).
 */
export async function fetchMeAnggota(
  accessToken: string,
): Promise<MeAnggotaData | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/me/anggota`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      cache: "no-store",
    });

    if (!res.ok) return null;
    const json = (await res.json()) as MeAnggotaApiResponse;
    if (json.success && json.data) {
      return json.data;
    }
    return null;
  } catch (err) {
    console.error("Gagal mengambil data keanggotaan /me/anggota:", err);
    return null;
  }
}

/**
 * Mengambil daftar penugasan jabatan anggota aktif (GET /jabatan-anggota).
 */
export async function fetchJabatanAnggotaAktif(): Promise<
  JabatanAnggotaItem[]
> {
  try {
    const res = await fetch(
      `${API_BASE_URL}/jabatan-anggota?status=Aktif&limit=50`,
      {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
        },
        cache: "no-store",
      },
    );

    if (!res.ok) return [];
    const json = (await res.json()) as JabatanAnggotaApiResponse;
    if (json.success && json.data && Array.isArray(json.data.data)) {
      return json.data.data;
    }
    return [];
  } catch (err) {
    console.error("Gagal mengambil data jabatan anggota:", err);
    return [];
  }
}

/**
 * Mengambil bagan struktur organisasi koperasi (GET /struktural).
 */
export async function fetchStrukturalKoperasi(): Promise<StrukturalItem[]> {
  try {
    const res = await fetch(`${API_BASE_URL}/struktural`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
      },
      cache: "no-store",
    });

    if (!res.ok) return [];
    const json = (await res.json()) as StrukturalApiResponse;
    if (json.success && Array.isArray(json.data)) {
      return json.data;
    }
    return [];
  } catch (err) {
    console.error("Gagal mengambil struktur organisasi:", err);
    return [];
  }
}
