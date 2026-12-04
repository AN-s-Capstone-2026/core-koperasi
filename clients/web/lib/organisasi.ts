import { API_BASE_URL } from "./auth";
import { terjemahkanErrorOrganisasi } from "./organisasi-helpers";
import type {
  AnggotaDropdownItem,
  CreateJabatanAnggotaPayload,
  CreateJenisAnggotaPayload,
  CreateStrukturalPayload,
  JabatanAnggotaRecord,
  JabatanKatalogItem,
  JenisAnggotaDetailItem,
  JenisAnggotaItem,
  OrganisasiResult,
  PaginationMeta,
  StrukturalOrganisasiItem,
  UnitKerjaItem,
  UpdateJabatanAnggotaPayload,
  UpdateJenisAnggotaPayload,
  UpdateStrukturalPayload,
} from "@/types/organisasi";

async function parseResult<T>(
  res: Response | null,
): Promise<OrganisasiResult<T>> {
  if (res === null) {
    return {
      success: false,
      status: 0,
      code: "NETWORK_ERROR",
      message: terjemahkanErrorOrganisasi("NETWORK_ERROR"),
    };
  }

  let body: Record<string, unknown> | null = null;
  try {
    body = (await res.json()) as Record<string, unknown>;
  } catch {
    body = null;
  }

  if (res.ok && body && body.success === true) {
    const rawMeta = body.meta as PaginationMeta | undefined;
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
    message: terjemahkanErrorOrganisasi(code, rawMessage),
  };
}

async function requestApi<T>(
  path: string,
  accessToken?: string,
  init: RequestInit = {},
): Promise<OrganisasiResult<T>> {
  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }

    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        ...headers,
        ...(init.headers as Record<string, string> | undefined),
      },
      cache: "no-store",
    });
    return await parseResult<T>(res);
  } catch {
    return await parseResult<T>(null);
  }
}

export async function fetchKatalogJabatan(): Promise<
  OrganisasiResult<JabatanKatalogItem[]>
> {
  const res = await requestApi<JabatanKatalogItem[]>("/jabatan");
  if (!res.success) return res;
  return { ...res, data: Array.isArray(res.data) ? res.data : [] };
}

export async function fetchStrukturalOrganisasi(): Promise<
  OrganisasiResult<StrukturalOrganisasiItem[]>
> {
  const res = await requestApi<StrukturalOrganisasiItem[]>("/struktural");
  if (!res.success) return res;
  return { ...res, data: Array.isArray(res.data) ? res.data : [] };
}

