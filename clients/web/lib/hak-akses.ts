import { API_BASE_URL } from "./auth";
import { terjemahkanErrorHakAkses } from "./hak-akses-helpers";
import type {
  AdminUserDropdownItem,
  CreateHakUserIstimewaPayload,
  HakAksesApiError,
  HakAksesJabatanItem,
  HakAksesPengelolaItem,
  HakAksesResult,
  HakUserIstimewaItem,
  PengelolaDropdownItem,
  PermissionCatalogItem,
} from "@/types/hak-akses";

async function parseResult<T>(
  res: Response | null,
): Promise<HakAksesResult<T>> {
  if (res === null) {
    return {
      success: false,
      status: 0,
      code: "NETWORK_ERROR",
      message: terjemahkanErrorHakAkses("NETWORK_ERROR"),
    };
  }

  let body: Record<string, unknown> | null = null;
  try {
    body = (await res.json()) as Record<string, unknown>;
  } catch {
    body = null;
  }

  if (res.ok && body && body.success === true) {
    return {
      success: true,
      data: (body.data ?? null) as T,
      message: typeof body.message === "string" ? body.message : undefined,
    };
  }

  const errObj = (body as HakAksesApiError | null)?.error;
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
    message: terjemahkanErrorHakAkses(code, rawMessage),
  };
}

async function requestApi<T>(
  path: string,
  accessToken: string,
  init: RequestInit = {},
): Promise<HakAksesResult<T>> {
  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
        ...(init.headers || {}),
      },
      cache: "no-store",
    });
    return await parseResult<T>(res);
  } catch {
    return await parseResult<T>(null);
  }
}

export async function fetchKatalogPermissions(
  accessToken: string,
): Promise<HakAksesResult<PermissionCatalogItem[]>> {
  const res = await requestApi<PermissionCatalogItem[]>(
    "/permissions",
    accessToken,
  );
  if (!res.success) return res;
  return { ...res, data: Array.isArray(res.data) ? res.data : [] };
}

export async function fetchHakAksesJabatan(
  accessToken: string,
  idJabatan?: number,
): Promise<HakAksesResult<HakAksesJabatanItem[]>> {
  const query =
    typeof idJabatan === "number" && idJabatan > 0
      ? `?id_jabatan=${idJabatan}`
      : "";
  const res = await requestApi<HakAksesJabatanItem[]>(
    `/hak-akses/jabatan${query}`,
    accessToken,
  );
  if (!res.success) return res;
  return { ...res, data: Array.isArray(res.data) ? res.data : [] };
}

export async function assignHakAksesJabatan(
  accessToken: string,
  id_jabatan: number,
  kode_permission: string,
): Promise<HakAksesResult<null>> {
  return requestApi<null>("/hak-akses/jabatan", accessToken, {
    method: "POST",
    body: JSON.stringify({ id_jabatan, kode_permission }),
  });
}

export async function revokeHakAksesJabatan(
  accessToken: string,
  id_jabatan: number,
  kode_permission: string,
): Promise<HakAksesResult<null>> {
  return requestApi<null>(
    `/hak-akses/jabatan/${id_jabatan}/${encodeURIComponent(kode_permission)}`,
    accessToken,
    { method: "DELETE" },
  );
}

export async function fetchHakAksesPengelola(
  accessToken: string,
  idKaryawan?: number,
): Promise<HakAksesResult<HakAksesPengelolaItem[]>> {
  const query =
    typeof idKaryawan === "number" && idKaryawan > 0
      ? `?id_karyawan=${idKaryawan}`
      : "";
  const res = await requestApi<HakAksesPengelolaItem[]>(
    `/hak-akses/pengelola${query}`,
    accessToken,
  );
  if (!res.success) return res;
  return { ...res, data: Array.isArray(res.data) ? res.data : [] };
}

