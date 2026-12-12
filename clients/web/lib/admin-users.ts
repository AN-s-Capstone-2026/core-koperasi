import { API_BASE_URL } from "./auth";
import { terjemahkanErrorAdminUser } from "./admin-users-helpers";
import type {
  AdminUserDetail,
  AdminUserListItem,
  AdminUserResult,
  AdminUsersPaginationMeta,
  FilterAdminUsers,
  StatusAkunUser,
} from "@/types/admin-users";

async function parseResult<T>(
  res: Response | null,
): Promise<AdminUserResult<T>> {
  if (res === null) {
    return {
      success: false,
      status: 0,
      code: "NETWORK_ERROR",
      message: terjemahkanErrorAdminUser("NETWORK_ERROR"),
    };
  }

  let body: Record<string, unknown> | null = null;
  try {
    body = (await res.json()) as Record<string, unknown>;
  } catch {
    body = null;
  }

  if (res.ok && body && body.success === true) {
    const rawMeta = body.meta as AdminUsersPaginationMeta | undefined;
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
    message: terjemahkanErrorAdminUser(code, rawMessage),
  };
}

async function requestApi<T>(
  path: string,
  accessToken: string,
  init: RequestInit = {},
): Promise<AdminUserResult<T>> {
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

export async function fetchDaftarUsers(
  accessToken: string,
  filter: FilterAdminUsers = {},
): Promise<AdminUserResult<AdminUserListItem[]>> {
  const qs = new URLSearchParams();
  if (filter.status) qs.set("status", filter.status);
  if (filter.search?.trim()) qs.set("search", filter.search.trim());
  if (filter.page && filter.page > 0) qs.set("page", String(filter.page));
  if (filter.limit && filter.limit > 0) qs.set("limit", String(filter.limit));

  const query = qs.toString();
  const res = await requestApi<AdminUserListItem[]>(
    `/users${query ? `?${query}` : ""}`,
    accessToken,
  );
  if (!res.success) return res;
  return { ...res, data: Array.isArray(res.data) ? res.data : [] };
}

export async function fetchDetailUser(
  accessToken: string,
  idUser: number,
): Promise<AdminUserResult<AdminUserDetail>> {
  return requestApi<AdminUserDetail>(`/users/${idUser}`, accessToken);
}

export async function updateStatusUser(
  accessToken: string,
  idUser: number,
  status: StatusAkunUser,
): Promise<AdminUserResult<AdminUserDetail>> {
  return requestApi<AdminUserDetail>(`/users/${idUser}`, accessToken, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}
