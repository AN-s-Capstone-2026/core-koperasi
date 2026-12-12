import { API_BASE_URL } from "./auth";
import type { ApiSuccessResponse, ApiErrorResponse } from "@/types/auth";
import type {
  KonfigurasiApiResponse,
  KonfigurasiPendaftaran,
  PendaftaranAksiApiResponse,
  PendaftaranAnggotaCreateApiResponse,
  PendaftaranAnggotaDetail,
  PendaftaranAnggotaDetailApiResponse,
  PendaftaranAnggotaItem,
  PendaftaranAnggotaListApiResponse,
  JenisAnggotaApiResponse,
  StatusPendaftaranAnggota,
} from "@/types/pendaftaran";

/**
 * Klien API pendaftaran anggota (Pengurus & Calon Anggota Umum).
 *
 * Mengikuti pola `lib/auth.ts` dan `lib/pengurus.ts`: parsing JSON, tanpa
 * side-effect, tanpa menyimpan token. Semua fungsi mengembalikan respons apa
 * adanya agar halaman yang memutuskan tampilannya.
 *
 * Setiap fungsi menormalkan kegagalan jaringan / body non-JSON menjadi bentuk
 * error standar, sehingga pemanggil tidak perlu try/catch di lapisan UI.
 */

/** Hasil permintaan mentah; `null` menandai kegagalan jaringan. */
type HasilPermintaan = Response | null;

/** Kegagalan jaringan dalam bentuk respons error standar. */
function gagalJaringan<T>(): T {
  return {
    success: false,
    error: {
      code: "NETWORK_ERROR",
      message: "Tidak dapat menghubungi server. Periksa koneksi Anda.",
    },
  } as unknown as T;
}

/** Bungkus `fetch` agar kegagalan jaringan tidak melempar ke UI. */
async function request(
  url: string,
  accessToken?: string,
  init?: RequestInit,
): Promise<HasilPermintaan> {
  try {
    const headers: Record<string, string> = {
      ...((init?.headers as Record<string, string>) ?? {}),
    };
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }
    const res = await fetch(url, {
      ...init,
      headers,
    });
    if (!res.ok) {
      console.warn(`[API WARN] ${init?.method ?? "GET"} ${url} returned ${res.status}`);
    }
    return res;
  } catch (err) {
    console.error(`[API NETWORK ERROR] ${init?.method ?? "GET"} ${url}:`, err);
    return null;
  }
}

/** Normalkan kegagalan fetch / body non-JSON menjadi bentuk error standar. */
async function safeJson<T extends { success: boolean }>(
  hasil: HasilPermintaan,
): Promise<T> {
  if (hasil === null) return gagalJaringan<T>();

  const rawText = await hasil.text();
  try {
    const json = JSON.parse(rawText) as T;
    if (!hasil.ok) {
      console.error(`[API ERROR ${hasil.status}] Body:`, json);
    }
    return json;
  } catch {
    console.error(`[API ERROR ${hasil.status} Non-JSON Response]:`, rawText);
    return {
      success: false,
      error: {
        code: hasil.status === 404 ? "NOT_FOUND" : "INTERNAL_ERROR",
        message: rawText || `Server mengembalikan status ${hasil.status}`,
      },
    } as unknown as T;
  }
}

/* ============================================================
 * Konfigurasi Pendaftaran (#4/#5)
 * ============================================================ */

export async function fetchKonfigurasiPendaftaran(
  accessToken: string,
  idKoperasi: number,
): Promise<KonfigurasiApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/pendaftaran/konfigurasi`,
    accessToken,
    { method: "GET" },
  );
  return safeJson<KonfigurasiApiResponse>(hasil);
}

export async function simpanKonfigurasiPendaftaran(
  accessToken: string,
  idKoperasi: number,
  payload: KonfigurasiPendaftaran,
): Promise<KonfigurasiApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/pendaftaran/konfigurasi`,
    accessToken,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
  return safeJson<KonfigurasiApiResponse>(hasil);
}

