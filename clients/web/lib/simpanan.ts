import { API_BASE_URL } from "./auth";
import type { MetaPagination } from "@/types/anggota";
import type {
  CatatTransaksiApiResponse,
  CatatTransaksiPayload,
  DampakKonfigurasi,
  DampakKonfigurasiApiResponse,
  FilterTagihan,
  FilterTransaksi,
  GenerateTagihanApiResponse,
  HasilCatatTransaksi,
  HasilGenerateTagihan,
  HasilSimpanKonfigurasi,
  JenisTagihan,
  KonfigurasiApiResponse,
  KonfigurasiSimpananDetail,
  MatriksTagihan,
  MatriksTagihanApiResponse,
  NominalPeriode,
  NominalPeriodeApiResponse,
  NominalPeriodeListApiResponse,
  RingkasanTagihanApiResponse,
  RingkasanTagihanPengurus,
  SimpanKonfigurasiApiResponse,
  SimpananAnggota,
  SimpananAnggotaApiResponse,
  TagihanListApiResponse,
  TagihanSimpanan,
  TransaksiDetailApiResponse,
  TransaksiListApiResponse,
  TransaksiSimpanan,
  UbahKonfigurasiPayload,
  UbahNominalPeriodePayload,
} from "@/types/simpanan";

/**
 * Klien API area pengurus — Simpanan & Tagihan.
 *
 * Mengikuti pola `lib/anggota.ts`: parsing JSON, tanpa side-effect, tanpa
 * menyimpan token. Setiap fungsi mengembalikan respons apa adanya sehingga
 * halaman yang memutuskan tampilannya, dan kegagalan jaringan dinormalkan
 * menjadi bentuk error standar (`NETWORK_ERROR`) agar UI tidak perlu try/catch.
 *
 * Kontrak: `docs/api/06-simpanan-endpoints.md` (S1–S13).
 *
 * Catatan penting:
 * - Penarikan simpanan sukarela **ditunda** (Q4). `catatTransaksi` hanya
 *   mengirim setoran; tidak ada field `arah` pada payload.
 * - `catatTransaksi` **wajib** menerima `Idempotency-Key` (S9 menolak request
 *   tanpa header itu). Pakai `buatIdempotencyKey()` dan pertahankan nilainya
 *   selama pengguna belum mengubah isi form, supaya percobaan ulang tidak
 *   membuat transaksi ganda.
 */

/** Hasil permintaan mentah; `null` menandai kegagalan jaringan. */
type HasilPermintaan = Response | null;

/** Hasil operasi dalam bentuk yang siap dipakai hook (`ok` sebagai pembeda). */
export type HasilAksi<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string; details?: unknown };

/** Bentuk minimal respons kontrak yang dibutuhkan pembungkus `HasilAksi`. */
type ResponsSuksesAtauGagal<T> =
  | { success: true; data: T }
  | {
      success: false;
      error: { code: string; message: string; details?: unknown };
    };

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
    const rawText = await hasil.text();
    return JSON.parse(rawText) as T;
  } catch {
    return {
      success: false,
      error: {
        code: hasil.status === 404 ? "NOT_FOUND" : "INTERNAL_ERROR",
        message:
          hasil.status === 404
            ? "Endpoint atau data simpanan tidak ditemukan (HTTP 404). Pastikan server API terbaru sedang berjalan."
            : hasil.status >= 500
              ? `Terjadi gangguan pada server API/database (HTTP ${hasil.status}).`
              : `Respons server tidak valid (HTTP ${hasil.status}).`,
      },
    } as unknown as T;
  }
}

