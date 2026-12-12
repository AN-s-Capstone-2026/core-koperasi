import {
  fetchRiwayatTransaksi,
  fetchSimpananAnggota,
  labelPeriode,
} from "@/lib/simpanan";
import type {
  SimpananAnggota,
  TagihanSimpanan,
  TransaksiSimpanan,
} from "@/types/simpanan";
import type {
  DataSimpananSukarelaAnggota,
  JenisSimpananTagihan,
  RingkasanTagihanAnggota,
  TagihanAnggota,
  TransaksiSimpananSukarela,
} from "@/types/tagihan-simpanan";

/**
 * Jembatan antara kontrak simpanan (`lib/simpanan.ts`) dan tampilan dashboard
 * anggota.
 *
 * `fetchDataDashboardAnggota` membaca S8 (tagihan + saldo + riwayat) dan S10
 * (riwayat lengkap untuk bukti pembayaran).
 *
 * Konstanta `KONTINGENSI_*` di bawah HANYA kontingensi tampilan saat sesi
 * belum membawa identitas anggota (mis. token hilang). Bukan data dari server
 * dan selalu disertai pemberitahuan galat; tidak pernah dihitung sebagai data
 * nyata.
 */

const INFO_PEMBAYARAN =
  "Bayar langsung ke pengurus (Bendahara Koperasi) di Kantor Pusat atau Unit Kerja terdekat dengan menunjukkan Nomor Anggota / Nomor Tagihan ini.";

const LABEL_JENIS: Record<"Pokok" | "Wajib", JenisSimpananTagihan> = {
  Pokok: "Simpanan Pokok",
  Wajib: "Simpanan Wajib",
};

/** Helper format nominal Rupiah: 150000 -> "Rp 150.000". */
export function formatRupiah(nominal: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(nominal);
}

/** Helper format tanggal YYYY-MM-DD -> "10 November 2026". */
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

/* ============================================================
 * Kontingensi tampilan (bukan data koperasi)
 * ============================================================ */

export const KONTINGENSI_DAFTAR_TAGIHAN: TagihanAnggota[] = [
  {
    id_tagihan: 1,
    no_tagihan: "INV/SW/2026/11/KSP-2026-0007",
    jenis_simpanan: "Simpanan Wajib",
    periode: "November 2026",
    jumlah: 150000,
    terbayar: 0,
    sisa: 150000,
    jatuh_tempo: "2026-11-10",
    status: "Belum Dibayar",
    keterangan: "Tagihan rutin simpanan wajib anggota bulan November 2026.",
    info_pembayaran: INFO_PEMBAYARAN,
    riwayat_pembayaran: [],
  },
  {
    id_tagihan: 2,
    no_tagihan: "INV/SW/2026/10/KSP-2026-0007",
    jenis_simpanan: "Simpanan Wajib",
    periode: "Oktober 2026",
    jumlah: 150000,
    terbayar: 50000,
    sisa: 100000,
    jatuh_tempo: "2026-10-10",
    status: "Dibayar Sebagian",
    keterangan:
      "Pembayaran tahap pertama sebesar Rp 50.000 telah diterima. Sisa tagihan Rp 100.000.",
    info_pembayaran: INFO_PEMBAYARAN,
    riwayat_pembayaran: [
      {
        id_pembayaran: "PAY-20261005-01",
        tanggal_bayar: "2026-10-05",
        nominal: 50000,
        metode: "Tunai",
        diterima_oleh: "Ir. Budi Wicaksono (Bendahara)",
        catatan: "Cicilan pertama simpanan wajib Oktober 2026",
      },
    ],
  },
  {
    id_tagihan: 3,
    no_tagihan: "INV/SW/2026/09/KSP-2026-0007",
    jenis_simpanan: "Simpanan Wajib",
    periode: "September 2026",
    jumlah: 150000,
    terbayar: 0,
    sisa: 150000,
    jatuh_tempo: "2026-09-10",
    status: "Jatuh Tempo",
    keterangan:
      "Tagihan telah melewati jatuh tempo. Segera lakukan pembayaran ke bendahara.",
    info_pembayaran: INFO_PEMBAYARAN,
    riwayat_pembayaran: [],
  },
  {
    id_tagihan: 4,
    no_tagihan: "INV/SW/2026/08/KSP-2026-0007",
    jenis_simpanan: "Simpanan Wajib",
    periode: "Agustus 2026",
    jumlah: 150000,
    terbayar: 150000,
    sisa: 0,
    jatuh_tempo: "2026-08-10",
    status: "Lunas",
    keterangan: "Tagihan simpanan wajib periode Agustus 2026 telah dibayar lunas.",
    info_pembayaran: INFO_PEMBAYARAN,
    riwayat_pembayaran: [
      {
        id_pembayaran: "PAY-20260808-09",
        tanggal_bayar: "2026-08-08",
        nominal: 150000,
        metode: "Tunai",
        diterima_oleh: "Ir. Budi Wicaksono (Bendahara)",
        catatan: "Pelunasan tepat waktu",
      },
    ],
  },
  {
    id_tagihan: 5,
    no_tagihan: "INV/SP/2026/03/KSP-2026-0007",
    jenis_simpanan: "Simpanan Pokok",
    periode: "Maret 2026",
    jumlah: 500000,
    terbayar: 500000,
    sisa: 0,
    jatuh_tempo: "2026-03-31",
    status: "Lunas",
    keterangan:
      "Simpanan pokok satu kali selama menjadi anggota koperasi. Telah lunas saat pendaftaran awal.",
    info_pembayaran: INFO_PEMBAYARAN,
    riwayat_pembayaran: [
      {
        id_pembayaran: "PAY-20260301-01",
        tanggal_bayar: "2026-03-01",
        nominal: 500000,
        metode: "Tunai",
        diterima_oleh: "Ir. Budi Wicaksono (Bendahara)",
        catatan: "Setoran awal Simpanan Pokok anggota baru",
      },
    ],
  },
];