/* ============================================================
 * Verifikasi Pendaftaran (#6–#10) — path ber-scope koperasi
 *
 * `docs/api/06-pengurus-endpoints.md` §C memakai istilah status Indonesia
 * (`Diajukan|Ditinjau|Disetujui|Ditolak`), sedangkan layar verifikasi yang
 * sudah ada memakai istilah internal (`Submitted|In_Review|Approved|Rejected`).
 * Normalisasi dilakukan di lapisan klien ini saja: permintaan selalu dikirim
 * memakai istilah kontrak, dan respons selalu dipetakan kembali ke istilah
 * internal agar UI tidak perlu diubah sekaligus.
 * ============================================================ */

const KONTRAK_KE_INTERNAL: Record<string, StatusPendaftaranAnggota> = {
  Diajukan: "Submitted",
  Ditinjau: "In_Review",
  Disetujui: "Approved",
  Ditolak: "Rejected",
};

const INTERNAL_KE_KONTRAK: Record<string, string> = {
  Submitted: "Diajukan",
  In_Review: "Ditinjau",
  Revision: "Ditinjau",
  Approved: "Disetujui",
  Rejected: "Ditolak",
};

/** Petakan status kontrak dari backend ke kosakata internal UI. */
function statusKeInternal(status: string): StatusPendaftaranAnggota {
  return (
    KONTRAK_KE_INTERNAL[status] ?? (status as StatusPendaftaranAnggota)
  );
}

/** Terima istilah kontrak maupun internal, kirim istilah kontrak. */
function statusFilterKeKontrak(status: string): string {
  return INTERNAL_KE_KONTRAK[status] ?? status;
}

/**
 * Bentuk mentah sebuah baris `GET /koperasi/:idKoperasi/pendaftaran` (#6).
 * Field di luar kontrak wajib (`id_pendaftaran`, `nama_pendaftar`, `email`,
 * `tanggal_ajuan`, `status`) bersifat aditif dan boleh tidak ada.
 */
interface PendaftaranReviewItemMentah {
  id_pendaftaran: number;
  nama_pendaftar: string;
  email: string | null;
  tanggal_ajuan: string | null;
  status: string;
  no_pendaftaran?: string;
  id_jenis_anggota?: number;
  nama_jenis?: string;
  tanggal_submit?: string | null;
}

interface PendaftaranMeta {
  page?: number;
  limit?: number;
  total?: number;
}

interface PendaftaranReviewListMentah {
  success: boolean;
  data?: PendaftaranReviewItemMentah[];
  meta?: PendaftaranMeta;
  message?: string;
  error?: { code: string; message: string };
}

function petakanItemReview(
  mentah: PendaftaranReviewItemMentah,
): PendaftaranAnggotaItem {
  return {
    id_pendaftaran: mentah.id_pendaftaran,
    no_pendaftaran: mentah.no_pendaftaran ?? "",
    nama_pendaftar: mentah.nama_pendaftar,
    email: mentah.email,
    id_jenis_anggota: mentah.id_jenis_anggota ?? 0,
    nama_jenis: mentah.nama_jenis ?? "",
    tanggal_submit: mentah.tanggal_submit ?? mentah.tanggal_ajuan ?? null,
    status: statusKeInternal(mentah.status),
  };
}

export interface FilterPendaftaranPengurus {
  status?: string;
  q?: string;
  page?: number;
  limit?: number;
}

/**
 * Daftar formulir pendaftaran (#6).
 *
 * `status` menerima istilah internal maupun kontrak; yang dikirim ke backend
 * selalu istilah kontrak.
 */