/** Ubah respons bertipe union menjadi `HasilAksi` agar mudah dipakai hook. */
function keHasilAksi<T>(hasil: ResponsSuksesAtauGagal<T>): HasilAksi<T> {
  if (hasil.success) return { ok: true, data: hasil.data };

  return {
    ok: false,
    code: hasil.error.code,
    message: hasil.error.message,
    details: hasil.error.details,
  };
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

/* ============================================================
 * S1–S4, S13 — Konfigurasi nominal
 * ============================================================ */

/** S1 — konfigurasi aktif + riwayat effective-dated. */
export async function fetchKonfigurasiSimpanan(
  accessToken: string,
  idKoperasi: number,
): Promise<KonfigurasiApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/simpanan/konfigurasi`,
    accessToken,
    { method: "GET" },
  );

  return safeJson<KonfigurasiApiResponse>(hasil);
}

/** S2 — simpan nominal untuk satu `berlaku_mulai` (upsert baris riwayat). */
export async function simpanKonfigurasiSimpanan(
  accessToken: string,
  idKoperasi: number,
  payload: UbahKonfigurasiPayload,
): Promise<SimpanKonfigurasiApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/simpanan/konfigurasi`,
    accessToken,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );

  return safeJson<SimpanKonfigurasiApiResponse>(hasil);
}

/**
 * S13 — pratinjau dampak tanpa menulis apa pun.
 *
 * Body identik S2. `dapat_disimpan: false` berarti S2 akan ditolak
 * `NOMINAL_DI_BAWAH_TERBAYAR`; rinciannya pada `konflik` (bila dikirim).
 */
export async function pratinjauKonfigurasiSimpanan(
  accessToken: string,
  idKoperasi: number,
  payload: UbahKonfigurasiPayload,
): Promise<DampakKonfigurasiApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/simpanan/konfigurasi/pratinjau`,
    accessToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );

  return safeJson<DampakKonfigurasiApiResponse>(hasil);
}

export interface FilterNominalPeriode {
  /** `YYYY-MM`, inklusif. */
  dari?: string;
  /** `YYYY-MM`, inklusif. */
  sampai?: string;
  page?: number;
  limit?: number;
}

/** S3 — daftar override nominal per periode. */
export async function fetchNominalPeriode(
  accessToken: string,
  idKoperasi: number,
  filter: FilterNominalPeriode = {},
): Promise<NominalPeriodeListApiResponse> {
  const query = queryString({
    dari: filter.dari,
    sampai: filter.sampai,
    page: filter.page,
    limit: filter.limit,
  });

  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/simpanan/nominal-periode${query}`,
    accessToken,
    { method: "GET" },
  );

  return safeJson<NominalPeriodeListApiResponse>(hasil);
}

/**
 * S4 — override nominal satu periode untuk **semua anggota koperasi** (Q1).
 *
 * `nominal_wajib: 0` menghapus override dan mengembalikan periode ke nilai
 * riwayat konfigurasi.
 */
export async function simpanNominalPeriode(
  accessToken: string,
  idKoperasi: number,
  periode: string,
  payload: UbahNominalPeriodePayload,
): Promise<NominalPeriodeApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/simpanan/nominal-periode/${encodeURIComponent(periode)}`,
    accessToken,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );

  return safeJson<NominalPeriodeApiResponse>(hasil);
}

/* ============================================================
 * S5–S7, S12 — Tagihan
 * ============================================================ */

/** S5 — daftar tagihan lintas anggota. */
export async function fetchTagihan(
  accessToken: string,
  idKoperasi: number,
  filter: FilterTagihan = {},
): Promise<TagihanListApiResponse> {
  const query = queryString({
    jenis: filter.jenis,
    periode: filter.periode,
    status: filter.status,
    q: filter.q?.trim() || undefined,
    urut: filter.urut,
    order: filter.order,
    page: filter.page,
    limit: filter.limit,
  });

  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/simpanan/tagihan${query}`,
    accessToken,
    { method: "GET" },
  );

  return safeJson<TagihanListApiResponse>(hasil);
}