export async function assignHakAksesPengelola(
  accessToken: string,
  id_karyawan: number,
  kode_permission: string,
): Promise<HakAksesResult<{ id_karyawan: number; kode_permission: string }>> {
  return requestApi<{ id_karyawan: number; kode_permission: string }>(
    "/hak-akses/pengelola",
    accessToken,
    {
      method: "POST",
      body: JSON.stringify({ id_karyawan, kode_permission }),
    },
  );
}

export async function revokeHakAksesPengelola(
  accessToken: string,
  id_karyawan: number,
  kode_permission: string,
): Promise<HakAksesResult<null>> {
  return requestApi<null>(
    `/hak-akses/pengelola/${id_karyawan}/${encodeURIComponent(kode_permission)}`,
    accessToken,
    { method: "DELETE" },
  );
}

export async function fetchHakAksesJenisAnggota(
  accessToken: string,
  idJenisAnggota: number,
): Promise<HakAksesResult<PermissionCatalogItem[]>> {
  const res = await requestApi<PermissionCatalogItem[]>(
    `/jenis-anggota/${idJenisAnggota}/permissions`,
    accessToken,
  );
  if (!res.success) return res;
  return { ...res, data: Array.isArray(res.data) ? res.data : [] };
}

export async function assignHakAksesJenisAnggota(
  accessToken: string,
  idJenisAnggota: number,
  kode_permission: string,
): Promise<HakAksesResult<null>> {
  return requestApi<null>(
    `/jenis-anggota/${idJenisAnggota}/permissions`,
    accessToken,
    {
      method: "POST",
      body: JSON.stringify({ kode_permission }),
    },
  );
}

export async function revokeHakAksesJenisAnggota(
  accessToken: string,
  idJenisAnggota: number,
  kode_permission: string,
): Promise<HakAksesResult<null>> {
  return requestApi<null>(
    `/jenis-anggota/${idJenisAnggota}/permissions/${encodeURIComponent(kode_permission)}`,
    accessToken,
    { method: "DELETE" },
  );
}

export async function fetchHakUserIstimewa(
  accessToken: string,
  idUser?: number,
): Promise<HakAksesResult<HakUserIstimewaItem[]>> {
  const query =
    typeof idUser === "number" && idUser > 0 ? `?id_user=${idUser}` : "";
  const res = await requestApi<HakUserIstimewaItem[]>(
    `/hak-akses/user-istimewa${query}`,
    accessToken,
  );
  if (!res.success) return res;
  return { ...res, data: Array.isArray(res.data) ? res.data : [] };
}

export async function createHakUserIstimewa(
  accessToken: string,
  payload: CreateHakUserIstimewaPayload,
): Promise<HakAksesResult<HakUserIstimewaItem>> {
  return requestApi<HakUserIstimewaItem>(
    "/hak-akses/user-istimewa",
    accessToken,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}

export async function revokeHakUserIstimewa(
  accessToken: string,
  idHak: number,
): Promise<HakAksesResult<null>> {
  return requestApi<null>(`/hak-akses/user-istimewa/${idHak}`, accessToken, {
    method: "DELETE",
  });
}

export async function fetchPengelolaAktifDropdown(
  accessToken: string,
  idKoperasi: number,
): Promise<HakAksesResult<PengelolaDropdownItem[]>> {
  const res = await requestApi<PengelolaDropdownItem[]>(
    `/koperasi/${idKoperasi}/pengelola?status=Aktif&limit=100`,
    accessToken,
  );
  if (!res.success) return res;
  return { ...res, data: Array.isArray(res.data) ? res.data : [] };
}

export async function fetchUsersAktifDropdown(
  accessToken: string,
  search?: string,
): Promise<HakAksesResult<AdminUserDropdownItem[]>> {
  const params = new URLSearchParams({ status: "Aktif", limit: "100" });
  if (search && search.trim()) {
    params.set("search", search.trim());
  }
  const res = await requestApi<AdminUserDropdownItem[]>(
    `/users?${params.toString()}`,
    accessToken,
  );
  if (!res.success) return res;
  return { ...res, data: Array.isArray(res.data) ? res.data : [] };
}