export async function createStruktural(
  accessToken: string,
  payload: CreateStrukturalPayload,
): Promise<OrganisasiResult<StrukturalOrganisasiItem>> {
  return requestApi<StrukturalOrganisasiItem>("/struktural", accessToken, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateStruktural(
  accessToken: string,
  idJabatan: number,
  payload: UpdateStrukturalPayload,
): Promise<OrganisasiResult<StrukturalOrganisasiItem>> {
  return requestApi<StrukturalOrganisasiItem>(
    `/struktural/${idJabatan}`,
    accessToken,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
}

export async function deleteStruktural(
  accessToken: string,
  idJabatan: number,
): Promise<OrganisasiResult<null>> {
  return requestApi<null>(`/struktural/${idJabatan}`, accessToken, {
    method: "DELETE",
  });
}

/**
 * Daftar penugasan jabatan anggota.
 *
 * `docs/api/06-pengurus-endpoints.md` tidak memuat endpoint daftar
 * jabatan-anggota (kontrak hanya punya #18/#19 per anggota), sehingga jalur
 * lama ini tetap dipakai (verdict AC41: *kept*) dan tidak ber-scope koperasi.
 */
export async function fetchJabatanAnggotaList(params?: {
  status?: string;
  id_jabatan?: number;
  page?: number;
  limit?: number;
}): Promise<OrganisasiResult<JabatanAnggotaRecord[]>> {
  const qs = new URLSearchParams();
  if (params?.status) qs.set("status", params.status);
  if (params?.id_jabatan && params.id_jabatan > 0) {
    qs.set("id_jabatan", String(params.id_jabatan));
  }
  if (params?.page && params.page > 0) qs.set("page", String(params.page));
  if (params?.limit && params.limit > 0) qs.set("limit", String(params.limit));

  const query = qs.toString();
  const res = await requestApi<JabatanAnggotaRecord[]>(
    `/jabatan-anggota${query ? `?${query}` : ""}`,
  );
  if (!res.success) return res;
  return { ...res, data: Array.isArray(res.data) ? res.data : [] };
}

export async function createJabatanAnggota(
  accessToken: string,
  idKoperasi: number,
  idAnggota: number,
  payload: CreateJabatanAnggotaPayload,
): Promise<OrganisasiResult<JabatanAnggotaRecord>> {
  // #18 hanya membaca identitas anggota dari path; `id_anggota` di body
  // diabaikan backend sehingga tidak lagi dikirim.
  const { id_anggota: _idAnggota, ...body } = payload;
  void _idAnggota;
  return requestApi<JabatanAnggotaRecord>(
    `/koperasi/${idKoperasi}/anggota/${idAnggota}/jabatan`,
    accessToken,
    {
      method: "POST",
      body: JSON.stringify(body),
    },
  );
}

export async function updateJabatanAnggota(
  accessToken: string,
  idKoperasi: number,
  idAnggota: number,
  idJabatan: number,
  payload: UpdateJabatanAnggotaPayload,
): Promise<OrganisasiResult<JabatanAnggotaRecord>> {
  return requestApi<JabatanAnggotaRecord>(
    `/koperasi/${idKoperasi}/anggota/${idAnggota}/jabatan/${idJabatan}`,
    accessToken,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
}

export async function deleteJabatanAnggota(
  accessToken: string,
  idKoperasi: number,
  idAnggota: number,
  idJabatan: number,
): Promise<OrganisasiResult<null>> {
  // Kontrak #19 tidak punya DELETE: pencopotan = menutup periode jabatan
  // dengan status `Dibatalkan` pada tanggal hari ini (perilaku yang sama
  // dengan soft-delete lama, tanpa menghapus baris riwayat).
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

export async function fetchAnggotaAktifDropdown(
  accessToken: string,
  idKoperasi: number,
): Promise<OrganisasiResult<AnggotaDropdownItem[]>> {
  const res = await requestApi<AnggotaDropdownItem[]>(
    `/koperasi/${idKoperasi}/anggota?status=Aktif&limit=100`,
    accessToken,
  );
  if (!res.success) return res;
  return { ...res, data: Array.isArray(res.data) ? res.data : [] };
}

export async function fetchJenisAnggotaList(): Promise<
  OrganisasiResult<JenisAnggotaItem[]>
> {
  const res = await requestApi<JenisAnggotaItem[]>("/jenis-anggota");
  if (!res.success) return res;
  return { ...res, data: Array.isArray(res.data) ? res.data : [] };
}

export async function fetchJenisAnggotaDetail(
  id: number,
): Promise<OrganisasiResult<JenisAnggotaDetailItem>> {
  return requestApi<JenisAnggotaDetailItem>(`/jenis-anggota/${id}`);
}

export async function createJenisAnggota(
  accessToken: string,
  payload: CreateJenisAnggotaPayload,
): Promise<OrganisasiResult<JenisAnggotaItem>> {
  return requestApi<JenisAnggotaItem>("/jenis-anggota", accessToken, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateJenisAnggota(
  accessToken: string,
  id: number,
  payload: UpdateJenisAnggotaPayload,
): Promise<OrganisasiResult<JenisAnggotaItem>> {
  return requestApi<JenisAnggotaItem>(`/jenis-anggota/${id}`, accessToken, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteJenisAnggota(
  accessToken: string,
  id: number,
): Promise<OrganisasiResult<null>> {
  return requestApi<null>(`/jenis-anggota/${id}`, accessToken, {
    method: "DELETE",
  });
}

export async function fetchUnitKerjaList(
  accessToken: string,
): Promise<OrganisasiResult<UnitKerjaItem[]>> {
  const res = await requestApi<UnitKerjaItem[]>("/unit-kerja", accessToken);
  if (!res.success) return res;
  return { ...res, data: Array.isArray(res.data) ? res.data : [] };
}
