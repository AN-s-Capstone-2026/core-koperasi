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
 * Disambungkan ke endpoint backend Go (`services/api/internal/routes/routes.go`):
 * - `GET /pengelola` & `GET /pengelola/:id`
 * - `POST /pengelola`
 * - `POST /anggota` (catatan: belum tersedia di backend Go saat ini)
 */
const PATH = {
  pengelola: () => `/pengelola`,
  pengelolaDetail: (idKaryawan: number) => `/pengelola/${idKaryawan}`,
  anggota: () => `/anggota`,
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
  /** USULAN: dipakai detail anggota untuk memeriksa apakah sudah pengelola. */
  id_individu?: number;
  page?: number;
  limit?: number;
}

export async function fetchDaftarPengelola(
  accessToken: string,
  _idKoperasi: number,
  filter: FilterPengelola = {},
): Promise<PengelolaListApiResponse> {
  void _idKoperasi;
  const params = new URLSearchParams();
  if (filter.status && filter.status !== "Semua")
    params.set("status", filter.status);
  // Bila memfilter q atau id_individu di sisi klien (belum didukung query backend),
  // ambil batch cukup besar agar pencarian akurat.
  const perluFilterKlien = Boolean(
    filter.q?.trim() || filter.id_individu !== undefined,
  );
  if (!perluFilterKlien && filter.page) params.set("page", String(filter.page));
  if (perluFilterKlien) {
    params.set("limit", "100");
  } else if (filter.limit) {
    params.set("limit", String(filter.limit));
  }

  const query = params.toString();
  const hasil = await kirim<PengelolaListApiResponse>(
    `${PATH.pengelola()}${query ? `?${query}` : ""}`,
    accessToken,
    { method: "GET" },
  );

  if (!hasil.success) return hasil;

  // Normalisasi field & lengkapi `id_individu` dari GET /pengelola/:id bila
  // endpoint list backend belum menyertakannya.
  let items = (hasil.data ?? []).map((item) => ({
    ...item,
    id_individu: typeof item.id_individu === "number" ? item.id_individu : 0,
    id_anggota: item.id_anggota ?? null,
  }));

  const perluLengkapiIndividu = items.some((item) => item.id_individu === 0);
  if (perluLengkapiIndividu && items.length > 0) {
    const diperkaya = await Promise.all(
      items.map(async (item) => {
        if (item.id_individu > 0) return item;
        const detail = await kirim<{
          success: boolean;
          data?: { id_individu?: number; id_anggota?: number | null };
        }>(PATH.pengelolaDetail(item.id_karyawan), accessToken, {
          method: "GET",
        });
        if (detail.success && detail.data) {
          return {
            ...item,
            id_individu: detail.data.id_individu ?? item.id_individu,
            id_anggota: detail.data.id_anggota ?? item.id_anggota,
          };
        }
        return item;
      }),
    );
    items = diperkaya;
  }

  if (filter.id_individu !== undefined) {
    items = items.filter((item) => item.id_individu === filter.id_individu);
  }

  const q = filter.q?.trim().toLowerCase();
  if (q) {
    items = items.filter(
      (item) =>
        item.nama.toLowerCase().includes(q) ||
        item.nip.toLowerCase().includes(q) ||
        item.posisi_fungsional.toLowerCase().includes(q) ||
        (item.nama_unit?.toLowerCase().includes(q) ?? false),
    );
  }

  if (perluFilterKlien) {
    const total = items.length;
    const limit = filter.limit ?? 20;
    const page = filter.page ?? 1;
    const mulai = (page - 1) * limit;
    return {
      ...hasil,
      data: items.slice(mulai, mulai + limit),
      meta: { page, limit, total },
    };
  }

  return {
    ...hasil,
    data: items,
  };
}

export async function tambahPengelola(
  accessToken: string,
  _idKoperasi: number,
  payload: TambahPengelolaPayload,
): Promise<TambahPengelolaApiResponse> {
  void _idKoperasi;
  const hasil = await kirim<TambahPengelolaApiResponse>(
    PATH.pengelola(),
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

/** USULAN: buat data anggota dari individu yang sudah ada (mis. pengelola). */
export function tambahAnggota(
  accessToken: string,
  _idKoperasi: number,
  payload: TambahAnggotaPayload,
): Promise<TambahAnggotaApiResponse> {
  void _idKoperasi;
  return kirim<TambahAnggotaApiResponse>(PATH.anggota(), accessToken, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