export async function fetchDaftarPendaftaran(
  accessToken: string,
  idKoperasi: number,
  status?: string | "Semua",
  filter: { q?: string; page?: number; limit?: number } = {},
): Promise<PendaftaranAnggotaListApiResponse> {
  const params = new URLSearchParams();
  if (status && status !== "Semua") {
    params.set("status", statusFilterKeKontrak(status));
  }
  if (filter.q?.trim()) params.set("q", filter.q.trim());
  if (filter.page) params.set("page", String(filter.page));
  if (filter.limit) params.set("limit", String(filter.limit));

  const query = params.toString() ? `?${params.toString()}` : "";
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/pendaftaran${query}`,
    accessToken,
    { method: "GET" },
  );
  const json = await safeJson<PendaftaranReviewListMentah>(hasil);

  if (!json.success) {
    return json as unknown as PendaftaranAnggotaListApiResponse;
  }

  return {
    success: true,
    data: (json.data ?? []).map(petakanItemReview),
    meta: {
      page: json.meta?.page ?? filter.page ?? 1,
      limit: json.meta?.limit ?? filter.limit ?? 20,
      total: json.meta?.total ?? (json.data ?? []).length,
    },
  };
}

/**
 * Detail formulir + berkas (#7).
 *
 * Kontrak #7 hanya mewajibkan `berkas[]`; backend juga mengirim identitas
 * lengkap dan `dokumen[]` (aditif) yang dipakai layar verifikasi berkas.
 */
export async function fetchDetailPendaftaran(
  accessToken: string,
  idKoperasi: number,
  idPendaftaran: number,
): Promise<PendaftaranAnggotaDetailApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/pendaftaran/${idPendaftaran}`,
    accessToken,
    { method: "GET" },
  );
  const json = await safeJson<
    | (ApiSuccessResponse<PendaftaranAnggotaDetail> & {
        data: PendaftaranAnggotaDetail;
      })
    | ApiErrorResponse
  >(hasil);

  if (!json.success || !json.data) return json;

  const data: PendaftaranAnggotaDetail = {
    ...json.data,
    status: statusKeInternal(json.data.status),
    // `catatan` (kontrak) dan `catatan_pengurus` (aditif) bernilai sama;
    // backend mengirim keduanya untuk kompatibilitas layar lama.
    catatan: json.data.catatan ?? json.data.catatan_pengurus ?? null,
    catatan_pengurus:
      json.data.catatan_pengurus ?? json.data.catatan ?? null,
    berkas: json.data.berkas ?? [],
    dokumen: json.data.dokumen ?? [],
  };

  return { ...json, data };
}

/**
 * Tandai formulir sedang ditinjau (#8).
 *
 * Backend hanya menerima `{"status":"Ditinjau"}` untuk transisi
 * `Diajukan → Ditinjau`; nilai lain dijawab `409 INVALID_STATUS_TRANSITION`.
 * Parameter `status` dipertahankan agar pemanggil lama tetap kompatibel, tetapi
 * nilainya tidak dikirim.
 */
export async function ubahStatusPendaftaran(
  accessToken: string,
  idKoperasi: number,
  idPendaftaran: number,
  status: string = "Ditinjau",
): Promise<PendaftaranAksiApiResponse> {
  void status;
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/pendaftaran/${idPendaftaran}/status`,
    accessToken,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "Ditinjau" }),
    },
  );
  return safeJson<PendaftaranAksiApiResponse>(hasil);
}

export interface SetujuiPendaftaranData {
  id_anggota: number;
  no_anggota: string;
  status_ratifikasi: string;
  catatan: string;
}

export type SetujuiPendaftaranApiResponse =
  | (ApiSuccessResponse<SetujuiPendaftaranData> & {
      data: SetujuiPendaftaranData;
    })
  | ApiErrorResponse;

/**
 * Setujui pendaftaran (#9).
 *
 * Jika formulir masih `Diajukan`, backend mensyaratkan transisi lewat
 * `Ditinjau` lebih dulu (kontrak #9 hanya sah dari `Ditinjau`); pemanggil lama
 * yang mengirim status permohonan saat ini tetap didukung lewat langkah
 * transisi eksplisit di sini.
 */
export async function setujuiPendaftaran(
  accessToken: string,
  idKoperasi: number,
  idPendaftaran: number,
  statusSaatIni?: string,
): Promise<SetujuiPendaftaranApiResponse> {
  if (statusSaatIni && statusKeInternal(statusSaatIni) === "Submitted") {
    const pindah = await ubahStatusPendaftaran(
      accessToken,
      idKoperasi,
      idPendaftaran,
    );
    if (!pindah.success) {
      return pindah as unknown as SetujuiPendaftaranApiResponse;
    }
  }

  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/pendaftaran/${idPendaftaran}/setujui`,
    accessToken,
    { method: "POST" },
  );
  return safeJson<SetujuiPendaftaranApiResponse>(hasil);
}

