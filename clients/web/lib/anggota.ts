import { API_BASE_URL } from "./auth";
import { fetchDaftarPendaftaran, fetchDetailPendaftaran } from "./pendaftaran";
import type {
  AnggotaAksiApiResponse,
  AnggotaDetailApiResponse,
  AnggotaListApiResponse,
  GantiPeranApiResponse,
  GantiPeranPayload,
  OpsiApiResponse,
  OpsiJabatan,
  OpsiJenisAnggota,
  OpsiPeranApiResponse,
  OpsiUnitKerja,
  StatusKeanggotaan,
  TambahJabatanPayload,
  UbahJabatanPayload,
  UbahKeanggotaanPayload,
} from "@/types/anggota";

/**
 * Klien API area pengurus — Buku Anggota.
 *
 * Mengikuti pola `lib/pendaftaran.ts`: parsing JSON, tanpa side-effect, tanpa
 * menyimpan token. Semua fungsi mengembalikan respons apa adanya agar halaman
 * yang memutuskan tampilannya, dan kegagalan jaringan dinormalkan menjadi
 * bentuk error standar sehingga UI tidak perlu try/catch.
 *
 * Endpoint kontrak: docs/api/02-pengurus-endpoints.md §D (#12–#19).
 *
 * Catatan: **tidak ada** fungsi tulis untuk data pribadi (`INDIVIDU`,
 * `INDIVIDU_TELEPON`, `NIK`). Pengurus hanya boleh mengubah data keanggotaan
 * dan jabatan; data pribadi read-only (§e).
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

async function request(
  url: string,
  accessToken: string,
  init?: RequestInit,
): Promise<HasilPermintaan> {
  try {
    return await fetch(url, {
      ...init,
      headers: {
        ...(init?.headers ?? {}),
        Authorization: `Bearer ${accessToken}`,
      },
    });
  } catch {
    return null;
  }
}

async function safeJson<T extends { success: boolean }>(
  hasil: HasilPermintaan,
): Promise<T> {
  if (hasil === null) return gagalJaringan<T>();

  try {
    return (await hasil.json()) as T;
  } catch {
    return {
      success: false,
      error: {
        code: hasil.status === 404 ? "NOT_FOUND" : "INTERNAL_ERROR",
        message: "Gagal membaca respons server.",
      },
    } as unknown as T;
  }
}

/** Susun query string dari pasangan yang boleh kosong. */
function queryString(params: Record<string, string | number | undefined>): string {
  const bagian = Object.entries(params)
    .filter(([, nilai]) => nilai !== undefined && nilai !== "")
    .map(
      ([kunci, nilai]) =>
        `${encodeURIComponent(kunci)}=${encodeURIComponent(String(nilai))}`,
    );

  return bagian.length > 0 ? `?${bagian.join("&")}` : "";
}

/** Normalisasi tanggal ISO (`YYYY-MM-DDTHH:mm:ssZ`) menjadi `YYYY-MM-DD`. */
function normalizeDateOnly(value: string | null | undefined): string | null | undefined {
  if (value === undefined || value === null) return value;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(trimmed);
  return match ? match[1] : trimmed;
}

/* ============================================================
 * Daftar & detail
 * ============================================================ */

export interface FilterAnggota {
  q?: string;
  status?: StatusKeanggotaan | "Semua";
  id_jenis_anggota?: number;
  page?: number;
  limit?: number;
}

export async function fetchDaftarAnggota(
  accessToken: string,
  idKoperasi: number,
  filter: FilterAnggota = {},
): Promise<AnggotaListApiResponse> {
  const query = queryString({
    q: filter.q?.trim() || undefined,
    status:
      filter.status && filter.status !== "Semua" ? filter.status : undefined,
    id_jenis_anggota: filter.id_jenis_anggota,
    page: filter.page,
    limit: filter.limit,
  });

  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/anggota${query}`,
    accessToken,
    { method: "GET" },
  );

  return safeJson<AnggotaListApiResponse>(hasil);
}

export async function fetchDetailAnggota(
  accessToken: string,
  idKoperasi: number,
  idAnggota: number,
): Promise<AnggotaDetailApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/anggota/${idAnggota}`,
    accessToken,
    { method: "GET" },
  );

  return safeJson<AnggotaDetailApiResponse>(hasil);
}

