import { API_BASE_URL } from "./auth";
import type {
  AksiNotifikasiApiResponse,
  DaftarNotifikasiApiResponse,
  JumlahNotifikasiApiResponse,
  NotifikasiItem,
} from "@/types/notifikasi";

/**
 * Klien API notifikasi in-app (Assumption A3).
 *
 * `docs/api/12-rat-endpoints.md` §7 mewajibkan consumer outbox menulis
 * notifikasi in-app untuk seluruh anggota yang punya akun, sehingga
 * diperlukan jalur baca yang terautentikasi. Seluruh path berada di bawah
 * `/me`: penerima selalu ditentukan sesi server, tidak pernah dari parameter.
 *
 * Kegagalan jaringan dinormalkan menjadi bentuk error standar agar UI tidak
 * perlu try/catch.
 */

function gagalJaringan<T>(): T {
  return {
    success: false,
    error: {
      code: "NETWORK_ERROR",
      message: "Tidak dapat menghubungi server. Periksa koneksi Anda.",
    },
  } as unknown as T;
}

async function request<T>(
  path: string,
  token: string,
  init?: RequestInit,
): Promise<T> {
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        ...((init?.headers as Record<string, string> | undefined) ?? {}),
      },
    });
    return (await response.json()) as T;
  } catch {
    return gagalJaringan<T>();
  }
}

export interface FilterNotifikasi {
  /** Batasi ke satu koperasi; tanpa ini seluruh koperasi user ditampilkan. */
  idKoperasi?: number | null;
  belumDibaca?: boolean;
  page?: number;
  limit?: number;
}

function queryNotifikasi(filter: FilterNotifikasi = {}): string {
  const params = new URLSearchParams();
  if (filter.idKoperasi != null) {
    params.set("koperasi", String(filter.idKoperasi));
  }
  if (filter.belumDibaca) params.set("belum_dibaca", "true");
  if (filter.page != null) params.set("page", String(filter.page));
  if (filter.limit != null) params.set("limit", String(filter.limit));
  const query = params.toString();
  return query ? `?${query}` : "";
}

/** `GET /me/notifikasi?koperasi=&belum_dibaca=&page=&limit=`. */
export function fetchNotifikasi(
  token: string,
  filter: FilterNotifikasi = {},
) {
  return request<DaftarNotifikasiApiResponse>(
    `/me/notifikasi${queryNotifikasi(filter)}`,
    token,
  );
}

/** `GET /me/notifikasi/jumlah` — jumlah belum dibaca untuk badge lonceng. */
export function fetchJumlahNotifikasi(
  token: string,
  idKoperasi?: number | null,
) {
  const query = idKoperasi != null ? `?koperasi=${idKoperasi}` : "";
  return request<JumlahNotifikasiApiResponse>(
    `/me/notifikasi/jumlah${query}`,
    token,
  );
}

/** `PATCH /me/notifikasi/:idNotifikasi/dibaca`. */
export function tandaiNotifikasiDibaca(token: string, idNotifikasi: number) {
  return request<AksiNotifikasiApiResponse>(
    `/me/notifikasi/${idNotifikasi}/dibaca`,
    token,
    { method: "PATCH" },
  );
}

/** `POST /me/notifikasi/dibaca-semua`. */
export function tandaiSemuaNotifikasiDibaca(
  token: string,
  idKoperasi?: number | null,
) {
  const query = idKoperasi != null ? `?koperasi=${idKoperasi}` : "";
  return request<AksiNotifikasiApiResponse>(
    `/me/notifikasi/dibaca-semua${query}`,
    token,
    { method: "POST" },
  );
}

/** Ringkasan yang dibutuhkan panel lonceng sebelum detail dimuat. */
export function ringkasNotifikasi(
  items: NotifikasiItem[],
  batas = 5,
): NotifikasiItem[] {
  return items.slice(0, batas);
}