/** S6 — kartu ringkasan. `periode` default bulan berjalan di server. */
export async function fetchRingkasanTagihan(
  accessToken: string,
  idKoperasi: number,
  periode?: string,
): Promise<RingkasanTagihanApiResponse> {
  const query = queryString({ periode });

  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/simpanan/tagihan/ringkasan${query}`,
    accessToken,
    { method: "GET" },
  );

  return safeJson<RingkasanTagihanApiResponse>(hasil);
}

export interface FilterMatriks {
  /** Kosongkan agar server memakai tahun berjalan (`Asia/Jakarta`). */
  tahun?: number;
  jenis?: JenisTagihan;
  page?: number;
  limit?: number;
}

/** S7 — matriks "buku arisan": baris anggota × 12 bulan. */
export async function fetchMatriksTagihan(
  accessToken: string,
  idKoperasi: number,
  filter: FilterMatriks,
): Promise<MatriksTagihanApiResponse> {
  const query = queryString({
    tahun: filter.tahun,
    jenis: filter.jenis,
    page: filter.page,
    limit: filter.limit,
  });

  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/simpanan/tagihan/matriks${query}`,
    accessToken,
    { method: "GET" },
  );

  return safeJson<MatriksTagihanApiResponse>(hasil);
}

export interface PayloadGenerateTagihan {
  /** `YYYY-MM`; default bulan berjalan di server. */
  sampai?: string;
  jenis_simpanan?: JenisTagihan;
}

/**
 * S12 — generator tagihan manual (pengganti cron).
 *
 * Idempoten: `dibuat` hanya menghitung baris baru. Bila backend sudah punya
 * cron, fungsi ini tidak perlu dipanggil UI.
 */
export async function generateTagihan(
  accessToken: string,
  idKoperasi: number,
  payload: PayloadGenerateTagihan = {},
): Promise<GenerateTagihanApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/simpanan/tagihan/generate`,
    accessToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );

  return safeJson<GenerateTagihanApiResponse>(hasil);
}

/* ============================================================
 * S8 — Simpanan per anggota
 * ============================================================ */

/**
 * S8 — tagihan outstanding + saldo sukarela + riwayat anggota.
 *
 * Dipakai panel form transaksi (pilih anggota) dan detail tagihan.
 */
export async function fetchSimpananAnggota(
  accessToken: string,
  idKoperasi: number,
  idAnggota: number,
): Promise<SimpananAnggotaApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/anggota/${idAnggota}/simpanan`,
    accessToken,
    { method: "GET" },
  );

  return safeJson<SimpananAnggotaApiResponse>(hasil);
}

/* ============================================================
 * S9–S11 — Transaksi
 * ============================================================ */

/**
 * S9 — catat setoran (pokok/wajib/sukarela).
 *
 * `idempotencyKey` wajib: server menolak `400 MISSING_IDEMPOTENCY_KEY` bila
 * header tidak ada. Gunakan `buatIdempotencyKey()` dan **jangan** membuat kunci
 * baru untuk percobaan ulang dari form yang sama.
 */
export async function catatTransaksi(
  accessToken: string,
  idKoperasi: number,
  payload: CatatTransaksiPayload,
  idempotencyKey: string,
): Promise<CatatTransaksiApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/simpanan/transaksi`,
    accessToken,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify(payload),
    },
  );

  return safeJson<CatatTransaksiApiResponse>(hasil);
}

/** S10 — riwayat transaksi lintas anggota. */
export async function fetchRiwayatTransaksi(
  accessToken: string,
  idKoperasi: number,
  filter: FilterTransaksi = {},
): Promise<TransaksiListApiResponse> {
  const query = queryString({
    jenis: filter.jenis,
    id_anggota: filter.id_anggota,
    dari: filter.dari,
    sampai: filter.sampai,
    page: filter.page,
    limit: filter.limit,
  });

  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/simpanan/transaksi${query}`,
    accessToken,
    { method: "GET" },
  );

  return safeJson<TransaksiListApiResponse>(hasil);
}

/** S11 — detail transaksi + alokasi (bukti). */
export async function fetchDetailTransaksi(
  accessToken: string,
  idKoperasi: number,
  idTransaksi: number,
): Promise<TransaksiDetailApiResponse> {
  const hasil = await request(
    `${API_BASE_URL}/koperasi/${idKoperasi}/simpanan/transaksi/${idTransaksi}`,
    accessToken,
    { method: "GET" },
  );

  return safeJson<TransaksiDetailApiResponse>(hasil);
}

