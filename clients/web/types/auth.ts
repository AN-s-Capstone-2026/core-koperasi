export interface RegisterUserFormData {
  email: string; // Required by POST /auth/register
  password: string; // Required by POST /auth/register (min 8 chars)
  confirmPassword: string; // Client-side confirmation
}

export interface RegisterResponseData {
  id_user: number;
  email: string;
  status: string;
}

export interface LoginFormData {
  identifier: string;
  password: string;
  rememberMe: boolean;
}

export interface LoginResponseData {
  access_token: string;
  refresh_token: string;
  user: {
    id_user: string;
    email: string;
    status: string;
  };
}

export interface ApiSuccessResponse<T = undefined> {
  success: true;
  data?: T;
  message?: string;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export type RegisterApiResponse =
  | (ApiSuccessResponse<RegisterResponseData> & { data: RegisterResponseData })
  | ApiErrorResponse;

export type LoginApiResponse =
  | (ApiSuccessResponse<LoginResponseData> & { data: LoginResponseData })
  | ApiErrorResponse;

export type VerifyEmailApiResponse = ApiSuccessResponse | ApiErrorResponse;

export type ForgotPasswordApiResponse = ApiSuccessResponse | ApiErrorResponse;

export type ResetPasswordApiResponse = ApiSuccessResponse | ApiErrorResponse;

// Tipe untuk pengisian tabel "Individu" setelah User selesai membuat akun
export interface AlamatIndividu {
  kota: string;
  kecamatan: string;
  desa: string;
  rtRw: string;
}

export interface IndividuProfileData {
  idIndividu?: string;
  nik: string;
  nama: {
    namaDepan: string;
    namaBelakang: string;
  };
  ttl: {
    tempatLahir: string;
    tanggalLahir: string;
  };
  jenisKelamin: "Laki-laki" | "Perempuan" | "";
  statusHidup: "Hidup" | "Meninggal";
  noTelepon: string[];
  alamat: AlamatIndividu[];
}

export interface IndividuDetailData {
  id_individu: number;
  nama_depan: string;
  nama_belakang?: string | null;
  nik: string;
  kota: string;
  kecamatan?: string;
  desa?: string;
  rt_rw?: string;
  no_telepon?: string[];
}

export interface MeResponseData {
  id_user: number;
  email: string | null;
  username: string | null;
  status: "Aktif" | "Nonaktif" | "Locked" | "Pending";
  email_terverifikasi: boolean;
  individu?: IndividuDetailData | null;
  is_anggota?: boolean;
  /**
   * Identitas keanggotaan pemilik sesi.
   *
   * Opsional karena `/me` versi lama tidak mengirimnya. Dashboard anggota
   * memakai pasangan ini untuk memanggil endpoint simpanan per anggota (S8);
   * bila tidak ada, halaman menampilkan data contoh, bukan menebak id.
   */
  id_anggota?: number | null;
  id_koperasi?: number | null;
}

export interface CreateIndividuPayload {
  nama_depan: string;
  nama_belakang?: string;
  kota: string;
  kecamatan?: string;
  desa?: string;
  rt_rw?: string;
  nik: string;
  tempat_lahir?: string;
  tanggal_lahir: string;
  jenis_kelamin: "L" | "P" | "";
  no_telepon: string[];
}

export interface CreateIndividuResponseData {
  id_individu: number;
  nama_depan: string;
  nama_belakang?: string | null;
  nik: string;
  kota: string;
  no_telepon?: string[];
}

export type CreateIndividuApiResponse =
  | (ApiSuccessResponse<CreateIndividuResponseData> & {
      data: CreateIndividuResponseData;
    })
  | ApiErrorResponse;