/* ============================================================
 * Tulis — data keanggotaan (ANGGOTA)
 * ============================================================ */

export async function ubahKeanggotaan(
  accessToken: string,
  idKoperasi: number,
  idAnggota: number,
  payload: UbahKeanggotaanPayload,
): Promise<AnggotaAksiApiResponse> {
  const body: UbahKeanggotaanPayload = {
    no_anggota: payload.no_anggota,
    id_jenis_anggota: payload.id_jenis_anggota,
    status_keanggotaan: payload.status_keanggotaan,
    tanggal_masuk: normalizeDateOnly(payload.tanggal_masuk) ?? payload.tanggal_masuk,
    tanggal_keluar: normalizeDateOnly(payload.tanggal_keluar) ?? null,
    id_unit_kerja: payload.id_unit_kerja,
  };

  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/anggota/${idAnggota}`,
    accessToken,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );

  const json = await safeJson<AnggotaAksiApiResponse>(hasil);
  if (!json.success) return json;

  // Backend Update tidak mengisi `dapat_mengubah`; muat ulang GET /anggota/:id agar state penuh tetap sinkron.
  const detail = await fetchDetailAnggota(accessToken, idKoperasi, idAnggota);
  if (detail.success) return detail;

  return {
    ...json,
    data: {
      ...json.data,
      dapat_mengubah: true,
    },
  };
}

/* ============================================================
 * Tulis — jabatan (JABATAN_ANGGOTA)
 * ============================================================ */

export async function tambahJabatan(
  accessToken: string,
  idKoperasi: number,
  idAnggota: number,
  payload: TambahJabatanPayload,
): Promise<AnggotaAksiApiResponse> {
  const body = {
    id_anggota: idAnggota,
    id_jabatan: payload.id_jabatan,
    periode_mulai: normalizeDateOnly(payload.periode_mulai) ?? payload.periode_mulai,
    periode_selesai: normalizeDateOnly(payload.periode_selesai) ?? null,
    no_sk: payload.no_sk,
    tanggal_sk: normalizeDateOnly(payload.tanggal_sk) ?? payload.tanggal_sk,
  };

  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/anggota/${idAnggota}/jabatan`,
    accessToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );

  const json = await safeJson<AnggotaAksiApiResponse>(hasil);
  if (!json.success) return json;

  // POST /jabatan-anggota mengembalikan JabatanAnggotaDTO; ambil ulang detail anggota lengkap untuk UI.
  return fetchDetailAnggota(accessToken, idKoperasi, idAnggota);
}

export async function ubahJabatan(
  accessToken: string,
  idKoperasi: number,
  idAnggota: number,
  idJabatan: number,
  payload: UbahJabatanPayload,
): Promise<AnggotaAksiApiResponse> {
  const body: UbahJabatanPayload = {
    ...(payload.periode_mulai !== undefined
      ? {
          periode_mulai:
            normalizeDateOnly(payload.periode_mulai) ?? payload.periode_mulai,
        }
      : {}),
    ...(payload.periode_selesai !== undefined
      ? { periode_selesai: normalizeDateOnly(payload.periode_selesai) ?? null }
      : {}),
    ...(payload.no_sk !== undefined ? { no_sk: payload.no_sk } : {}),
    ...(payload.tanggal_sk !== undefined
      ? {
          tanggal_sk: normalizeDateOnly(payload.tanggal_sk) ?? payload.tanggal_sk,
        }
      : {}),
    ...(payload.status !== undefined ? { status: payload.status } : {}),
  };

  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/anggota/${idAnggota}/jabatan/${idJabatan}`,
    accessToken,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );

  const json = await safeJson<AnggotaAksiApiResponse>(hasil);
  if (!json.success) return json;

  // PATCH /jabatan-anggota mengembalikan JabatanAnggotaDTO; ambil ulang detail anggota lengkap untuk UI.
  return fetchDetailAnggota(accessToken, idKoperasi, idAnggota);
}

/* ============================================================
 * Peran anggota (docs/api/05 §D)
 * ============================================================ */

/**
 * #20 — opsi dropdown peran.
 *
 * Kontrak meminta baris "Tanpa Peran" (`id_peran: null`) selalu tersedia,
 * tetapi klien tidak menambahkannya sendiri: bila backend belum mengirimnya,
 * UI menambahkan satu opsi lepas-peran secara lokal.
 */
export async function fetchOpsiPeran(
  accessToken: string,
  idKoperasi: number,
): Promise<OpsiPeranApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/peran`,
    accessToken,
    { method: "GET" },
  );

  return safeJson<OpsiPeranApiResponse>(hasil);
}

