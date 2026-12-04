import type { PayloadGenerateTagihan } from "../simpanan";
import type { HasilGenerateTagihan, JenisTagihan } from "../../types/simpanan";

export type PilihanJenisGenerate = "" | JenisTagihan;

const POLA_PERIODE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function validasiGenerateTagihan(input: {
  sampai: string;
  jenis: PilihanJenisGenerate;
  batasBulanBerjalan?: string | null;
}): string | null {
  const sampai = input.sampai.trim();
  if (!POLA_PERIODE.test(sampai)) {
    return "Periode batas harus berformat YYYY-MM yang valid.";
  }
  if (
    input.batasBulanBerjalan &&
    POLA_PERIODE.test(input.batasBulanBerjalan) &&
    sampai > input.batasBulanBerjalan
  ) {
    return `Periode batas tidak boleh melebihi bulan berjalan server (${input.batasBulanBerjalan}).`;
  }
  if (input.jenis !== "" && input.jenis !== "Pokok" && input.jenis !== "Wajib") {
    return "Jenis simpanan harus Pokok, Wajib, atau semua jenis.";
  }
  return null;
}

export function bangunPayloadGenerateTagihan(
  sampai: string,
  jenis: PilihanJenisGenerate,
): PayloadGenerateTagihan {
  const cleanSampai = sampai.trim();
  return jenis === ""
    ? { sampai: cleanSampai }
    : { sampai: cleanSampai, jenis_simpanan: jenis };
}

export function formatPeriodeIndonesia(periode: string): string {
  if (!POLA_PERIODE.test(periode)) return periode;
  const [tahunStr, bulanStr] = periode.split("-");
  const bulanIndex = Number(bulanStr) - 1;
  const namaBulan = [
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
  ][bulanIndex];
  return namaBulan ? `${namaBulan} ${tahunStr}` : periode;
}

export function ringkasanHasilGenerateTagihan(
  hasil: HasilGenerateTagihan,
): string {
  const periodeLabel = formatPeriodeIndonesia(hasil.sampai);
  if (hasil.dibuat === 0) {
    return `Tidak ada tagihan baru s.d. ${periodeLabel} (${hasil.dilewati} tagihan yang sudah ada dilewati).`;
  }
  return `Berhasil membuat ${hasil.dibuat} tagihan baru s.d. ${periodeLabel} (${hasil.dilewati} tagihan yang sudah ada dilewati).`;
}