/* ============================================================
 * Helper murni — periode, label, batas prepayment
 *
 * Semua fungsi di bawah tidak menyentuh jaringan sehingga aman dipakai di
 * komponen mana pun (termasuk saat render) dan mudah diuji.
 * ============================================================ */

/** Zona waktu acuan kontrak (§A2). */
export const ZONA_WAKTU = "Asia/Jakarta";

const NAMA_BULAN = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

/** `"2026-11"` → `"November 2026"`. Periode tidak valid dikembalikan apa adanya. */
export function labelPeriode(periode: string): string {
  const cocok = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(periode);
  if (!cocok) return periode;

  const bulan = Number(cocok[2]);
  return `${NAMA_BULAN[bulan - 1]} ${cocok[1]}`;
}

/** `"2026-11"` → `"Nov 2026"` untuk ruang sempit (chip, kolom matriks). */
export function labelPeriodeSingkat(periode: string): string {
  const panjang = labelPeriode(periode);
  const [bulan, tahun] = panjang.split(" ");
  return tahun ? `${bulan.slice(0, 3)} ${tahun}` : panjang;
}

/**
 * Nominal ringkas untuk sel matriks (`150000` → `"150 rb"`).
 *
 * Nilai penuh tetap dipakai di tooltip dan `aria-label`; bentuk ringkas hanya
 * agar 12 kolom muat tanpa membuat tabel melebar berlebihan.
 */
export function formatNominalRingkas(nominal: number): string {
  return new Intl.NumberFormat("id-ID", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(nominal);
}

/** Geser periode `YYYY-MM` sebanyak `jumlah` bulan (boleh negatif). */
export function tambahBulan(periode: string, jumlah: number): string {
  const cocok = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(periode);
  if (!cocok) return periode;

  const indeks = Number(cocok[1]) * 12 + (Number(cocok[2]) - 1) + jumlah;
  const tahun = Math.floor(indeks / 12);
  const bulan = (indeks % 12 + 12) % 12;

  return `${String(tahun).padStart(4, "0")}-${String(bulan + 1).padStart(2, "0")}`;
}

/** Tanggal hari ini di `Asia/Jakarta` dengan format `YYYY-MM-DD`. */
export function tanggalHariIniJakarta(): string {
  const bagian = new Intl.DateTimeFormat("en-US", {
    timeZone: ZONA_WAKTU,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const ambil = (jenis: string) =>
    bagian.find((b) => b.type === jenis)?.value ?? "";

  return `${ambil("year")}-${ambil("month")}-${ambil("day")}`;
}

/** Periode bulan berjalan (`YYYY-MM`) di `Asia/Jakarta`. */
export function periodeHariIniJakarta(): string {
  return tanggalHariIniJakarta().slice(0, 7);
}

/**
 * Daftar periode berurutan mulai `mulai` sebanyak `jumlah` bulan.
 *
 * Dipakai month picker: 12 chip dari bulan berjalan (D4).
 */
export function daftarPeriode(mulai: string, jumlah = 12): string[] {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mulai) || jumlah <= 0) return [];

  return Array.from({ length: jumlah }, (_, i) => tambahBulan(mulai, i));
}

/**
 * Batas pembayaran di muka (D4): `bulan berjalan + 11`.
 *
 * 12 periode termasuk bulan berjalan. Contoh `2026-11` → `2027-10`.
 */
export function periodeMaksPrepayment(bulanBerjalan: string): string {
  return tambahBulan(bulanBerjalan, 11);
}

/** Benar bila `periode` masih dalam jendela prepayment yang diizinkan. */
export function dalamBatasPrepayment(
  periode: string,
  bulanBerjalan: string,
): boolean {
  return periode <= periodeMaksPrepayment(bulanBerjalan);
}

const POLA_IDEMPOTENCY_KEY = /^[A-Za-z0-9._:-]{8,255}$/;

/**
 * Kunci idempotency untuk S9.
 *
 * `crypto.randomUUID()` sudah memenuhi pola `[A-Za-z0-9._:-]{8,255}`. Bila
 * `crypto` tidak tersedia (lingkungan lama / non-secure context), dipakai
 * kombinasi waktu + angka acak yang juga memenuhi pola.
 */
export function buatIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  const acak = Math.random().toString(36).slice(2, 12);
  const kunci = `simpanan-${Date.now().toString(36)}-${acak}`;
  return POLA_IDEMPOTENCY_KEY.test(kunci) ? kunci : `simpanan-${Date.now()}`;
}