/**
 * #21 — ganti peran anggota.
 *
 * Satu peran per anggota: mengirim peran berbeda otomatis mengakhiri jabatan
 * aktif anggota (backend). `id_peran: null` melepas peran tanpa pengganti.
 */
export async function gantiPeran(
  accessToken: string,
  idKoperasi: number,
  idAnggota: number,
  payload: GantiPeranPayload,
): Promise<GantiPeranApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/anggota/${idAnggota}/peran`,
    accessToken,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );

  return safeJson<GantiPeranApiResponse>(hasil);
}

/* ============================================================
 * Opsi dropdown
 * ============================================================ */

export async function fetchOpsiJenisAnggota(
  accessToken: string,
  idKoperasi: number,
): Promise<OpsiApiResponse<OpsiJenisAnggota>> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/jenis-anggota`,
    accessToken,
    { method: "GET" },
  );

  return safeJson<OpsiApiResponse<OpsiJenisAnggota>>(hasil);
}

export async function fetchOpsiUnitKerja(
  accessToken: string,
  idKoperasi: number,
): Promise<OpsiApiResponse<OpsiUnitKerja>> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/unit-kerja`,
    accessToken,
    { method: "GET" },
  );

  return safeJson<OpsiApiResponse<OpsiUnitKerja>>(hasil);
}

export async function fetchOpsiJabatan(
  accessToken: string,
  idKoperasi: number,
): Promise<OpsiApiResponse<OpsiJabatan>> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/jabatan`,
    accessToken,
    { method: "GET" },
  );

  return safeJson<OpsiApiResponse<OpsiJabatan>>(hasil);
}

/* ============================================================
 * Identitas mentah — NIK & No. Telepon tanpa masking
 *
 * Endpoint #10 hanya mengirim NIK/telepon **ter-masking**. Satu-satunya
 * endpoint pada kontrak yang mengirim identitas mentah adalah detail
 * verifikasi pendaftaran (`docs/api/05-pengurus-endpoints.md` §B butir 5),
 * yang nilainya sengaja tidak dimasking agar pengurus dapat memeriksa
 * keabsahan data.
 *
 * Resolver di bawah mencari formulir pendaftaran asal anggota:
 *   1. `id_pendaftaran` dipakai langsung bila backend menyertakannya pada
 *      respons detail anggota (opsional, lihat `AnggotaDetail`).
 *   2. Bila tidak ada, formulir `Disetujui` dicocokkan dengan nama anggota,
 *      lalu NIK mentahnya diverifikasi terhadap pola NIK ter-masking dari
 *      endpoint #10 — pencocokan hanya diterima bila pola terlihatnya sama.
 * ============================================================ */

export interface IdentitasMentahAnggota {
  id_pendaftaran: number;
  nik: string | null;
  /** Sudah berbentuk array agar seragam dengan `AnggotaIndividu.no_telepon`. */
  no_telepon: string[];
}

export type IdentitasMentahResult =
  | { success: true; data: IdentitasMentahAnggota }
  | { success: false; error: { code: string; message: string } };

/** Batas formulir yang diperiksa agar tidak membanjiri server. */
const BATAS_PENDAFTARAN_DIPERIKSA = 25;

/** Buang spasi/tanda hubung agar NIK atau nomor telepon bisa dibandingkan. */
function rapikan(nilai: string): string {
  return nilai.replace(/[\s-]/g, "");
}

/**
 * Cocokkan nilai mentah dengan nilai ter-masking, mis.
 * `"3201012345670012"` vs `"3201**********12"` → segmen terlihat harus sama.
 */