/**
 * Tolak pendaftaran (#10).
 *
 * `alasan` wajib (minimal 1 karakter) dan disimpan backend ke `catatan`.
 */
export async function tolakPendaftaran(
  accessToken: string,
  idKoperasi: number,
  idPendaftaran: number,
  alasan: string,
  statusSaatIni?: string,
): Promise<PendaftaranAksiApiResponse> {
  if (statusSaatIni && statusKeInternal(statusSaatIni) === "Submitted") {
    const pindah = await ubahStatusPendaftaran(
      accessToken,
      idKoperasi,
      idPendaftaran,
    );
    if (!pindah.success) return pindah;
  }

  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/pendaftaran/${idPendaftaran}/tolak`,
    accessToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ alasan }),
    },
  );
  return safeJson<PendaftaranAksiApiResponse>(hasil);
}

/**
 * Ambil isi berkas sebagai blob URL untuk pratinjau / unduh.
 * Mengembalikan `null` bila gagal.
 */
export async function fetchBerkasBlobUrl(
  accessToken: string,
  idBerkas: number,
): Promise<string | null> {
  const hasil = await request(
    `${API_BASE_URL}/berkas/${idBerkas}`,
    accessToken,
    { method: "GET" },
  );

  if (hasil === null || !hasil.ok) return null;

  try {
    const blob = await hasil.blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

/* ============================================================
 * Alur Pendaftaran Anggota Pengguna Umum
 * (`docs/api/07-implementasi-kelompok-b-pendaftaran.md` T-937–T-942)
 * ============================================================ */

/**
 * Mengambil daftar jenis anggota yang aktif (publik).
 */
export async function fetchDaftarJenisAnggota(
  accessToken?: string,
): Promise<JenisAnggotaApiResponse> {
  const hasil = await request(`${API_BASE_URL}/jenis-anggota`, accessToken, {
    method: "GET",
  });
  return safeJson<JenisAnggotaApiResponse>(hasil);
}

/**
 * Membuat draft pendaftaran anggota baru (T-937).
 * Syarat:
 * 1. Profil individu lengkap (NIK, nama, TTL, JK, kota, kec, desa, RT/RW, minimal 1 no telepon).
 * 2. KTP dan KK aktif berstatus Diterima.
 * 3. Belum memiliki permohonan pendaftaran aktif.
 */
export async function buatDraftPendaftaran(
  accessToken: string,
  idJenisAnggota: number,
): Promise<PendaftaranAnggotaCreateApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/pendaftaran-anggota`,
    accessToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id_jenis_anggota: idJenisAnggota }),
    },
  );
  return safeJson<PendaftaranAnggotaCreateApiResponse>(hasil);
}

/**
 * Mengambil daftar pendaftaran milik pengguna saat ini (T-938).
 */
export async function fetchRiwayatPendaftaranSaya(
  accessToken: string,
  filter?: { status?: string; page?: number; limit?: number },
): Promise<PendaftaranAnggotaListApiResponse> {
  const params = new URLSearchParams();
  if (filter?.status) params.append("status", filter.status);
  if (filter?.page) params.append("page", String(filter.page));
  if (filter?.limit) params.append("limit", String(filter.limit));

  const query = params.toString() ? `?${params.toString()}` : "";
  const hasil = await request(
    `${API_BASE_URL}/pendaftaran-anggota${query}`,
    accessToken,
    { method: "GET" },
  );
  return safeJson<PendaftaranAnggotaListApiResponse>(hasil);
}

/**
 * Mengambil detail pendaftaran anggota berdasarkan ID (T-939).
 */
export async function fetchDetailPendaftaranSaya(
  accessToken: string,
  idPendaftaran: number,
): Promise<PendaftaranAnggotaDetailApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/pendaftaran-anggota/${idPendaftaran}`,
    accessToken,
    { method: "GET" },
  );
  return safeJson<PendaftaranAnggotaDetailApiResponse>(hasil);
}

/**
 * Mengirimkan permohonan pendaftaran ke pengurus (T-940).
 * Status berubah dari 'Draft' atau 'Revision' menjadi 'Submitted'.
 */
export async function submitPengajuanPendaftaran(
  accessToken: string,
  idPendaftaran: number,
): Promise<PendaftaranAksiApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/pendaftaran-anggota/${idPendaftaran}/submit`,
    accessToken,
    { method: "POST" },
  );
  return safeJson<PendaftaranAksiApiResponse>(hasil);
}

