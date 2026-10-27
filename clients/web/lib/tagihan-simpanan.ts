import type {
  DataSimpananSukarelaAnggota,
  RingkasanTagihanAnggota,
  TagihanAnggota,
} from "@/types/tagihan-simpanan";

export const DUMMY_DAFTAR_TAGIHAN: TagihanAnggota[] = [
  {
    id_tagihan: "TGH-2026-11",
    no_tagihan: "INV/SW/2026/11/0842",
    jenis_simpanan: "Simpanan Wajib",
    periode: "November 2026",
    jumlah: 150000,
    terbayar: 0,
    sisa: 150000,
    jatuh_tempo: "2026-11-10",
    status: "Belum Dibayar",
    keterangan: "Tagihan rutin simpanan wajib anggota bulan November 2026.",
    info_pembayaran:
      "Bayar langsung ke pengurus (Bendahara Koperasi) di Kantor Pusat atau Unit Kerja terdekat dengan menunjukkan Nomor Anggota / Nomor Tagihan ini.",
    riwayat_pembayaran: [],
  },
  {
    id_tagihan: "TGH-2026-10",
    no_tagihan: "INV/SW/2026/10/0842",
    jenis_simpanan: "Simpanan Wajib",
    periode: "Oktober 2026",
    jumlah: 150000,
    terbayar: 50000,
    sisa: 100000,
    jatuh_tempo: "2026-10-10",
    status: "Dibayar Sebagian",
    keterangan:
      "Pembayaran tahap pertama sebesar Rp 50.000 telah diterima. Sisa tagihan Rp 100.000.",
    info_pembayaran:
      "Bayar langsung ke pengurus (Bendahara Koperasi) di Kantor Pusat atau Unit Kerja terdekat dengan menunjukkan Nomor Anggota / Nomor Tagihan ini.",
    riwayat_pembayaran: [
      {
        id_pembayaran: "PAY-20261005-01",
        tanggal_bayar: "2026-10-05",
        nominal: 50000,
        metode: "Tunai di Kantor Koperasi",
        diterima_oleh: "Ir. Budi Wicaksono (Bendahara)",
        catatan: "Cicilan pertama simpanan wajib Oktober 2026",
      },
    ],
  },
  {
    id_tagihan: "TGH-2026-09",
    no_tagihan: "INV/SW/2026/09/0842",
    jenis_simpanan: "Simpanan Wajib",
    periode: "September 2026",
    jumlah: 150000,
    terbayar: 0,
    sisa: 150000,
    jatuh_tempo: "2026-09-10",
    status: "Jatuh Tempo",
    keterangan:
      "Tagihan telah melewati batas waktu jatuh tempo (10 September 2026). Mohon segera melakukan pelunasan ke pengurus.",
    info_pembayaran:
      "Bayar langsung ke pengurus (Bendahara Koperasi) di Kantor Pusat atau Unit Kerja terdekat dengan menunjukkan Nomor Anggota / Nomor Tagihan ini.",
    riwayat_pembayaran: [],
  },
  {
    id_tagihan: "TGH-2026-08",
    no_tagihan: "INV/SW/2026/08/0842",
    jenis_simpanan: "Simpanan Wajib",
    periode: "Agustus 2026",
    jumlah: 150000,
    terbayar: 150000,
    sisa: 0,
    jatuh_tempo: "2026-08-10",
    status: "Lunas",
    keterangan: "Tagihan simpanan wajib periode Agustus 2026 telah dibayar lunas.",
    info_pembayaran:
      "Bayar langsung ke pengurus (Bendahara Koperasi) di Kantor Pusat atau Unit Kerja terdekat.",
    riwayat_pembayaran: [
      {
        id_pembayaran: "PAY-20260808-09",
        tanggal_bayar: "2026-08-08",
        nominal: 150000,
        metode: "Tunai di Kantor Koperasi",
        diterima_oleh: "Ir. Budi Wicaksono (Bendahara)",
        catatan: "Pelunasan tepat waktu",
      },
    ],
  },
  {
    id_tagihan: "TGH-2026-07",
    no_tagihan: "INV/SW/2026/07/0842",
    jenis_simpanan: "Simpanan Wajib",
    periode: "Juli 2026",
    jumlah: 150000,
    terbayar: 150000,
    sisa: 0,
    jatuh_tempo: "2026-07-10",
    status: "Lunas",
    keterangan: "Tagihan simpanan wajib periode Juli 2026 telah dibayar lunas.",
    info_pembayaran:
      "Bayar langsung ke pengurus (Bendahara Koperasi) di Kantor Pusat atau Unit Kerja terdekat.",
    riwayat_pembayaran: [
      {
        id_pembayaran: "PAY-20260709-04",
        tanggal_bayar: "2026-07-09",
        nominal: 150000,
        metode: "Tunai di Kantor Koperasi",
        diterima_oleh: "Ir. Budi Wicaksono (Bendahara)",
        catatan: "Pelunasan simpanan wajib Juli 2026",
      },
    ],
  },
  {
    id_tagihan: "TGH-2023-01",
    no_tagihan: "INV/SP/2023/01/0842",
    jenis_simpanan: "Simpanan Pokok",
    periode: "Januari 2023 (Awal Keanggotaan)",
    jumlah: 500000,
    terbayar: 500000,
    sisa: 0,
    jatuh_tempo: "2023-01-31",
    status: "Lunas",
    keterangan:
      "Simpanan pokok satu kali selama menjadi anggota koperasi. Telah lunas saat pendaftaran awal.",
    info_pembayaran:
      "Bayar langsung ke pengurus (Bendahara Koperasi) di Kantor Pusat atau Unit Kerja terdekat.",
    riwayat_pembayaran: [
      {
        id_pembayaran: "PAY-20230115-01",
        tanggal_bayar: "2023-01-15",
        nominal: 500000,
        metode: "Setoran Tunai Pendaftaran",
        diterima_oleh: "Ir. Budi Wicaksono (Bendahara)",
        catatan: "Setoran awal Simpanan Pokok anggota baru",
      },
    ],
  },
];

