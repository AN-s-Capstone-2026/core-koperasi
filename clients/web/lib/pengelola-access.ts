import { API_BASE_URL } from "./auth";
import { normalisasiKatalogPermissionPengelola } from "./pengelola-access-helpers";
import type {
  AccessTemplateApiResponse, AccessTemplateListApiResponse, CreateAccessTemplateInput,
  ManagerContextApiResponse, PermissionCatalogApiResponse, PermissionDefinition,
  UpdateAccessTemplateInput,
} from "@/types/pengelola-access";

async function call<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, ...(init?.headers ?? {}) },
    });
    return await response.json() as T;
  } catch {
    return { success: false, error: { code: "NETWORK_ERROR", message: "Tidak dapat menghubungi server." } } as T;
  }
}

const json = (body: unknown, idempotencyKey?: string): RequestInit => ({
  headers: { "Content-Type": "application/json", ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}) },
  body: JSON.stringify(body),
});

export async function fetchPermissionCatalog(token: string): Promise<PermissionCatalogApiResponse> {
  const result = await call<PermissionCatalogApiResponse>("/permissions/pengelola", token);
  if (!result.success) return result;
  return {
    ...result,
    data: normalisasiKatalogPermissionPengelola(result.data) as PermissionDefinition[],
  };
}
export const fetchAccessTemplates = (token: string, idKoperasi: number) =>
  call<AccessTemplateListApiResponse>(`/koperasi/${idKoperasi}/access-templates`, token);
export const fetchAccessTemplate = (token: string, idKoperasi: number, idTemplate: string) =>
  call<AccessTemplateApiResponse>(`/koperasi/${idKoperasi}/access-templates/${encodeURIComponent(idTemplate)}`, token);
export const createAccessTemplate = (token: string, idKoperasi: number, input: CreateAccessTemplateInput, key: string) =>
  call<AccessTemplateApiResponse>(`/koperasi/${idKoperasi}/access-templates`, token, { method: "POST", ...json(input, key) });
export const updateAccessTemplate = (token: string, idKoperasi: number, idTemplate: string, input: UpdateAccessTemplateInput, key: string) =>
  call<AccessTemplateApiResponse>(`/koperasi/${idKoperasi}/access-templates/${encodeURIComponent(idTemplate)}`, token, { method: "PATCH", ...json(input, key) });
export const deleteAccessTemplate = (token: string, idKoperasi: number, idTemplate: string, key: string) =>
  call<AccessTemplateApiResponse>(`/koperasi/${idKoperasi}/access-templates/${encodeURIComponent(idTemplate)}`, token, { method: "DELETE", headers: { "Idempotency-Key": key } });
export const assignAccessTemplate = (token: string, idKoperasi: number, idPengelola: number, idTemplate: string, key: string) =>
  call<AccessTemplateApiResponse>(`/koperasi/${idKoperasi}/pengelola/${idPengelola}/access-template`, token, { method: "PATCH", ...json({ id_template: idTemplate }, key) });
export const fetchMyPengelola = (token: string) => call<ManagerContextApiResponse>("/me/pengelola", token);
export const createIntentKey = () => crypto.randomUUID();
