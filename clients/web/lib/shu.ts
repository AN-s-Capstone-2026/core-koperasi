import { API_BASE_URL } from "./auth";
import { buatQueryKontribusi, buatQueryPeriode } from "./shu-helpers";
import type { DetailKontribusiAnggotaShuApiResponse, FilterKontribusiShu, KontribusiAnggotaShuApiResponse, PenghasilanUnitShuApiResponse, PeriodeShu, RingkasanShuApiResponse } from "@/types/shu";

async function request<T>(url: string, token: string): Promise<T> {
  try {
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    return await response.json() as T;
  } catch {
    return { success: false, error: { code: "NETWORK_ERROR", message: "Tidak dapat menghubungi server. Periksa koneksi Anda." } } as T;
  }
}

export function fetchRingkasanShu(token: string, idKoperasi: number, periode: PeriodeShu) {
  return request<RingkasanShuApiResponse>(`${API_BASE_URL}/koperasi/${idKoperasi}/shu/informasi/ringkasan${buatQueryPeriode(periode)}`, token);
}
export function fetchPenghasilanUnitShu(token: string, idKoperasi: number, periode: PeriodeShu) {
  return request<PenghasilanUnitShuApiResponse>(`${API_BASE_URL}/koperasi/${idKoperasi}/shu/informasi/unit-usaha${buatQueryPeriode(periode)}`, token);
}
export function fetchKontribusiAnggotaShu(token: string, idKoperasi: number, periode: PeriodeShu, filter: FilterKontribusiShu = {}) {
  return request<KontribusiAnggotaShuApiResponse>(`${API_BASE_URL}/koperasi/${idKoperasi}/shu/informasi/anggota${buatQueryKontribusi(periode, filter)}`, token);
}
export function fetchDetailKontribusiAnggotaShu(token: string, idKoperasi: number, idAnggota: number, periode: PeriodeShu) {
  return request<DetailKontribusiAnggotaShuApiResponse>(`${API_BASE_URL}/koperasi/${idKoperasi}/shu/informasi/anggota/${idAnggota}${buatQueryPeriode(periode)}`, token);
}
