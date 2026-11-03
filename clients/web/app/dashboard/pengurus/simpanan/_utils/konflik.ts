import type { KonflikTerbayar, JenisTagihan } from "@/types/simpanan";

/**
 * Baca `details` galat `NOMINAL_DI_BAWAH_TERBAYAR` (S2/S4) atau `konflik` S13.
 *
 * `details` bertipe `unknown` karena berasal dari respons error; komponen harus
 * tetap aman walau backend mengirim bentuk yang berbeda. Baris yang tidak
 * lengkap dibuang, bukan dirender setengah jadi.
 */

const JENIS: readonly JenisTagihan[] = ["Pokok", "Wajib"];

const angka = (nilai: unknown): number | null =>
  typeof nilai === "number" && Number.isFinite(nilai) ? nilai : null;

const teks = (nilai: unknown): string | null =>
  typeof nilai === "string" && nilai !== "" ? nilai : null;

export function bacaKonflik(details: unknown): KonflikTerbayar[] {
  if (!Array.isArray(details)) return [];

  const hasil: KonflikTerbayar[] = [];

  for (const baris of details) {
    if (typeof baris !== "object" || baris === null) continue;

    const data = baris as Record<string, unknown>;
    const idAnggota = angka(data.id_anggota);
    const noAnggota = teks(data.no_anggota);
    const periode = teks(data.periode);
    const jenis = data.jenis_simpanan;
    const terbayar = angka(data.terbayar);
    const nominalBaru = angka(data.nominal_baru);

    if (
      idAnggota === null ||
      noAnggota === null ||
      periode === null ||
      terbayar === null ||
      nominalBaru === null
    ) {
      continue;
    }
    if (typeof jenis !== "string" || !JENIS.includes(jenis as JenisTagihan)) {
      continue;
    }

    hasil.push({
      id_anggota: idAnggota,
      no_anggota: noAnggota,
      periode,
      jenis_simpanan: jenis as JenisTagihan,
      terbayar,
      nominal_baru: nominalBaru,
    });
  }

  return hasil;
}

/** `YYYY-MM` yang valid; dipakai form sebelum memanggil server. */
export const adalahPeriodeBulan = (periode: string): boolean =>
  /^\d{4}-(0[1-9]|1[0-2])$/.test(periode);
