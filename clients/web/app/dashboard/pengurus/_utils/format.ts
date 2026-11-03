/**
 * Helper format tampilan area pengurus.
 *
 * Semua fungsi aman terhadap nilai kosong/invalid: mengembalikan "—" atau
 * nilai aslinya, tidak pernah melempar.
 */

const BULAN_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

/** Tanggal ISO (`YYYY-MM-DD`) → "15 Jan 2026". */
export function formatTanggal(iso: string | null | undefined): string {
  if (!iso) return "—";
  const cocok = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!cocok) return iso;
  const [, tahun, bulan, hari] = cocok;
  const namaBulan = BULAN_ID[Number(bulan) - 1] ?? bulan;
  return `${Number(hari)} ${namaBulan} ${tahun}`;
}

/** Tanggal-waktu ISO → "17 Okt 2026, 09.12". */
export function formatWaktu(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Ukuran byte → "812 B" / "812 KB" / "1,2 MB". */
export function formatUkuran(byte: number | null | undefined): string {
  if (byte === null || byte === undefined || !Number.isFinite(byte)) return "—";
  if (byte < 1024) return `${byte} B`;
  if (byte < 1024 * 1024) return `${Math.round(byte / 1024)} KB`;
  return `${(byte / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

/** "15 Jan 2026 – 15 Jan 2029", atau "– Selesai" bila periode belum berakhir. */
export function formatPeriode(
  mulai: string | null | undefined,
  selesai: string | null | undefined,
): string {
  return `${formatTanggal(mulai)} – ${selesai ? formatTanggal(selesai) : "Selesai"}`;
}

/** Periode bulanan `YYYY-MM` → "Nov 2026". */
export function formatPeriodePanjang(
  periode: string | null | undefined,
): string {
  if (!periode) return "—";
  const cocok = /^(\d{4})-(\d{2})$/.exec(periode);
  if (!cocok) return periode;
  const namaBulan = BULAN_ID[Number(cocok[2]) - 1] ?? cocok[2];
  return `${namaBulan} ${cocok[1]}`;
}

/** Tanggal hari ini dalam format `YYYY-MM-DD` (zona waktu lokal). */
export function hariIni(): string {
  const d = new Date();
  const bulan = String(d.getMonth() + 1).padStart(2, "0");
  const tanggal = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${bulan}-${tanggal}`;
}
