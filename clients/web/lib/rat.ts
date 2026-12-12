import { API_BASE_URL } from "./auth";
import type {
  DaftarRatApiResponse,
  RatApiResponse,
  SimpanJadwalRatPayload,
  TautanDokumenRatApiResponse,
  UbahRatPayload,
  UnggahDokumenRatPayload,
} from "@/types/rat";

/**
 * Klien API Rapat Anggota Tahunan (`docs/api/12-rat-endpoints.md` R1–R7).
 *
 * Semua path ber-scope koperasi: identitas, koperasi, dan peran diturunkan
 * server dari sesi, sehingga body tidak pernah menentukan otorisasi.
 */

function gagalJaringan<T>(): T {
  return {
    success: false,
    error: {
      code: "NETWORK_ERROR",
      message: "Tidak dapat menghubungi server RAT. Periksa koneksi Anda.",
    },
  } as unknown as T;
}

async function request<T>(
  url: string,
  token: string,
  init?: RequestInit,
): Promise<T> {
  try {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      ...((init?.headers as Record<string, string> | undefined) ?? {}),
    };
    // `FormData` harus membiarkan browser menetapkan boundary multipart.
    if (init?.body && !(init.body instanceof FormData)) {
      headers["Content-Type"] = "application/json";
    }

    const response = await fetch(url, { ...init, headers });
    return (await response.json()) as T;
  } catch {
    return gagalJaringan<T>();
  }
}

export function fetchDaftarRat(token: string, idKoperasi: number) {
  return request<DaftarRatApiResponse>(
    `${API_BASE_URL}/koperasi/${idKoperasi}/rat`,
    token,
  );
}

export function fetchRat(token: string, idKoperasi: number, idRat: number) {
  return request<RatApiResponse>(
    `${API_BASE_URL}/koperasi/${idKoperasi}/rat/${idRat}`,
    token,
  );
}

/** R2 dengan seluruh versi dokumen (pengurus/pengawas). */
export function fetchRatSemuaVersi(
  token: string,
  idKoperasi: number,
  idRat: number,
) {
  return request<RatApiResponse>(
    `${API_BASE_URL}/koperasi/${idKoperasi}/rat/${idRat}?semua_versi=true`,
    token,
  );
}

export function buatRat(
  token: string,
  idKoperasi: number,
  payload: SimpanJadwalRatPayload,
  idempotencyKey: string,
) {
  return request<RatApiResponse>(
    `${API_BASE_URL}/koperasi/${idKoperasi}/rat`,
    token,
    {
      method: "POST",
      headers: { "Idempotency-Key": idempotencyKey },
      body: JSON.stringify(payload),
    },
  );
}

export function ubahRat(
  token: string,
  idKoperasi: number,
  idRat: number,
  payload: UbahRatPayload,
) {
  return request<RatApiResponse>(
    `${API_BASE_URL}/koperasi/${idKoperasi}/rat/${idRat}`,
    token,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
}

/**
 * R5 — unggah dokumen sebagai `multipart/form-data`.
 *
 * Kontrak produksi hanya menerima `jenis` + `file`; MIME, ukuran, dan peran
 * pengunggah divalidasi server dari isi berkas dan sesi.
 */
export function unggahDokumenRat(
  token: string,
  idKoperasi: number,
  idRat: number,
  payload: UnggahDokumenRatPayload,
  idempotencyKey?: string,
) {
  const body = new FormData();
  body.set("jenis", payload.jenis);
  body.set("file", payload.file, payload.file.name);

  return request<RatApiResponse>(
    `${API_BASE_URL}/koperasi/${idKoperasi}/rat/${idRat}/dokumen`,
    token,
    {
      method: "POST",
      headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {},
      body,
    },
  );
}

/** R6 — signed URL privat berumur <= 5 menit. */
export function fetchTautanDokumenRat(
  token: string,
  idKoperasi: number,
  idRat: number,
  idDokumen: number,
) {
  return request<TautanDokumenRatApiResponse>(
    `${API_BASE_URL}/koperasi/${idKoperasi}/rat/${idRat}/dokumen/${idDokumen}?format=json`,
    token,
  );
}

/**
 * R6 — ambil isi PDF sebagai blob URL untuk dipratinjau di tab baru.
 *
 * Mengembalikan `null` bila berkas tidak dapat diambil, sehingga pemanggil bisa
 * menampilkan pesan galat tanpa membuka tab kosong.
 */
export async function fetchBerkasDokumenRat(
  token: string,
  idKoperasi: number,
  idRat: number,
  idDokumen: number,
): Promise<string | null> {
  try {
    const res = await fetch(
      `${API_BASE_URL}/koperasi/${idKoperasi}/rat/${idRat}/dokumen/${idDokumen}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (!res.ok) return null;
    return URL.createObjectURL(await res.blob());
  } catch {
    return null;
  }
}