export const DUMMY_RINGKASAN_TAGIHAN: RingkasanTagihanAnggota = {
  total_belum_dibayar: DUMMY_DAFTAR_TAGIHAN.reduce(
    (acc, item) => acc + item.sisa,
    0,
  ),
  jumlah_tagihan_aktif: DUMMY_DAFTAR_TAGIHAN.filter((t) => t.sisa > 0).length,
  jatuh_tempo_terdekat: "2026-09-10",
  total_tagihan_lunas: DUMMY_DAFTAR_TAGIHAN.filter(
    (t) => t.status === "Lunas",
  ).reduce((acc, item) => acc + item.terbayar, 0),
  daftar_tagihan: DUMMY_DAFTAR_TAGIHAN,
};

export const DUMMY_SIMPANAN_SUKARELA: DataSimpananSukarelaAnggota = {
  no_rekening_simpanan: "SSR-2023-000842",
  saldo_aktif: 2750000,
  total_setoran: 3500000,
  total_penarikan: 750000,
  terakhir_diperbarui: "2026-10-20",
  riwayat: [
    {
      id_transaksi: "TRX-SSR-20261020-01",
      no_referensi: "REF/SSR/2026/10/0198",
      tanggal: "2026-10-20",
      waktu: "10:15 WIB",
      jenis: "Setor",
      jumlah: 500000,
      saldo_sebelum: 2250000,
      saldo: 2750000,
      status: "Berhasil",
      metode: "Setoran Tunai ke Pengurus",
      dicatat_oleh: "Ir. Budi Wicaksono (Bendahara)",
      keterangan: "Setoran tabungan simpanan sukarela bulan Oktober 2026",
    },
    {
      id_transaksi: "TRX-SSR-20260928-02",
      no_referensi: "REF/SSR/2026/09/0142",
      tanggal: "2026-09-28",
      waktu: "14:20 WIB",
      jenis: "Tarik",
      jumlah: 250000,
      saldo_sebelum: 2500000,
      saldo: 2250000,
      status: "Berhasil",
      metode: "Penarikan Tunai di Kantor Koperasi",
      dicatat_oleh: "Ir. Budi Wicaksono (Bendahara)",
      keterangan: "Penarikan sebagian simpanan sukarela untuk keperluan pribadi",
    },
    {
      id_transaksi: "TRX-SSR-20260905-01",
      no_referensi: "REF/SSR/2026/09/0031",
      tanggal: "2026-09-05",
      waktu: "09:40 WIB",
      jenis: "Setor",
      jumlah: 750000,
      saldo_sebelum: 1750000,
      saldo: 2500000,
      status: "Berhasil",
      metode: "Setoran Tunai ke Pengurus",
      dicatat_oleh: "Ir. Budi Wicaksono (Bendahara)",
      keterangan: "Setoran simpanan sukarela awal bulan September",
    },
    {
      id_transaksi: "TRX-SSR-20260814-01",
      no_referensi: "REF/SSR/2026/08/0089",
      tanggal: "2026-08-14",
      waktu: "11:05 WIB",
      jenis: "Tarik",
      jumlah: 500000,
      saldo_sebelum: 2250000,
      saldo: 1750000,
      status: "Berhasil",
      metode: "Penarikan Tunai di Kantor Koperasi",
      dicatat_oleh: "Siti Aminah, S.E. (Sekretaris)",
      keterangan: "Penarikan dana simpanan sukarela anggota",
    },
    {
      id_transaksi: "TRX-SSR-20260722-01",
      no_referensi: "REF/SSR/2026/07/0115",
      tanggal: "2026-07-22",
      waktu: "13:30 WIB",
      jenis: "Setor",
      jumlah: 1000000,
      saldo_sebelum: 1250000,
      saldo: 2250000,
      status: "Berhasil",
      metode: "Setoran Tunai ke Pengurus",
      dicatat_oleh: "Ir. Budi Wicaksono (Bendahara)",
      keterangan: "Setoran simpanan sukarela",
    },
    {
      id_transaksi: "TRX-SSR-20260610-01",
      no_referensi: "REF/SSR/2026/06/0012",
      tanggal: "2026-06-10",
      waktu: "09:15 WIB",
      jenis: "Setor",
      jumlah: 1250000,
      saldo_sebelum: 0,
      saldo: 1250000,
      status: "Berhasil",
      metode: "Setoran Tunai ke Pengurus",
      dicatat_oleh: "Ir. Budi Wicaksono (Bendahara)",
      keterangan: "Pembukaan dan setoran perdana buku simpanan sukarela",
    },
  ],
};

