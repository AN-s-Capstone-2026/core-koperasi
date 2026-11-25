import type { KontribusiAnggotaShu, PenghasilanUnitShu, RingkasanShu } from "../types/shu";

function aman(value: string | number | null): string {
  if (value === null) return "";
  let text = String(value);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

const baris = (...values: Array<string | number | null>) => values.map(aman).join(",");

export function buatCsvShu({ ringkasan, unit, anggota }: { ringkasan: RingkasanShu; unit: PenghasilanUnitShu[]; anggota: KontribusiAnggotaShu[] }): string {
  return [
    baris("INFORMASI DASAR SHU"),
    baris("Periode", ringkasan.periode.tanggal_mulai, ringkasan.periode.tanggal_selesai),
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
  ].join("\r\n");
}
