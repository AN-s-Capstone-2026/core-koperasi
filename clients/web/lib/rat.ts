import { API_BASE_URL } from "./auth";
import type {
  DaftarRatApiResponse,
  RatApiResponse,
  SimpanJadwalRatPayload,
  UbahRatPayload,
  UnggahDokumenRatPayload,
} from "@/types/rat";

async function request<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  try {
    const response = await fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...init?.headers,
      },
    });
    return (await response.json()) as T;
  } catch {
    return {
      success: false,
      error: {
        code: "NETWORK_ERROR",
        message: "Tidak dapat menghubungi server RAT. Periksa koneksi Anda.",
      },
    } as T;
  }
}

export function fetchDaftarRat(token: string, idKoperasi: number) {
  return request<DaftarRatApiResponse>(`${API_BASE_URL}/koperasi/${idKoperasi}/rat`, token);
}

export function fetchRat(token: string, idKoperasi: number, idRat: number) {
  return request<RatApiResponse>(`${API_BASE_URL}/koperasi/${idKoperasi}/rat/${idRat}`, token);
}

export function buatRat(
  token: string,
  idKoperasi: number,
  payload: SimpanJadwalRatPayload,
  idempotencyKey: string,
) {
  return request<RatApiResponse>(`${API_BASE_URL}/koperasi/${idKoperasi}/rat`, token, {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(payload),
  });
}

export function ubahRat(token: string, idKoperasi: number, idRat: number, payload: UbahRatPayload) {
  return request<RatApiResponse>(`${API_BASE_URL}/koperasi/${idKoperasi}/rat/${idRat}`, token, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function unggahDokumenRat(token: string, idKoperasi: number, idRat: number, payload: UnggahDokumenRatPayload) {
  return request<RatApiResponse>(`${API_BASE_URL}/koperasi/${idKoperasi}/rat/${idRat}/dokumen`, token, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