/* ============================================================
 * Pembungkus `HasilAksi` untuk hook
 *
 * Hook tidak perlu tahu bentuk union respons kontrak; tiga pembungkus ini
 * menormalkan sukses/gagal sekaligus mempertahankan `details` yang dipakai UI
 * untuk menampilkan tagihan penghalang (S2/S4) dan alokasi yang salah (S9).
 * ============================================================ */

export function keHasilKonfigurasi(
  hasil: KonfigurasiApiResponse,
): HasilAksi<KonfigurasiSimpananDetail> {
  return keHasilAksi(hasil);
}

export function keHasilSimpanKonfigurasi(
  hasil: SimpanKonfigurasiApiResponse,
): HasilAksi<HasilSimpanKonfigurasi> {
  return keHasilAksi(hasil);
}

export function keHasilDampak(
  hasil: DampakKonfigurasiApiResponse,
): HasilAksi<DampakKonfigurasi> {
  return keHasilAksi(hasil);
}

export function keHasilNominalPeriodeList(
  hasil: NominalPeriodeListApiResponse,
): HasilAksi<{ data: NominalPeriode[]; meta?: MetaPagination }> {
  if (!hasil.success) return keHasilAksi(hasil);
  return { ok: true, data: { data: hasil.data ?? [], meta: hasil.meta } };
}

export function keHasilNominalPeriode(
  hasil: NominalPeriodeApiResponse,
): HasilAksi<NominalPeriode> {
  return keHasilAksi(hasil);
}

export function keHasilTagihanList(
  hasil: TagihanListApiResponse,
): HasilAksi<{ data: TagihanSimpanan[]; meta?: MetaPagination }> {
  if (!hasil.success) return keHasilAksi(hasil);
  return { ok: true, data: { data: hasil.data ?? [], meta: hasil.meta } };
}

export function keHasilRingkasan(
  hasil: RingkasanTagihanApiResponse,
): HasilAksi<RingkasanTagihanPengurus> {
  return keHasilAksi(hasil);
}

export function keHasilMatriks(
  hasil: MatriksTagihanApiResponse,
): HasilAksi<{ matriks: MatriksTagihan; meta: MetaPagination | null }> {
  if (!hasil.success) return keHasilAksi(hasil);
  return { ok: true, data: { matriks: hasil.data, meta: hasil.meta ?? null } };
}

export function keHasilSimpananAnggota(
  hasil: SimpananAnggotaApiResponse,
): HasilAksi<SimpananAnggota> {
  return keHasilAksi(hasil);
}

export function keHasilCatatTransaksi(
  hasil: CatatTransaksiApiResponse,
): HasilAksi<HasilCatatTransaksi> {
  return keHasilAksi(hasil);
}

export function keHasilTransaksiList(
  hasil: TransaksiListApiResponse,
): HasilAksi<{ data: TransaksiSimpanan[]; meta?: MetaPagination }> {
  if (!hasil.success) return keHasilAksi(hasil);
  return { ok: true, data: { data: hasil.data ?? [], meta: hasil.meta } };
}

export function keHasilDetailTransaksi(
  hasil: TransaksiDetailApiResponse,
): HasilAksi<TransaksiSimpanan> {
  return keHasilAksi(hasil);
}

export function keHasilGenerateTagihan(
  hasil: GenerateTagihanApiResponse,
): HasilAksi<HasilGenerateTagihan> {
  return keHasilAksi(hasil);
}