export const KONTINGENSI_RINGKASAN_TAGIHAN: RingkasanTagihanAnggota = {
  total_belum_dibayar: KONTINGENSI_DAFTAR_TAGIHAN.reduce(
    (acc, item) => acc + item.sisa,
    0,
  ),
  jumlah_tagihan_aktif: KONTINGENSI_DAFTAR_TAGIHAN.filter((t) => t.sisa > 0).length,
  jatuh_tempo_terdekat: "2026-09-10",
  total_tagihan_lunas: KONTINGENSI_DAFTAR_TAGIHAN.filter(
    (t) => t.status === "Lunas",
  ).reduce((acc, item) => acc + item.jumlah, 0),
  daftar_tagihan: KONTINGENSI_DAFTAR_TAGIHAN,
  konfigurasi_terisi: true,
};

export const KONTINGENSI_SIMPANAN_SUKARELA: DataSimpananSukarelaAnggota = {
  no_anggota: "KSP-2026-0007",
  saldo_aktif: 2750000,
  total_setoran: 2750000,
  terakhir_diperbarui: "2026-10-20",
  riwayat: [
    {
      id_transaksi: 1,
      no_referensi: "TRX/SK/2026/10/0001",
      tanggal: "2026-10-20",
      jenis: "Setor",
      jumlah: 500000,
      saldo_sebelum: 2250000,
      saldo: 2750000,
      status: "Berhasil",
      metode: "Tunai",
      dicatat_oleh: "Ir. Budi Wicaksono (Bendahara)",
      keterangan: "Setoran tabungan simpanan sukarela bulan Oktober 2026",
    },
    {
      id_transaksi: 2,
      no_referensi: "TRX/SK/2026/09/0002",
      tanggal: "2026-09-05",
      jenis: "Setor",
      jumlah: 750000,
      saldo_sebelum: 1500000,
      saldo: 2250000,
      status: "Berhasil",
      metode: "Tunai",
      dicatat_oleh: "Ir. Budi Wicaksono (Bendahara)",
      keterangan: "Setoran simpanan sukarela awal bulan September",
    },
    {
      id_transaksi: 3,
      no_referensi: "TRX/SK/2026/07/0003",
      tanggal: "2026-07-22",
      jenis: "Setor",
      jumlah: 1000000,
      saldo_sebelum: 500000,
      saldo: 1500000,
      status: "Berhasil",
      metode: "Transfer",
      dicatat_oleh: "Ir. Budi Wicaksono (Bendahara)",
      keterangan: "Setoran simpanan sukarela",
    },
    {
      id_transaksi: 4,
      no_referensi: "TRX/SK/2026/06/0004",
      tanggal: "2026-06-10",
      jenis: "Setor",
      jumlah: 500000,
      saldo_sebelum: 0,
      saldo: 500000,
      status: "Berhasil",
      metode: "Tunai",
      dicatat_oleh: "Ir. Budi Wicaksono (Bendahara)",
      keterangan: "Pembukaan dan setoran perdana buku simpanan sukarela",
    },
  ],
};

