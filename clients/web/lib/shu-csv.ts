import type { KontribusiAnggotaShu, PenghasilanUnitShu, PeriodeShu, RingkasanShu } from "../types/shu";
import type { PerbandinganUnit } from "./shu-perbandingan";

function aman(value: string | number | null): string {
  if (value === null) return "";
  let text = String(value);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

const baris = (...values: Array<string | number | null>) => values.map(aman).join(",");

function blokPerbandingan(perbandingan: PerbandinganUnit[]): string[] {
  const keluaran: string[] = ["", baris("PERBANDINGAN AKTIVITAS ANGGOTA PER UNIT USAHA")];
  for (const unit of perbandingan) {
    keluaran.push(
      baris("UNIT", unit.id_unit_usaha, unit.nama_unit),
      baris("Metrik", "Nilai"),
      baris("Total transaksi semua anggota", unit.total_transaksi),
      baris("Total nominal semua anggota", unit.total_nominal),
      baris("Jumlah anggota bertransaksi", unit.jumlah_anggota_aktif),
      baris("Rata-rata nominal per anggota", unit.rata_rata_nominal),
    );
    if (unit.anggota.length === 0) {
      keluaran.push(baris("Tidak ada anggota yang bertransaksi pada unit ini dalam periode."));
      continue;
    }
    keluaran.push(
      baris("Peringkat", "ID Anggota", "No Anggota", "Nama", "Jumlah Transaksi", "Porsi Transaksi (%)", "Total Nominal", "Porsi Nominal (%)", "Rasio vs Rata-rata (x)"),
      ...unit.anggota.map((x) =>
        baris(x.peringkat, x.id_anggota, x.no_anggota, x.nama, x.jumlah_transaksi, x.porsi_transaksi, x.total_nominal, x.porsi_nominal, x.rasio_rata_rata),
      ),
    );
  }
  return keluaran;
}

function ambilPeriode(ringkasan: RingkasanShu, fallback?: PeriodeShu): PeriodeShu {
  const flat = ringkasan as RingkasanShu & Partial<PeriodeShu>;
  return {
    tanggal_mulai: ringkasan.periode?.tanggal_mulai ?? flat.tanggal_mulai ?? fallback?.tanggal_mulai ?? "",
    tanggal_selesai: ringkasan.periode?.tanggal_selesai ?? flat.tanggal_selesai ?? fallback?.tanggal_selesai ?? "",
  };
}

export function buatCsvShu({ ringkasan, periode, unit, anggota, perbandingan }: { ringkasan: RingkasanShu; periode?: PeriodeShu; unit: PenghasilanUnitShu[]; anggota: KontribusiAnggotaShu[]; perbandingan?: PerbandinganUnit[] }): string {
  const rentang = ambilPeriode(ringkasan, periode);
  return [
    baris("INFORMASI DASAR SHU"),
    baris("Periode", rentang.tanggal_mulai, rentang.tanggal_selesai),
    baris("Zona waktu", ringkasan.zona_waktu),
    baris("Dihitung pada", ringkasan.dihitung_pada),
    baris("Versi perhitungan", ringkasan.versi_perhitungan),
    "", baris("RINGKASAN"),
    baris("Jumlah Toko", "Total Pendapatan", "Total HPP", "Total Beban", "Penghasilan Bersih"),
    baris(ringkasan.jumlah_unit_toko, ringkasan.total_pendapatan, ringkasan.total_hpp, ringkasan.total_beban, ringkasan.penghasilan_bersih),
    "", baris("UNIT TOKO"),
    baris("ID Unit", "Nama Unit", "Jumlah Transaksi", "Pendapatan", "HPP", "Beban", "Penghasilan Bersih"),
    ...unit.map((x) => baris(x.id_unit_usaha, x.nama_unit, x.jumlah_transaksi, x.total_pendapatan, x.total_hpp, x.total_beban, x.penghasilan_bersih)),
    "", baris("KONTRIBUSI ANGGOTA"),
    baris("ID Anggota", "No Anggota", "Nama", "Jumlah Transaksi Toko", "Total Nominal Transaksi", "Transaksi Terakhir", "Jumlah Setoran Sukarela", "Total Setoran Sukarela", "Setoran Terakhir"),
    ...anggota.map((x) => baris(x.id_anggota, x.no_anggota, x.nama, x.transaksi_toko.jumlah_transaksi, x.transaksi_toko.total_nominal, x.transaksi_toko.transaksi_terakhir, x.simpanan_sukarela.jumlah_setoran, x.simpanan_sukarela.total_setoran, x.simpanan_sukarela.setoran_terakhir)),
    ...(perbandingan ? blokPerbandingan(perbandingan) : []),
  ].join("\r\n");
}
