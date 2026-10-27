import { API_BASE_URL } from "./auth";
import type {
  AnggotaAksiApiResponse,
  AnggotaDetailApiResponse,
  AnggotaListApiResponse,
  OpsiApiResponse,
  OpsiJabatan,
  OpsiJenisAnggota,
  OpsiUnitKerja,
  StatusKeanggotaan,
  TambahJabatanPayload,
  UbahJabatanPayload,
  UbahKeanggotaanPayload,
} from "@/types/anggota";

/**
 * Klien API area pengurus — Buku Anggota.
 *
 * Mengikuti pola `lib/pendaftaran.ts`: parsing JSON, tanpa side-effect, tanpa
 * menyimpan token. Semua fungsi mengembalikan respons apa adanya agar halaman
 * yang memutuskan tampilannya, dan kegagalan jaringan dinormalkan menjadi
 * bentuk error standar sehingga UI tidak perlu try/catch.
 *
 * Endpoint kontrak: docs/api/02-pengurus-endpoints.md §D (#12–#19).
 *
 * Catatan: **tidak ada** fungsi tulis untuk data pribadi (`INDIVIDU`,
 * `INDIVIDU_TELEPON`, `NIK`). Pengurus hanya boleh mengubah data keanggotaan
 * dan jabatan; data pribadi read-only (§e).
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

/** Susun query string dari pasangan yang boleh kosong. */
function queryString(params: Record<string, string | number | undefined>): string {
  const bagian = Object.entries(params)
    .filter(([, nilai]) => nilai !== undefined && nilai !== "")
    .map(
      ([kunci, nilai]) =>
        `${encodeURIComponent(kunci)}=${encodeURIComponent(String(nilai))}`,
    );

  return bagian.length > 0 ? `?${bagian.join("&")}` : "";
}

/* ============================================================
 * Daftar & detail
 * ============================================================ */

export interface FilterAnggota {
  q?: string;
  status?: StatusKeanggotaan | "Semua";
  id_jenis_anggota?: number;
  page?: number;
  limit?: number;
}

export async function fetchDaftarAnggota(
  accessToken: string,
  idKoperasi: number,
  filter: FilterAnggota = {},
): Promise<AnggotaListApiResponse> {
  const query = queryString({
    q: filter.q?.trim() || undefined,
    status:
      filter.status && filter.status !== "Semua" ? filter.status : undefined,
    id_jenis_anggota: filter.id_jenis_anggota,
    page: filter.page,
    limit: filter.limit,
  });

  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/anggota${query}`,
    accessToken,
    { method: "GET" },
  );

  return safeJson<AnggotaListApiResponse>(hasil);
}

export async function fetchDetailAnggota(
  accessToken: string,
  idKoperasi: number,
  idAnggota: number,
): Promise<AnggotaDetailApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/anggota/${idAnggota}`,
    accessToken,
    { method: "GET" },
  );

  return safeJson<AnggotaDetailApiResponse>(hasil);
}

/* ============================================================
 * Tulis — data keanggotaan (ANGGOTA)
 * ============================================================ */

export async function ubahKeanggotaan(
  accessToken: string,
  idKoperasi: number,
  idAnggota: number,
  payload: UbahKeanggotaanPayload,
): Promise<AnggotaAksiApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/anggota/${idAnggota}`,
    accessToken,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );

  return safeJson<AnggotaAksiApiResponse>(hasil);
}

/* ============================================================
 * Tulis — jabatan (JABATAN_ANGGOTA)
 * ============================================================ */

export async function tambahJabatan(
  accessToken: string,
  idKoperasi: number,
  idAnggota: number,
  payload: TambahJabatanPayload,
): Promise<AnggotaAksiApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/anggota/${idAnggota}/jabatan`,
    accessToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );

  return safeJson<AnggotaAksiApiResponse>(hasil);
}

export async function ubahJabatan(
  accessToken: string,
  idKoperasi: number,
  idAnggota: number,
  idJabatan: number,
  payload: UbahJabatanPayload,
): Promise<AnggotaAksiApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/anggota/${idAnggota}/jabatan/${idJabatan}`,
    accessToken,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );

  return safeJson<AnggotaAksiApiResponse>(hasil);
}

/* ============================================================
 * Opsi dropdown
 * ============================================================ */

export async function fetchOpsiJenisAnggota(
  accessToken: string,
  idKoperasi: number,
): Promise<OpsiApiResponse<OpsiJenisAnggota>> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/jenis-anggota`,
    accessToken,
    { method: "GET" },
  );

  return safeJson<OpsiApiResponse<OpsiJenisAnggota>>(hasil);
}

export async function fetchOpsiUnitKerja(
  accessToken: string,
  idKoperasi: number,
): Promise<OpsiApiResponse<OpsiUnitKerja>> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/unit-kerja`,
    accessToken,
    { method: "GET" },
  );

  return safeJson<OpsiApiResponse<OpsiUnitKerja>>(hasil);
}

export async function fetchOpsiJabatan(
  accessToken: string,
  idKoperasi: number,
): Promise<OpsiApiResponse<OpsiJabatan>> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/jabatan`,
    accessToken,
    { method: "GET" },
  );

  return safeJson<OpsiApiResponse<OpsiJabatan>>(hasil);
}