export interface DataDashboardAnggota {
  ringkasan: RingkasanTagihanAnggota;
  simpanan_sukarela: DataSimpananSukarelaAnggota | null;
}

export const KONTINGENSI_DATA_DASHBOARD_ANGGOTA: DataDashboardAnggota = {
  ringkasan: KONTINGENSI_RINGKASAN_TAGIHAN,
  simpanan_sukarela: KONTINGENSI_SIMPANAN_SUKARELA,
};

/* ============================================================
 * Pemetaan kontrak → view model
 * ============================================================ */

function riwayatPembayaranTagihan(
  tagihan: TagihanSimpanan,
  transaksi: readonly TransaksiSimpanan[],
) {
  return transaksi
    .flatMap((trx) =>
      (trx.alokasi ?? [])
        .filter((alokasi) => alokasi.id_tagihan === tagihan.id_tagihan)
        .map((alokasi) => ({
          id_pembayaran: `TRX-${trx.id_transaksi}`,
          tanggal_bayar: trx.tanggal_bayar,
          nominal: alokasi.nominal,
          metode: trx.metode,
          diterima_oleh: trx.dicatat_oleh,
          catatan: trx.catatan ?? undefined,
        })),
    )
    .sort((a, b) => b.tanggal_bayar.localeCompare(a.tanggal_bayar));
}

function keTagihanAnggota(
  tagihan: TagihanSimpanan,
  transaksi: readonly TransaksiSimpanan[],
): TagihanAnggota {
  const periode = labelPeriode(tagihan.periode);
  const riwayat = riwayatPembayaranTagihan(tagihan, transaksi);

  const keterangan =
    tagihan.sisa === 0
      ? `Tagihan ${periode} telah dibayar lunas.`
      : tagihan.terbayar > 0
        ? `Pembayaran sebagian telah diterima. Sisa ${formatRupiah(tagihan.sisa)}.`
        : undefined;

  return {
    id_tagihan: tagihan.id_tagihan,
    no_tagihan: tagihan.no_tagihan,
    jenis_simpanan: LABEL_JENIS[tagihan.jenis_simpanan],
    periode,
    jumlah: tagihan.nominal,
    terbayar: tagihan.terbayar,
    sisa: tagihan.sisa,
    jatuh_tempo: tagihan.jatuh_tempo,
    status: tagihan.status,
    keterangan,
    info_pembayaran: INFO_PEMBAYARAN,
    riwayat_pembayaran: riwayat,
  };
}

function keSimpananSukarela(
  data: SimpananAnggota,
  transaksi: readonly TransaksiSimpanan[],
): DataSimpananSukarelaAnggota | null {
  const riwayat = transaksi
    .filter((trx) => trx.jenis_simpanan === "Sukarela")
    .sort(
      (a, b) =>
        b.tanggal_bayar.localeCompare(a.tanggal_bayar) ||
        b.id_transaksi - a.id_transaksi,
    );

  if (!data.saldo_sukarela && riwayat.length === 0) return null;

  const totalSetoran =
    data.saldo_sukarela?.total_setoran ??
    riwayat.reduce((jumlah, trx) => jumlah + trx.nominal, 0);

  const baris: TransaksiSimpananSukarela[] = riwayat.map((trx) => {
    const saldo =
      trx.saldo_sesudah ?? data.saldo_sukarela?.saldo ?? trx.nominal;

    return {
      id_transaksi: trx.id_transaksi,
      no_referensi: trx.no_referensi,
      jenis: "Setor",
      jumlah: trx.nominal,
      // Penarikan ditunda (Q4): saldo hanya bertambah, jadi saldo sebelum
      // setoran = saldo sesudah - nominal. `saldo_sebelum` dari kontrak hanya
      // dikirim untuk transaksi sukarela; bila null, turunkan dari saldo.
      saldo_sebelum: trx.saldo_sebelum ?? Math.max(0, saldo - trx.nominal),
      saldo,
      status: "Berhasil",
      tanggal: trx.tanggal_bayar,
      metode: trx.metode,
      dicatat_oleh: trx.dicatat_oleh,
      keterangan: trx.catatan?.trim() || "Setoran simpanan sukarela",
    };
  });

  return {
    no_anggota: data.anggota.no_anggota,
    saldo_aktif: data.saldo_sukarela?.saldo ?? totalSetoran,
    total_setoran: totalSetoran,
    terakhir_diperbarui: baris[0]?.tanggal ?? null,
    riwayat: baris,
  };
}

