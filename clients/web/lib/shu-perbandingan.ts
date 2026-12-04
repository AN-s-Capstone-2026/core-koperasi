import type { DetailKontribusiAnggotaShu, PenghasilanUnitShu } from "../types/shu";

/** Baris agregat satu unit untuk pembandingan antar anggota. */
export interface PerbandinganUnit {
  id_unit_usaha: number;
  nama_unit: string;
  /** Anggota dengan >= 1 transaksi efektif pada unit ini. */
  anggota: PerbandinganAnggota[];
  /** Semua anggota yang bertransaksi, anggota belum transaksi tidak masuk. */
  jumlah_anggota_aktif: number;
  total_transaksi: number;
  total_nominal: number;
  rata_rata_nominal: number;
}

export interface PerbandinganAnggota {
  id_anggota: number;
  no_anggota: string;
  nama: string;
  jumlah_transaksi: number;
  total_nominal: number;
  porsi_transaksi: number;
  porsi_nominal: number;
  rasio_rata_rata: number;
  peringkat: number;
}

const persen = (bagian: number, total: number): number => (total > 0 ? (bagian / total) * 100 : 0);
const bulatkan = (nilai: number, desimal: number): number => Number(nilai.toFixed(desimal));

/**
 * Membandingkan aktivitas tiap anggota dengan seluruh anggota yang bertransaksi
 * pada tiap unit Toko. Sumber pecahan per unit adalah `unit_usaha[]` milik
 * endpoint detail kontribusi (docs/api/10 #4), sehingga penjualan umum,
 * penjualan non-Toko, dan transaksi `Dibalik` tidak ikut.
 */
export function bangunPerbandinganUnit(
  unit: PenghasilanUnitShu[],
  detail: DetailKontribusiAnggotaShu[],
): PerbandinganUnit[] {
  // Katalog unit bisa gagal dimuat sendiri; jatuh ke unit yang tercantum pada detail.
  const katalog = new Map<number, string>();
  for (const u of unit) katalog.set(u.id_unit_usaha, u.nama_unit);
  for (const d of detail) {
    for (const baris of d.unit_usaha) {
      if (!katalog.has(baris.id_unit_usaha)) katalog.set(baris.id_unit_usaha, baris.nama_unit);
    }
  }

  const hasil: PerbandinganUnit[] = [];
  for (const [idUnit, namaUnit] of katalog) {
    const baris: PerbandinganAnggota[] = [];
    for (const d of detail) {
      const milikUnit = d.unit_usaha.find((x) => x.id_unit_usaha === idUnit);
      if (!milikUnit || milikUnit.jumlah_transaksi === 0) continue;
      baris.push({
        id_anggota: d.id_anggota,
        no_anggota: d.no_anggota,
        nama: d.nama,
        jumlah_transaksi: milikUnit.jumlah_transaksi,
        total_nominal: milikUnit.total_nominal,
        porsi_transaksi: 0,
        porsi_nominal: 0,
        rasio_rata_rata: 0,
        peringkat: 0,
      });
    }

    const totalTransaksi = baris.reduce((sum, x) => sum + x.jumlah_transaksi, 0);
    const totalNominal = baris.reduce((sum, x) => sum + x.total_nominal, 0);
    const rataNominal = baris.length > 0 ? totalNominal / baris.length : 0;

    const terurut = [...baris].sort(
      (a, b) => b.total_nominal - a.total_nominal || a.id_anggota - b.id_anggota,
    );
    // Competition ranking: nominal sama memperoleh peringkat sama.
    terurut.forEach((x, indeks) => {
      const sebelumnya = terurut[indeks - 1];
      x.peringkat = !sebelumnya || x.total_nominal !== sebelumnya.total_nominal ? indeks + 1 : sebelumnya.peringkat;
    });

    for (const x of baris) {
      x.porsi_transaksi = bulatkan(persen(x.jumlah_transaksi, totalTransaksi), 1);
      x.porsi_nominal = bulatkan(persen(x.total_nominal, totalNominal), 1);
      x.rasio_rata_rata = bulatkan(rataNominal > 0 ? x.total_nominal / rataNominal : 0, 2);
    }

    hasil.push({
      id_unit_usaha: idUnit,
      nama_unit: namaUnit,
      anggota: terurut,
      jumlah_anggota_aktif: baris.length,
      total_transaksi: totalTransaksi,
      total_nominal: totalNominal,
      rata_rata_nominal: Math.round(rataNominal),
    });
  }
  return hasil.sort((a, b) => a.id_unit_usaha - b.id_unit_usaha);
}
