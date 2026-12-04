import { API_BASE_URL } from "./auth";
import type {
  PengelolaListApiResponse,
  StatusPengelola,
  TambahAnggotaApiResponse,
  TambahAnggotaPayload,
  TambahPengelolaApiResponse,
  TambahPengelolaPayload,
} from "@/types/pengelola";

/**
 * Klien API Pengelola + "tambah anggota / pengelola" (area pengurus).
 *
 * Mengikuti pola `lib/anggota.ts`: tanpa side-effect, tanpa menyimpan token,
 * kegagalan jaringan dinormalkan menjadi respons error standar.
 *
 * Endpoint backend Go yang dipakai (semua ber-scope koperasi, lihat
 * `services/api/internal/routes/modules_pengelola_unit.go`):
 * - `GET /koperasi/:idKoperasi/pengelola` (#1/#6, mendukung `q`, `status`,
 *   `id_unit_usaha`, `tanpa_unit`, `id_individu`, `page`, `limit`)
 * - `GET /koperasi/:idKoperasi/pengelola/:idPengelola`
 * - `POST /koperasi/:idKoperasi/pengelola` (#2)
 * - `POST /koperasi/:idKoperasi/anggota` (#3)
 *
 * Path lama tanpa scope koperasi (`/pengelola`, `/anggota`) sudah tidak
 * dipakai lagi.
 */
const PATH = {
  pengelola: (idKoperasi: number) => `/koperasi/${idKoperasi}/pengelola`,
  pengelolaDetail: (idKoperasi: number, idPengelola: number) =>
    `/koperasi/${idKoperasi}/pengelola/${idPengelola}`,
  anggota: (idKoperasi: number) => `/koperasi/${idKoperasi}/anggota`,
};

function gagalJaringan<T>(): T {
  return {
    success: false,
    error: {
      code: "NETWORK_ERROR",
      message: "Tidak dapat menghubungi server. Periksa koneksi Anda.",
    },
  } as unknown as T;
}

async function kirim<T extends { success: boolean }>(
  path: string,
  accessToken: string,
  init: RequestInit = {},
): Promise<T> {
  let respons: Response;
  try {
    respons = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        Authorization: `Bearer ${accessToken}`,
      },
    });
  } catch {
    return gagalJaringan<T>();
  }

  try {
    return (await respons.json()) as T;
  } catch {
    return {
      success: false,
      error: {
        code: respons.status === 404 ? "NOT_FOUND" : "INTERNAL_ERROR",
        message:
          respons.status === 404
            ? "Endpoint belum tersedia di server backend (HTTP 404)."
            : `Respons server tidak valid (HTTP ${respons.status}).`,
      },
    } as unknown as T;
  }
}

export interface FilterPengelola {
  q?: string;
  status?: StatusPengelola | "Semua";
  /** Dipakai detail anggota untuk memeriksa apakah sudah pengelola. */
  id_individu?: number;
  /** Batasi ke satu unit usaha (unit usaha == unit kerja). */
  id_unit_usaha?: number;
  /** Hanya pengelola yang belum ditugaskan ke unit mana pun. */
  tanpa_unit?: boolean;
  page?: number;
  limit?: number;
}

export async function fetchDaftarPengelola(
  accessToken: string,
  idKoperasi: number,
  filter: FilterPengelola = {},
): Promise<PengelolaListApiResponse> {
  const params = new URLSearchParams();
  if (filter.status && filter.status !== "Semua")
    params.set("status", filter.status);
  if (filter.q?.trim()) params.set("q", filter.q.trim());
  if (filter.id_individu !== undefined)
    params.set("id_individu", String(filter.id_individu));
  if (filter.id_unit_usaha !== undefined)
    params.set("id_unit_usaha", String(filter.id_unit_usaha));
  if (filter.tanpa_unit) params.set("tanpa_unit", "true");
  if (filter.page) params.set("page", String(filter.page));
  if (filter.limit) params.set("limit", String(filter.limit));

  const query = params.toString();
  return kirim<PengelolaListApiResponse>(
    `${PATH.pengelola(idKoperasi)}${query ? `?${query}` : ""}`,
    accessToken,
    { method: "GET" },
  );
}

export async function tambahPengelola(
  accessToken: string,
  idKoperasi: number,
  payload: TambahPengelolaPayload,
): Promise<TambahPengelolaApiResponse> {
  const hasil = await kirim<TambahPengelolaApiResponse>(
    PATH.pengelola(idKoperasi),
    accessToken,
    { method: "POST", body: JSON.stringify(payload) },
  );
  if (!hasil.success) return hasil;
  return {
    ...hasil,
    data: {
      ...hasil.data,
      id_anggota: hasil.data.id_anggota ?? null,
    },
  };
}

/** Buat data anggota dari individu yang sudah ada (mis. pengelola). */
export function tambahAnggota(
  accessToken: string,
  idKoperasi: number,
  payload: TambahAnggotaPayload,
): Promise<TambahAnggotaApiResponse> {
  return kirim<TambahAnggotaApiResponse>(
    PATH.anggota(idKoperasi),
    accessToken,
    { method: "POST", body: JSON.stringify(payload) },
  );
}
