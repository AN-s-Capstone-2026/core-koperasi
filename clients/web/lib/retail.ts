import { API_BASE_URL } from "./auth";
import { normalisasiBarisStok } from "./retail-helpers";
import { buatQueryBarang } from "./retail-helpers";
import type {
  AktorRetailListApiResponse,
  BarangApiResponse,
  BarangListApiResponse,
  BukuKasListApiResponse,
  BuatBarangInput,
  BuatPembelianInput,
  BuatPemasokInput,
  BuatPenjualanInput,
  FilterBarang,
  FilterBukuKas,
  FilterPembelian,
  FilterPenjualan,
  FilterMutasiStok,
  MutasiStokListApiResponse,
  PemasokListApiResponse,
  PemasokApiResponse,
  PembelianApiResponse,
  PembelianListApiResponse,
  PenjualanApiResponse,
  PenjualanListApiResponse,
  RingkasanBukuKasApiResponse,
  UbahBarangInput,
  UbahPemasokInput,
} from "@/types/retail";

export {
  aksesRetail,
  buatQueryBarang,
  hitungPratinjauPembelian,
  normalisasiKunciFaktur,
} from "./retail-helpers";

type HasilPermintaan = Response | null;

function gagalJaringan<T>(): T {
  return {
    success: false,
    error: {
      code: "NETWORK_ERROR",
      message: "Tidak dapat menghubungi server. Periksa koneksi Anda.",
    },
  } as T;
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

async function safeJson<T>(hasil: HasilPermintaan): Promise<T> {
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
    } as T;
  }
}

function queryString(
  params: Record<string, string | number | undefined>,
): string {
  const entries = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== "")
    .map(
      ([key, value]) =>
        `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`,
    );
  return entries.length > 0 ? `?${entries.join("&")}` : "";
}

export function buatKunciIdempotensiRetail(): string {
  return crypto.randomUUID();
}

export async function fetchBarang(
  token: string,
  idKoperasi: number,
  idUnit: number,
  filter: FilterBarang = {},
): Promise<BarangListApiResponse> {
  return safeJson<BarangListApiResponse>(
    await request(
      `${API_BASE_URL}/koperasi/${idKoperasi}/unit-usaha/${idUnit}/barang${buatQueryBarang(filter)}`,
      token,
      { method: "GET" },
    ),
  );
}

export async function fetchBarangDetail(
  token: string,
  idKoperasi: number,
  idUnit: number,
  idBarang: number,
): Promise<BarangApiResponse> {
  return safeJson<BarangApiResponse>(
    await request(
      `${API_BASE_URL}/koperasi/${idKoperasi}/unit-usaha/${idUnit}/barang/${idBarang}`,
      token,
      { method: "GET" },
    ),
  );
}

export async function createBarang(
  token: string,
  idKoperasi: number,
  idUnit: number,
  payload: BuatBarangInput,
): Promise<BarangApiResponse> {
  return safeJson<BarangApiResponse>(
    await request(
      `${API_BASE_URL}/koperasi/${idKoperasi}/unit-usaha/${idUnit}/barang`,
      token,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
    ),
  );
}

export async function updateBarang(
  token: string,
  idKoperasi: number,
  idUnit: number,
  idBarang: number,
  payload: UbahBarangInput,
): Promise<BarangApiResponse> {
  return safeJson<BarangApiResponse>(
    await request(
      `${API_BASE_URL}/koperasi/${idKoperasi}/unit-usaha/${idUnit}/barang/${idBarang}`,
      token,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
    ),
  );
}

export async function fetchPemasok(
  token: string,
  idKoperasi: number,
  filter: { q?: string; status?: string; page?: number; limit?: number } = {},
): Promise<PemasokListApiResponse> {
  return safeJson<PemasokListApiResponse>(
    await request(
      `${API_BASE_URL}/koperasi/${idKoperasi}/pemasok${queryString(filter)}`,
      token,
      { method: "GET" },
    ),
  );
}

export async function createPemasok(token: string, idKoperasi: number, payload: BuatPemasokInput): Promise<PemasokApiResponse> {
  return safeJson<PemasokApiResponse>(await request(`${API_BASE_URL}/koperasi/${idKoperasi}/pemasok`, token, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }));
}

export async function updatePemasok(token: string, idKoperasi: number, idPemasok: number, payload: UbahPemasokInput): Promise<PemasokApiResponse> {
  return safeJson<PemasokApiResponse>(await request(`${API_BASE_URL}/koperasi/${idKoperasi}/pemasok/${idPemasok}`, token, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }));
}

export async function fetchRingkasanBukuKas(
  token: string,
  idKoperasi: number,
  idUnit: number,
): Promise<RingkasanBukuKasApiResponse> {
  return safeJson<RingkasanBukuKasApiResponse>(
    await request(
      `${API_BASE_URL}/koperasi/${idKoperasi}/buku-kas/ringkasan?id_unit_usaha=${idUnit}`,
      token,
      { method: "GET" },
    ),
  );
}

export async function createPembelian(
  token: string,
  idKoperasi: number,
  idUnit: number,
  payload: BuatPembelianInput,
  idempotencyKey: string,
): Promise<PembelianApiResponse> {
  return safeJson<PembelianApiResponse>(
    await request(
      `${API_BASE_URL}/koperasi/${idKoperasi}/unit-usaha/${idUnit}/pembelian`,
      token,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify(payload),
      },
    ),
  );
}

