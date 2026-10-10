import type {
  ApiSuccessResponse,
  MeResponseData,
  RegisterApiResponse,
  LoginApiResponse,
  VerifyEmailApiResponse,
} from "@/types/auth";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export async function fetchCurrentUser(
  accessToken: string,
): Promise<MeResponseData> {
  const response = await fetch(`${API_BASE_URL}/me`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  const result = (await response.json()) as
    | ApiSuccessResponse<MeResponseData>
    | { success: false; error?: { message?: string } };

  if (!response.ok || !result.success || !result.data) {
    throw new Error(
      !result.success && result.error?.message
        ? result.error.message
        : "Gagal mengambil data profil pengguna.",
    );
  }

  return result.data;
}

export async function registerUser(payload: {
  email: string;
  password: string;
}): Promise<RegisterApiResponse> {
  const response = await fetch(`${API_BASE_URL}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  return (await response.json()) as RegisterApiResponse;
}

export async function loginUser(payload: {
  identity: string;
  password: string;
}): Promise<LoginApiResponse> {
  const response = await fetch(`${API_BASE_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  return (await response.json()) as LoginApiResponse;
}

export async function verifyUserEmail(
  token: string,
): Promise<VerifyEmailApiResponse> {
  const response = await fetch(`${API_BASE_URL}/auth/verify-email`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  });

  return (await response.json()) as VerifyEmailApiResponse;
}