function cocokDenganMasker(mentah: string, masked: string): boolean {
  const bagian = masked.split(/\*+/).filter((b) => b.length > 0);
  if (bagian.length === 0) return false;

  const nilai = rapikan(mentah);
  const depan = rapikan(bagian[0]);
  const belakang =
    bagian.length > 1 ? rapikan(bagian[bagian.length - 1]) : "";

  return (
    nilai.startsWith(depan) && (belakang === "" || nilai.endsWith(belakang))
  );
}

function normalNama(nama: string): string {
  return nama.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Ada satu nomor mentah yang pola terlihatnya sama dengan nomor ter-masking? */
function cocokDaftarTelepon(mentah: string[], masked: string[]): boolean {
  if (masked.length === 0) return false;
  return mentah.some((m) => masked.some((s) => cocokDenganMasker(m, s)));
}

export async function fetchIdentitasMentahAnggota(
  accessToken: string,
  idKoperasi: number,
  anggota: {
    nama: string;
    nikMasked: string | null;
    /** Nomor telepon ter-masking dari endpoint #10 — bahan verifikasi silang. */
    teleponMasked?: string[];
    idPendaftaran?: number | null;
  },
): Promise<IdentitasMentahResult> {
  const dariPendaftaran = async (
    idPendaftaran: number,
  ): Promise<IdentitasMentahAnggota | null> => {
    const hasil = await fetchDetailPendaftaran(
      accessToken,
      idKoperasi,
      idPendaftaran,
    );
    if (!hasil.success) return null;

    return {
      id_pendaftaran: hasil.data.id_pendaftaran,
      nik: hasil.data.nik,
      no_telepon: hasil.data.no_telepon ? [hasil.data.no_telepon] : [],
    };
  };

  /* 1. Relasi eksplisit — dipakai bila backend menyertakannya. */
  if (anggota.idPendaftaran !== null && anggota.idPendaftaran !== undefined) {
    const langsung = await dariPendaftaran(anggota.idPendaftaran);
    if (langsung) return { success: true, data: langsung };
  }

  /* 2. Cari formulir asal berdasarkan nama + pola NIK ter-masking. */
  const daftar = await fetchDaftarPendaftaran(
    accessToken,
    idKoperasi,
    "Approved",
  );
  if (!daftar.success) return { success: false, error: daftar.error };

  const semua = daftar.data ?? [];
  const target = normalNama(anggota.nama);
  const samaNama = semua.filter(
    (d) => normalNama(d.nama_pendaftar) === target,
  );
  const lainNama = semua.filter(
    (d) => normalNama(d.nama_pendaftar) !== target,
  );

  const periksa = async (
    kandidat: { id_pendaftaran: number }[],
    mode: "nama" | "identitas",
  ): Promise<IdentitasMentahAnggota | null> => {
    const teleponMasked = anggota.teleponMasked ?? [];

    for (const k of kandidat.slice(0, BATAS_PENDAFTARAN_DIPERIKSA)) {
      const mentah = await dariPendaftaran(k.id_pendaftaran);
      if (!mentah || !mentah.nik) continue;

      const nikCocok = anggota.nikMasked
        ? cocokDenganMasker(mentah.nik, anggota.nikMasked)
        : false;

      if (mode === "nama") {
        if (nikCocok) return mentah;
        /* Tanpa NIK pembanding, terima hanya bila kandidatnya tunggal. */
        if (!anggota.nikMasked && kandidat.length === 1) return mentah;
        continue;
      }

      /* Beda nama → butuh dua bukti: pola NIK dan pola telepon sama. */
      if (nikCocok && cocokDaftarTelepon(mentah.no_telepon, teleponMasked)) {
        return mentah;
      }
    }
    return null;
  };

  /* Nama sama tetapi NIK tidak cocok → jangan dipakai (risiko salah orang). */
  const dariNamaSama = await periksa(samaNama, "nama");
  if (dariNamaSama) return { success: true, data: dariNamaSama };

  if (anggota.nikMasked && (anggota.teleponMasked ?? []).length > 0) {
    const dariIdentitas = await periksa(lainNama, "identitas");
    if (dariIdentitas) return { success: true, data: dariIdentitas };
  }

  return {
    success: false,
    error: {
      code: "IDENTITAS_TIDAK_TERSEDIA",
      message:
        "Anggota ini tidak terhubung ke formulir pendaftaran mana pun, sehingga NIK dan nomor telepon mentah tidak dapat ditampilkan.",
    },
  };
}