/**
 * Ambil seluruh riwayat transaksi anggota (bukan hanya 10 terakhir dari S8).
 *
 * Kegagalan S10 tidak fatal: pemanggil memakai `riwayat_transaksi` dari S8
 * sebagai gantinya. Batas 50 halaman murni pengaman agar loop tidak tanpa
 * akhir bila `meta` tidak dikirim.
 */
async function ambilSemuaTransaksi(
  accessToken: string,
  idKoperasi: number,
  idAnggota: number,
): Promise<
  { ok: true; data: TransaksiSimpanan[] } | { ok: false }
> {
  const semua: TransaksiSimpanan[] = [];

  for (let page = 1; page <= 50; page += 1) {
    const hasil = await fetchRiwayatTransaksi(accessToken, idKoperasi, {
      id_anggota: idAnggota,
      page,
      limit: 100,
    });

    if (!hasil.success) return { ok: false };

    const baris = hasil.data ?? [];
    semua.push(...baris);

    const total = hasil.meta?.total ?? semua.length;
    if (baris.length === 0 || semua.length >= total) break;
  }

  return { ok: true, data: semua };
}

export interface GalatDataAnggota {
  code: string;
  message: string;
}

export type HasilDataDashboardAnggota =
  | { success: true; data: DataDashboardAnggota }
  | { success: false; data: DataDashboardAnggota; error: GalatDataAnggota };

/**
 * S8 + S10 → data siap-render dashboard anggota.
 *
 * Saat S8 gagal (jaringan, 403, 404), `success: false` membawa pesan galat dan
 * `KONTINGENSI_DATA_DASHBOARD_ANGGOTA` sebagai isi sementara; komponen wajib
 * menampilkannya sebagai galat + tombol coba lagi, bukan sebagai data nyata.
 */
export async function fetchDataDashboardAnggota(
  accessToken: string,
  idKoperasi: number,
  idAnggota: number,
): Promise<HasilDataDashboardAnggota> {
  const [hasilS8, hasilS10] = await Promise.all([
    fetchSimpananAnggota(accessToken, idKoperasi, idAnggota),
    ambilSemuaTransaksi(accessToken, idKoperasi, idAnggota),
  ]);

  if (!hasilS8.success) {
    return {
      success: false,
      data: KONTINGENSI_DATA_DASHBOARD_ANGGOTA,
      error: hasilS8.error,
    };
  }

  const data = hasilS8.data;
  const transaksi = hasilS10.ok ? hasilS10.data : data.riwayat_transaksi;

  const semuaTagihan = data.tagihan ?? data.tagihan_outstanding;
  const urutTagihan = [...semuaTagihan].sort((a, b) =>
    b.periode.localeCompare(a.periode),
  );

  const ringkasan: RingkasanTagihanAnggota = {
    total_belum_dibayar: data.total_tunggakan,
    jumlah_tagihan_aktif: data.tagihan_outstanding.length,
    jatuh_tempo_terdekat:
      data.tagihan_outstanding.length > 0
        ? [...data.tagihan_outstanding]
            .map((t) => t.jatuh_tempo)
            .sort()[0]
        : null,
    total_tagihan_lunas: semuaTagihan
      .filter((t) => t.status === "Lunas")
      .reduce((jumlah, t) => jumlah + t.nominal, 0),
    daftar_tagihan: urutTagihan.map((t) => keTagihanAnggota(t, transaksi)),
    konfigurasi_terisi: data.konfigurasi_terisi,
  };

  return {
    success: true,
    data: {
      ringkasan,
      simpanan_sukarela: keSimpananSukarela(data, transaksi),
    },
  };
}