/**
 * Mock API: Ambil ringkasan dan daftar tagihan anggota.
 * Ketika endpoint backend tersedia (mis. GET /me/tagihan), ganti isi fungsi ini.
 */
export async function fetchTagihanAnggotaMock(
  simulasiKosong = false,
): Promise<RingkasanTagihanAnggota> {
  await new Promise((resolve) => setTimeout(resolve, 250));
  if (simulasiKosong) {
    return {
      total_belum_dibayar: 0,
      jumlah_tagihan_aktif: 0,
      jatuh_tempo_terdekat: null,
      total_tagihan_lunas: 0,
      daftar_tagihan: [],
    };
  }
  return DUMMY_RINGKASAN_TAGIHAN;
}

/**
 * Mock API: Ambil saldo dan riwayat transaksi simpanan sukarela anggota.
 * Ketika endpoint backend tersedia (mis. GET /me/simpanan-sukarela), ganti isi fungsi ini.
 */
export async function fetchSimpananSukarelaMock(
  simulasiKosong = false,
): Promise<DataSimpananSukarelaAnggota | null> {
  await new Promise((resolve) => setTimeout(resolve, 250));
  if (simulasiKosong) {
    return null;
  }
  return DUMMY_SIMPANAN_SUKARELA;
}

/** Helper format nominal Rupiah: 150000 -> "Rp 150.000" */
export function formatRupiah(nominal: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(nominal);
}

/** Helper format tanggal YYYY-MM-DD -> "10 Nov 2026" */
export function formatTanggalIndo(isoDate: string | null | undefined): string {
  if (!isoDate) return "—";
  const bulan = [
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
  ];
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  const namaBulan = bulan[Number(m) - 1] ?? m;
  return `${Number(d)} ${namaBulan} ${y}`;
}