/**
 * Membatalkan / menghapus permohonan pendaftaran (T-942).
 * Hanya dapat dilakukan untuk permohonan dengan status 'Draft', 'Submitted', atau 'Revision'.
 */
export async function batalkanPendaftaranSaya(
  accessToken: string,
  idPendaftaran: number,
): Promise<PendaftaranAksiApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/pendaftaran-anggota/${idPendaftaran}`,
    accessToken,
    { method: "DELETE" },
  );
  return safeJson<PendaftaranAksiApiResponse>(hasil);
}

/* ============================================================
 * Alias kompatibilitas nama lama
 *
 * Nama fungsi ini dipakai layar verifikasi sebelum migrasi ke path
 * ber-scope koperasi. Semuanya menunjuk ke fungsi ber-scope di atas supaya
 * tidak ada jalur kedua yang perlu dirawat.
 * ============================================================ */

/** @deprecated gunakan {@link fetchDaftarPendaftaran}. */
export async function fetchDaftarPendaftaranPengurus(
  accessToken: string,
  idKoperasi: number,
  filter?: { status?: string; page?: number; limit?: number },
): Promise<PendaftaranAnggotaListApiResponse> {
  return fetchDaftarPendaftaran(
    accessToken,
    idKoperasi,
    filter?.status ?? "Semua",
    { page: filter?.page, limit: filter?.limit },
  );
}

/** @deprecated gunakan {@link fetchDetailPendaftaran}. */
export async function fetchDetailPendaftaranPengurus(
  accessToken: string,
  idKoperasi: number,
  idPendaftaran: number,
): Promise<PendaftaranAnggotaDetailApiResponse> {
  return fetchDetailPendaftaran(accessToken, idKoperasi, idPendaftaran);
}

/** @deprecated gunakan {@link ubahStatusPendaftaran}. */
export async function mulaiReviewPendaftaran(
  accessToken: string,
  idKoperasi: number,
  idPendaftaran: number,
): Promise<PendaftaranAksiApiResponse> {
  return ubahStatusPendaftaran(accessToken, idKoperasi, idPendaftaran);
}

/**
 * @deprecated gunakan {@link setujuiPendaftaran}.
 *
 * Parameter `idJenisAnggotaTerpilih` tidak lagi dipakai: kontrak #9 membuat
 * anggota memakai `jenis_anggota` formulir, dan perubahan setelahnya dilakukan
 * lewat `PATCH /koperasi/:idKoperasi/anggota/:idAnggota` (#14).
 */
export async function setujuiPendaftaranAnggota(
  accessToken: string,
  idKoperasi: number,
  idPendaftaran: number,
  statusSaatIni: string,
  idJenisAnggotaTerpilih?: number,
): Promise<SetujuiPendaftaranApiResponse> {
  const hasil = await setujuiPendaftaran(
    accessToken,
    idKoperasi,
    idPendaftaran,
    statusSaatIni,
  );

  if (hasil.success && idJenisAnggotaTerpilih && idJenisAnggotaTerpilih > 0) {
    await request(
      `${API_BASE_URL}/koperasi/${idKoperasi}/anggota/${hasil.data.id_anggota}`,
      accessToken,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id_jenis_anggota: idJenisAnggotaTerpilih }),
      },
    );
  }

  return hasil;
}

/** @deprecated gunakan {@link tolakPendaftaran}. */
export async function tolakPendaftaranAnggota(
  accessToken: string,
  idKoperasi: number,
  idPendaftaran: number,
  statusSaatIni: string,
  alasan: string,
): Promise<PendaftaranAksiApiResponse> {
  return tolakPendaftaran(
    accessToken,
    idKoperasi,
    idPendaftaran,
    alasan,
    statusSaatIni,
  );
}
