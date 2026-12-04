import { API_BASE_URL } from "./auth";
import { terjemahkanErrorAuditKeputusan } from "./audit-keputusan-helpers";
import type {
  AnggotaHistoryItem,
  AuditKeputusanResult,
  AuditLogDetailItem,
  AuditLogFilterParams,
  AuditLogItem,
  AuditPaginationMeta,
  PendaftaranRiwayatItem,
} from "@/types/audit-keputusan";

async function parseResult<T>(
  res: Response | null,
): Promise<AuditKeputusanResult<T>> {
  if (res === null) {
    return {
      success: false,
      status: 0,
      code: "NETWORK_ERROR",
      message: terjemahkanErrorAuditKeputusan("NETWORK_ERROR"),
    };
  }

  let body: Record<string, unknown> | null = null;
  try {
    body = (await res.json()) as Record<string, unknown>;
  } catch {
    body = null;
  }

  if (res.ok && body && body.success === true) {
    const rawMeta = body.meta as AuditPaginationMeta | undefined;
    return {
      success: true,
      data: (body.data ?? null) as T,
      meta: rawMeta,
      message: typeof body.message === "string" ? body.message : undefined,
    };
  }

  const errObj = body?.error as
    | { code?: unknown; message?: unknown }
    | undefined;
  const code =
    typeof errObj?.code === "string"
      ? errObj.code
      : res.status === 403
        ? "FORBIDDEN"
        : res.status === 401
          ? "UNAUTHORIZED"
          : undefined;
  const rawMessage =
    typeof errObj?.message === "string"
      ? errObj.message
      : typeof body?.message === "string"
        ? body.message
        : undefined;

  return {
    success: false,
    status: res.status,
    code,
    message: terjemahkanErrorAuditKeputusan(code, rawMessage),
  };
}

async function requestApi<T>(
  path: string,
  accessToken: string,
  init: RequestInit = {},
): Promise<AuditKeputusanResult<T>> {
  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
        ...(init.headers as Record<string, string> | undefined),
      },
      cache: "no-store",
    });
    return await parseResult<T>(res);
  } catch {
    return await parseResult<T>(null);
  }
}

export async function fetchAuditLogList(
  accessToken: string,
  params: AuditLogFilterParams = {},
): Promise<AuditKeputusanResult<AuditLogItem[]>> {
  const qs = new URLSearchParams();
  if (params.id_user && params.id_user > 0) {
    qs.set("id_user", String(params.id_user));
  }
  if (params.entitas?.trim()) qs.set("entitas", params.entitas.trim());
  if (params.aksi?.trim()) qs.set("aksi", params.aksi.trim());
  if (params.tanggal_dari?.trim()) {
    qs.set("tanggal_dari", params.tanggal_dari.trim());
  }
  if (params.tanggal_sampai?.trim()) {
    qs.set("tanggal_sampai", params.tanggal_sampai.trim());
  }
  if (params.page && params.page > 0) qs.set("page", String(params.page));
  if (params.limit && params.limit > 0) qs.set("limit", String(params.limit));

  const query = qs.toString();
  const res = await requestApi<AuditLogItem[]>(
    `/audit-log${query ? `?${query}` : ""}`,
    accessToken,
  );
  if (!res.success) return res;
  return { ...res, data: Array.isArray(res.data) ? res.data : [] };
}

export async function fetchAuditLogDetail(
  accessToken: string,
  idLog: number,
): Promise<AuditKeputusanResult<AuditLogDetailItem>> {
  return requestApi<AuditLogDetailItem>(`/audit-log/${idLog}`, accessToken);
}

/**
 * Riwayat keanggotaan (histori keputusan + audit anggota).
 *
 * `docs/api/06-pengurus-endpoints.md` tidak memuat endpoint riwayat anggota,
 * sehingga jalur lama ini tetap dipakai (verdict AC41: *kept*).
 */
export async function fetchRiwayatAnggota(
  accessToken: string,
  idAnggota: number,
): Promise<AuditKeputusanResult<AnggotaHistoryItem[]>> {
  const res = await requestApi<AnggotaHistoryItem[]>(
    `/anggota/${idAnggota}/riwayat`,
    accessToken,
  );
  if (!res.success) return res;
  return { ...res, data: Array.isArray(res.data) ? res.data : [] };
}

/**
 * Berhentikan keanggotaan (#14).
 *
 * Kontrak mengganti `DELETE /anggota/:id` dengan `PATCH` parsial yang
 * menetapkan `status_keanggotaan = "Keluar"` beserta `tanggal_keluar`.
 */
export async function keluarkanAnggota(
  accessToken: string,
  idKoperasi: number,
  idAnggota: number,
): Promise<AuditKeputusanResult<null>> {
  return requestApi<null>(
    `/koperasi/${idKoperasi}/anggota/${idAnggota}`,
    accessToken,
    {
      method: "PATCH",
      body: JSON.stringify({
        status_keanggotaan: "Keluar",
        tanggal_keluar: hariIniIso(),
      }),
    },
  );
}

/**
 * Copot jabatan anggota (#19).
 *
 * Kontrak tidak menyediakan `DELETE /jabatan-anggota`; pencopotan dilakukan
 * dengan menutup periode jabatan berstatus `Dibatalkan`, sehingga baris
 * riwayat tetap tersimpan.
 */
export async function copotJabatanAnggota(
  accessToken: string,
  idKoperasi: number,
  idAnggota: number,
  idJabatan: number,
): Promise<AuditKeputusanResult<null>> {
  return requestApi<null>(
    `/koperasi/${idKoperasi}/anggota/${idAnggota}/jabatan/${idJabatan}`,
    accessToken,
    {
      method: "PATCH",
      body: JSON.stringify({
        status: "Dibatalkan",
        periode_selesai: hariIniIso(),
      }),
    },
  );
}

/** Tanggal bisnis hari ini (`YYYY-MM-DD`, zona Asia/Jakarta). */
function hariIniIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/**
 * Riwayat formulir pendaftaran (T-943, `docs/api/07-implementasi-kelompok-b-pendaftaran.md`).
 * Jalur ini tetap kontrak apa adanya.
 */
export async function fetchRiwayatPendaftaran(
  accessToken: string,
  idPendaftaran: number,
): Promise<AuditKeputusanResult<PendaftaranRiwayatItem[]>> {
  const res = await requestApi<PendaftaranRiwayatItem[]>(
    `/pendaftaran-anggota/${idPendaftaran}/riwayat`,
    accessToken,
  );
  if (!res.success) return res;
  return { ...res, data: Array.isArray(res.data) ? res.data : [] };
}
