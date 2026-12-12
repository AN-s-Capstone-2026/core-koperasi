import { API_BASE_URL } from "./auth";
import type {
  CatatTransaksiUnitInput,
  FilterTransaksiUnit,
  KategoriTransaksiApiResponse,
  JenisUnitUsahaApiResponse,
  PengelolaAssignmentListApiResponse,
  PengelolaAssignmentApiResponse,
  RingkasanDanaApiResponse,
  RingkasanUnitApiResponse,
  TransaksiUnitApiResponse,
  TransaksiUnitListApiResponse,
  UbahUnitUsahaInput,
  UnitUsahaApiResponse,
  UnitUsahaFilter,
  UnitUsahaInput,
  UnitUsahaListApiResponse,
} from "@/types/unit-usaha";

export {
  aksesTransaksiUnit,
  aksesUnitUsaha,
  buatQueryUnitUsaha,
  JENIS_UNIT_DIDUKUNG,
  jenisUnitBolehDibuat,
  LABEL_JENIS_UNIT,
  labelJenisUnit,
  rekonsiliasiDanaCocok,
} from "./unit-usaha-helpers";
import { buatQueryUnitUsaha } from "./unit-usaha-helpers";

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
  return entries.length ? `?${entries.join("&")}` : "";
}

export function buatKunciIdempotensi(): string {
  return crypto.randomUUID();
}

export async function fetchUnitUsaha(
  token: string,
  idKoperasi: number,
  filter: UnitUsahaFilter = {},
): Promise<UnitUsahaListApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/unit-usaha${buatQueryUnitUsaha(filter)}`,
    token,
    { method: "GET" },
  );
  return safeJson<UnitUsahaListApiResponse>(hasil);
}

export async function fetchJenisUnitUsaha(
  token: string,
  idKoperasi: number,
): Promise<JenisUnitUsahaApiResponse> {
  return safeJson<JenisUnitUsahaApiResponse>(
    await request(
      `${API_BASE_URL}/koperasi/${idKoperasi}/jenis-unit-usaha`,
      token,
      { method: "GET" },
    ),
  );
}

export async function createUnitUsaha(
  token: string,
  idKoperasi: number,
  payload: UnitUsahaInput,
): Promise<UnitUsahaApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/unit-usaha`,
    token,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
  return safeJson<UnitUsahaApiResponse>(hasil);
}

export async function fetchUnitUsahaDetail(
  token: string,
  idKoperasi: number,
  idUnit: number,
): Promise<UnitUsahaApiResponse> {
  return safeJson<UnitUsahaApiResponse>(
    await request(
      `${API_BASE_URL}/koperasi/${idKoperasi}/unit-usaha/${idUnit}`,
      token,
      { method: "GET" },
    ),
  );
}

export async function updateUnitUsaha(
  token: string,
  idKoperasi: number,
  idUnit: number,
  payload: UbahUnitUsahaInput,
): Promise<UnitUsahaApiResponse> {
  return safeJson<UnitUsahaApiResponse>(
    await request(
      `${API_BASE_URL}/koperasi/${idKoperasi}/unit-usaha/${idUnit}`,
      token,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
    ),
  );
}

export async function fetchRingkasanUnit(
  token: string,
  idKoperasi: number,
  idUnit: number,
  range: { dari?: string; sampai?: string } = {},
): Promise<RingkasanUnitApiResponse> {
  const query = queryString(range);
  return safeJson<RingkasanUnitApiResponse>(
    await request(
      `${API_BASE_URL}/koperasi/${idKoperasi}/unit-usaha/${idUnit}/ringkasan${query}`,
      token,
      { method: "GET" },
    ),
  );
}

export async function fetchPengelolaOptions(
  token: string,
  idKoperasi: number,
): Promise<PengelolaAssignmentListApiResponse> {
  return safeJson<PengelolaAssignmentListApiResponse>(
    await request(
      `${API_BASE_URL}/koperasi/${idKoperasi}/pengelola?status=Aktif&limit=100`,
      token,
      { method: "GET" },
    ),
  );
}

export async function assignPengelola(
  token: string,
  idKoperasi: number,
  idPengelola: number,
  idUnitUsaha: number | null,
  idTemplate?: string,
): Promise<PengelolaAssignmentApiResponse> {
  return safeJson<PengelolaAssignmentApiResponse>(
    await request(
      `${API_BASE_URL}/koperasi/${idKoperasi}/pengelola/${idPengelola}`,
      token,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id_unit_usaha: idUnitUsaha, id_template: idTemplate }),
      },
    ),
  );
}

export async function fetchKategoriTransaksi(
  token: string,
  idKoperasi: number,
  jenis?: string,
): Promise<KategoriTransaksiApiResponse> {
  return safeJson<KategoriTransaksiApiResponse>(
    await request(
      `${API_BASE_URL}/koperasi/${idKoperasi}/unit-usaha/kategori-transaksi${queryString({ jenis })}`,
      token,
      { method: "GET" },
    ),
  );
}

function transaksiQuery(filter: FilterTransaksiUnit): string {
  return queryString({
    id_unit_usaha: filter.id_unit_usaha,
    jenis: filter.jenis,
    id_kategori: filter.id_kategori,
    dari: filter.dari,
    sampai: filter.sampai,
    q: filter.q?.trim() || undefined,
    page: filter.page,
    limit: filter.limit,
  });
}

export async function fetchTransaksiUnit(
  token: string,
  idKoperasi: number,
  idUnit: number | null,
  filter: FilterTransaksiUnit = {},
): Promise<TransaksiUnitListApiResponse> {
  const scope = idUnit === null ? "" : `/${idUnit}`;
  return safeJson<TransaksiUnitListApiResponse>(
    await request(
      `${API_BASE_URL}/koperasi/${idKoperasi}/unit-usaha${scope}/transaksi${transaksiQuery(filter)}`,
      token,
      { method: "GET" },
    ),
  );
}

export async function createTransaksiUnit(
  token: string,
  idKoperasi: number,
  idUnit: number,
  payload: CatatTransaksiUnitInput,
  idempotencyKey: string,
): Promise<TransaksiUnitApiResponse> {
  return safeJson<TransaksiUnitApiResponse>(
    await request(
      `${API_BASE_URL}/koperasi/${idKoperasi}/unit-usaha/${idUnit}/transaksi`,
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

export async function reverseTransaksiUnit(
  token: string,
  idKoperasi: number,
  idUnit: number,
  idTransaksi: number,
  alasan: string,
  idempotencyKey: string,
): Promise<TransaksiUnitApiResponse> {
  return safeJson<TransaksiUnitApiResponse>(
    await request(
      `${API_BASE_URL}/koperasi/${idKoperasi}/unit-usaha/${idUnit}/transaksi/${idTransaksi}/reversal`,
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

export async function fetchRingkasanDana(
  token: string,
  idKoperasi: number,
  asOf?: string,
): Promise<RingkasanDanaApiResponse> {
  return safeJson<RingkasanDanaApiResponse>(
    await request(
      `${API_BASE_URL}/koperasi/${idKoperasi}/dana/ringkasan${queryString({ as_of: asOf })}`,
      token,
      { method: "GET" },
    ),
  );
}
