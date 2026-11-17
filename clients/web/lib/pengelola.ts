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
 * Semua path ada di `PATH` di bawah. Bentuk URL ini USULAN (mengikuti
 * konvensi `/koperasi/:idKoperasi/...` yang dipakai lib lain); bila backend
 * memakai bentuk lain, cukup ubah di satu tempat ini.
 */
const PATH = {
  pengelola: (idKoperasi: number) => `/koperasi/${idKoperasi}/pengelola`,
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
        message: "Gagal membaca respons server.",
      },
    } as unknown as T;
  }
}

export interface FilterPengelola {
  q?: string;
  status?: StatusPengelola | "Semua";
  /** USULAN: dipakai detail anggota untuk memeriksa apakah sudah pengelola. */
  id_individu?: number;
  page?: number;
  limit?: number;
}

export function fetchDaftarPengelola(
  accessToken: string,
  idKoperasi: number,
  filter: FilterPengelola = {},
): Promise<PengelolaListApiResponse> {
  const params = new URLSearchParams();
  if (filter.q?.trim()) params.set("q", filter.q.trim());
  if (filter.status && filter.status !== "Semua")
    params.set("status", filter.status);
  if (filter.id_individu !== undefined)
    params.set("id_individu", String(filter.id_individu));
  if (filter.page) params.set("page", String(filter.page));
  if (filter.limit) params.set("limit", String(filter.limit));

  const query = params.toString();
  return kirim<PengelolaListApiResponse>(
    `${PATH.pengelola(idKoperasi)}${query ? `?${query}` : ""}`,
    accessToken,
    { method: "GET" },
  );
}

export function tambahPengelola(
  accessToken: string,
  idKoperasi: number,
  payload: TambahPengelolaPayload,
): Promise<TambahPengelolaApiResponse> {
  return kirim<TambahPengelolaApiResponse>(
    PATH.pengelola(idKoperasi),
    accessToken,
    { method: "POST", body: JSON.stringify(payload) },
  );
}

/** USULAN: buat data anggota dari individu yang sudah ada (mis. pengelola). */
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
