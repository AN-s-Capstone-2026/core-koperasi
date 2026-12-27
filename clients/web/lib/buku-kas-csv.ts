import type { BarisBukuKas } from "../types/retail";

function aman(value: unknown): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

const baris = (...values: unknown[]) => values.map(aman).join(",");

export const BUKU_KAS_CSV_HEADERS = [
  "Tanggal",
  "Referensi",
  "Sumber Jenis",
  "Kategori",
  "Keterangan",
  "Pelaku",
  "Peran Pelaku",
  "Debit",
  "Kredit",
  "Saldo Setelah",
  "Status",
] as const;

/**
 * Menyusun CSV Buku Kas lengkap (seluruh kolom penting + proteksi formula injection).
 */
export function buatCsvBukuKas(rows: ReadonlyArray<BarisBukuKas>): string {
  return [
    baris(...BUKU_KAS_CSV_HEADERS),
    ...rows.map((row) =>
      baris(
        row.tanggal,
        row.sumber?.no_referensi ?? "",
        row.sumber?.jenis ?? "",
        row.kategori,
        row.keterangan,
        row.pelaku?.nama ?? "",
        row.pelaku?.peran ?? "",
        row.debit,
        row.kredit,
        row.saldo_setelah,
        row.status,
      ),
    ),
  ].join("\r\n");
}