export async function fetchPembelian(
  token: string,
  idKoperasi: number,
  idUnit: number,
  filter: FilterPembelian = {},
): Promise<PembelianListApiResponse> {
  return safeJson<PembelianListApiResponse>(
    await request(
      `${API_BASE_URL}/koperasi/${idKoperasi}/unit-usaha/${idUnit}/pembelian${queryString({
        dari: filter.dari,
        sampai: filter.sampai,
        id_pemasok: filter.id_pemasok,
        q: filter.q?.trim() || undefined,
        status: filter.status,
        page: filter.page,
        limit: filter.limit,
      })}`,
      token,
      { method: "GET" },
    ),
  );
}

export async function fetchPembelianDetail(
  token: string,
  idKoperasi: number,
  idUnit: number,
  idPembelian: number,
): Promise<PembelianApiResponse> {
  return safeJson<PembelianApiResponse>(
    await request(
      `${API_BASE_URL}/koperasi/${idKoperasi}/unit-usaha/${idUnit}/pembelian/${idPembelian}`,
      token,
      { method: "GET" },
    ),
  );
}

export async function reversePembelian(
  token: string,
  idKoperasi: number,
  idUnit: number,
  idPembelian: number,
  alasan: string,
  idempotencyKey: string,
): Promise<PembelianApiResponse> {
  return safeJson<PembelianApiResponse>(
    await request(
      `${API_BASE_URL}/koperasi/${idKoperasi}/unit-usaha/${idUnit}/pembelian/${idPembelian}/reversal`,
      token,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({ alasan }),
      },
    ),
  );
}

export async function fetchStok(
  token: string,
  idKoperasi: number,
  idUnit: number,
  filter: { q?: string; status?: string; page?: number; limit?: number } = {},
): Promise<BarangListApiResponse> {
  const result = await safeJson<BarangListApiResponse>(
    await request(
      `${API_BASE_URL}/koperasi/${idKoperasi}/unit-usaha/${idUnit}/stok${queryString(filter)}`,
      token,
      { method: "GET" },
    ),
  );
  if (!result.success) return result;
  return {
    ...result,
    data: normalisasiBarisStok(result.data, idUnit),
  };
}

export async function fetchMutasiStok(
  token: string,
  idKoperasi: number,
  idUnit: number,
  filter: FilterMutasiStok = {},
): Promise<MutasiStokListApiResponse> {
  return safeJson<MutasiStokListApiResponse>(
    await request(
      `${API_BASE_URL}/koperasi/${idKoperasi}/unit-usaha/${idUnit}/stok/mutasi${queryString({
        id_barang: filter.id_barang,
        jenis: filter.jenis,
        dari: filter.dari,
        sampai: filter.sampai,
        page: filter.page,
        limit: filter.limit,
      })}`,
      token,
      { method: "GET" },
    ),
  );
}

export async function fetchBukuKas(
  token: string,
  idKoperasi: number,
  filter: FilterBukuKas = {},
): Promise<BukuKasListApiResponse> {
  return safeJson<BukuKasListApiResponse>(
    await request(
      `${API_BASE_URL}/koperasi/${idKoperasi}/buku-kas${queryString({
        id_unit_usaha: filter.id_unit_usaha,
        dari: filter.dari,
        sampai: filter.sampai,
        kategori: filter.kategori,
        sisi: filter.sisi,
        id_pelaku: filter.id_pelaku,
        q: filter.q?.trim() || undefined,
        page: filter.page,
        limit: filter.limit,
      })}`,
      token,
      { method: "GET" },
    ),
  );
}

export async function fetchPelakuBukuKas(
  token: string,
  idKoperasi: number,
  idUnit?: number,
): Promise<AktorRetailListApiResponse> {
  return safeJson<AktorRetailListApiResponse>(
    await request(
      `${API_BASE_URL}/koperasi/${idKoperasi}/buku-kas/pelaku${queryString({ id_unit_usaha: idUnit })}`,
      token,
      { method: "GET" },
    ),
  );
}

export async function createPenjualan(token: string, idKoperasi: number, idUnit: number, payload: BuatPenjualanInput, idempotencyKey: string): Promise<PenjualanApiResponse> {
  return safeJson<PenjualanApiResponse>(await request(`${API_BASE_URL}/koperasi/${idKoperasi}/unit-usaha/${idUnit}/penjualan`, token, { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey }, body: JSON.stringify(payload) }));
}

export async function fetchPenjualan(token: string, idKoperasi: number, idUnit: number, filter: FilterPenjualan = {}): Promise<PenjualanListApiResponse> {
  return safeJson<PenjualanListApiResponse>(await request(`${API_BASE_URL}/koperasi/${idKoperasi}/unit-usaha/${idUnit}/penjualan${queryString({ dari: filter.dari, sampai: filter.sampai, q: filter.q?.trim() || undefined, status: filter.status, page: filter.page, limit: filter.limit })}`, token, { method: "GET" }));
}

export async function fetchPenjualanDetail(token: string, idKoperasi: number, idUnit: number, idPenjualan: number): Promise<PenjualanApiResponse> {
  return safeJson<PenjualanApiResponse>(await request(`${API_BASE_URL}/koperasi/${idKoperasi}/unit-usaha/${idUnit}/penjualan/${idPenjualan}`, token, { method: "GET" }));
}

export async function reversePenjualan(token: string, idKoperasi: number, idUnit: number, idPenjualan: number, alasan: string, idempotencyKey: string): Promise<PenjualanApiResponse> {
  return safeJson<PenjualanApiResponse>(await request(`${API_BASE_URL}/koperasi/${idKoperasi}/unit-usaha/${idUnit}/penjualan/${idPenjualan}/reversal`, token, { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey }, body: JSON.stringify({ alasan }) }));
}
