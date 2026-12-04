import type { FilterKontribusiShu, PeriodeShu } from "../types/shu";

const POLA_TANGGAL = /^\d{4}-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/;

function tanggalValid(value: string): boolean {
  if (!POLA_TANGGAL.test(value)) return false;
  const [tahun, bulan, hari] = value.split("-").map(Number);
  const date = new Date(Date.UTC(tahun, bulan - 1, hari));
  return date.getUTCFullYear() === tahun && date.getUTCMonth() === bulan - 1 && date.getUTCDate() === hari;
}

export function periodeTahun(tahun: number): PeriodeShu {
  if (!Number.isInteger(tahun) || tahun < 2000 || tahun > 2100) throw new Error("Tahun tidak valid.");
  return { tanggal_mulai: `${tahun}-01-01`, tanggal_selesai: `${tahun}-12-31` };
}

export function validasiPeriode(periode: PeriodeShu): string | null {
  if (!tanggalValid(periode.tanggal_mulai) || !tanggalValid(periode.tanggal_selesai)) return "Tanggal periode tidak valid.";
  if (periode.tanggal_selesai < periode.tanggal_mulai) return "Tanggal selesai tidak boleh sebelum tanggal mulai.";
  return null;
}

function query(params: Record<string, string | number | undefined>): string {
  const entries = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== "")
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  return entries.length ? `?${entries.join("&")}` : "";
}

export function buatQueryPeriode(periode: PeriodeShu): string {
  const error = validasiPeriode(periode);
  if (error) throw new Error(error);
  return query({ tanggal_mulai: periode.tanggal_mulai, tanggal_selesai: periode.tanggal_selesai });
}

export function buatQueryKontribusi(periode: PeriodeShu, filter: FilterKontribusiShu = {}): string {
  const error = validasiPeriode(periode);
  if (error) throw new Error(error);
  return query({
    ...periode,
    q: filter.q?.trim() || undefined,
    urut: filter.urut,
    arah: filter.arah,
    page: filter.page,
    limit: filter.limit,
  });
}
