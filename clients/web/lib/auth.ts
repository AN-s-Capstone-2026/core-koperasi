import type {
  ApiSuccessResponse,
  MeResponseData,
  RegisterApiResponse,
  LoginApiResponse,
  VerifyEmailApiResponse,
  ForgotPasswordApiResponse,
  ResetPasswordApiResponse,
  CreateIndividuPayload,
  CreateIndividuApiResponse,
  UpdateIndividuPayload,
  UpdateIndividuApiResponse,
  ChangePasswordPayload,
  ChangePasswordApiResponse,
} from "@/types/auth";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

// Autentikasi harus selalu menuju API Go yang memvalidasi kredensial.
// `NEXT_PUBLIC_AUTH_API_URL` hanya dipakai untuk memisahkan origin auth saat
// pengembangan; tanpa itu auth mengikuti API_BASE_URL yang di produksi bernilai
// `/api`. Fallback loopback sebelumnya ikut ter-inline ke bundle sehingga login
// gagal di deployment mana pun selain localhost.
export const AUTH_API_BASE_URL =
  process.env.NEXT_PUBLIC_AUTH_API_URL || API_BASE_URL;

export async function fetchCurrentUser(
  accessToken: string,
): Promise<MeResponseData> {
  const response = await fetch(`${AUTH_API_BASE_URL}/me`, {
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
  const response = await fetch(`${AUTH_API_BASE_URL}/auth/register`, {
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
  const response = await fetch(`${AUTH_API_BASE_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  return (await response.json()) as LoginApiResponse;
}

export async function verifyUserEmail(
  token: string,
): Promise<VerifyEmailApiResponse> {
  const response = await fetch(`${AUTH_API_BASE_URL}/auth/verify-email`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  });

  return (await response.json()) as VerifyEmailApiResponse;
}

export async function forgotPassword(
  email: string,
): Promise<ForgotPasswordApiResponse> {
  const response = await fetch(`${AUTH_API_BASE_URL}/auth/forgot-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });

  return (await response.json()) as ForgotPasswordApiResponse;
}

export async function resetPassword(payload: {
  token: string;
  new_password: string;
}): Promise<ResetPasswordApiResponse> {
  const response = await fetch(`${AUTH_API_BASE_URL}/auth/reset-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  return (await response.json()) as ResetPasswordApiResponse;
}

export async function createIndividu(
  payload: CreateIndividuPayload,
  accessToken: string,
): Promise<CreateIndividuApiResponse> {
  const response = await fetch(`${AUTH_API_BASE_URL}/me/individu`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });

  return (await response.json()) as CreateIndividuApiResponse;
}

export async function updateIndividu(
  payload: UpdateIndividuPayload,
  accessToken: string,
): Promise<UpdateIndividuApiResponse> {
  const response = await fetch(`${AUTH_API_BASE_URL}/me/individu`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });

  return (await response.json()) as UpdateIndividuApiResponse;
}

export async function changePassword(
  payload: ChangePasswordPayload,
  accessToken: string,
): Promise<ChangePasswordApiResponse> {
  const response = await fetch(`${AUTH_API_BASE_URL}/me/change-password`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });

  return (await response.json()) as ChangePasswordApiResponse;
}

export async function logoutUser(accessToken: string): Promise<void> {
  try {
    await fetch(`${AUTH_API_BASE_URL}/auth/logout`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
  } catch (err) {
    console.error("Gagal logout ke backend:", err);
  }
}
