import type {
  ApiErrorResponse,
  ApiSuccessResponse,
} from "@/types/auth";

/**
 * Notifikasi in-app milik sesi (backend: `GET /me/notifikasi`).
 *
 * Read path ini adalah Assumption A3 pada `.agent/tasks/endpoints-integration/spec.md`:
 * `docs/api/12-rat-endpoints.md` §7 mewajibkan consumer menulis notifikasi
 * in-app untuk anggota, tetapi tidak mendefinisikan endpoint baca. Penerima
 * selalu ditentukan sesi, sehingga path berada di bawah `/me`.
 */
export interface NotifikasiItem {
  id_notifikasi: number;
  id_koperasi: number | null;
  jenis: string;
  judul: string;
  pesan: string;
  entitas: string | null;
  id_entitas: string | null;
  tautan: string | null;
  /** ISO-8601 `+07:00`; `null` selama belum dibaca. */
  dibaca_pada: string | null;
  created_at: string;
}

export interface NotifikasiMeta {
  page: number;
  limit: number;
  total: number;
}

export type DaftarNotifikasiApiResponse =
  | (ApiSuccessResponse<NotifikasiItem[]> & {
      data: NotifikasiItem[];
      meta: NotifikasiMeta;
    })
  | ApiErrorResponse;

export type JumlahNotifikasiApiResponse =
  | (ApiSuccessResponse<{ belum_dibaca: number }> & {
      data: { belum_dibaca: number };
    })
  | ApiErrorResponse;

export type AksiNotifikasiApiResponse =
  | (ApiSuccessResponse<{ ditandai?: number }> & { message?: string })
  | ApiErrorResponse;
