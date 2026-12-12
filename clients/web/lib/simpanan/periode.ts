import type { StatusTagihan, TagihanSimpanan } from "@/types/simpanan";

/**
 * Logika murni pemilih periode simpanan (T11).
 *
 * Modul ini sengaja tidak mengimpor React, `fetch`, atau apa pun dari `lib/`
 * lain: seluruh keputusan "bulan mana yang boleh dipilih" bisa diuji dengan
 * `node --test` tanpa DOM maupun server.
 *
 * Aturan yang dikodekan di sini (plan §4, D3, D4, Q2):
 * - Periode disimpan sebagai `YYYY-MM` dan dibandingkan secara leksikografis.
 * - Pembayaran di muka maksimal **12 periode termasuk bulan berjalan**,
 *   dihitung dari bulan berjalan, bukan dari bulan terakhir yang dibayar.
 * - Bulan sebelum `tanggal_masuk` tidak pernah bisa dipilih.
 * - Bulan lampau yang tidak lagi outstanding dianggap **lunas** hanya bila
 *   periode itu punya nominal berlaku (generator tagihan bersifat lazy, jadi
 *   ketiadaan tagihan tanpa nominal berarti belum pernah ditagihkan).
 */

const POLA_PERIODE = /^\d{4}-(0[1-9]|1[0-2])$/;

export const adalahPeriode = (periode: string): boolean =>
  POLA_PERIODE.test(periode);

/** Indeks bulan absolut; memudahkan aritmetika lintas tahun. */
const indeksPeriode = (periode: string): number =>
  Number(periode.slice(0, 4)) * 12 + (Number(periode.slice(5, 7)) - 1);

const periodeDariIndeks = (indeks: number): string => {
  const tahun = Math.floor(indeks / 12);
  const bulan = (((indeks % 12) + 12) % 12) + 1;
  return `${String(tahun).padStart(4, "0")}-${String(bulan).padStart(2, "0")}`;
};

/** Geser periode sebanyak `jumlah` bulan (boleh negatif). */
export function tambahBulan(periode: string, jumlah: number): string {
  return periodeDariIndeks(indeksPeriode(periode) + jumlah);
}

/** `a - b` dalam bulan. */
export function selisihBulan(a: string, b: string): number {
  return indeksPeriode(a) - indeksPeriode(b);
}

/** `2026-11-02` → `2026-11`. */
export const bulanDariTanggal = (tanggal: string): string => tanggal.slice(0, 7);

/** Bulan terakhir yang masih boleh dibayar di muka. */
export const periodeMaksPrepayment = (bulanBerjalan: string): string =>
  tambahBulan(bulanBerjalan, 11);

/** Daftar periode inklusif; urutan boleh terbalik. */
export function rentangPeriode(dari: string, sampai: string): string[] {
  const awal = Math.min(indeksPeriode(dari), indeksPeriode(sampai));
  const akhir = Math.max(indeksPeriode(dari), indeksPeriode(sampai));

  const hasil: string[] = [];
  for (let i = awal; i <= akhir; i += 1) hasil.push(periodeDariIndeks(i));
  return hasil;
}

/** Tanggal hari ini menurut `Asia/Jakarta`, dalam format `YYYY-MM-DD`. */
export function tanggalHariIni(sekarang: Date = new Date()): string {
  // `en-CA` menghasilkan `YYYY-MM-DD`; zona waktu dikunci agar klien di luar
  // WIB tidak mencatat tanggal yang berbeda dari server.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(sekarang);
}

export type AlasanTidakDipilih =
  | "sebelum-masuk"
  | "tanpa-nominal"
  | "lewat-batas"
  | "lunas";

export const LABEL_ALASAN: Record<AlasanTidakDipilih, string> = {
  "sebelum-masuk": "Anggota belum terdaftar pada bulan ini",
  "tanpa-nominal": "Belum ada nominal simpanan yang berlaku untuk bulan ini",
  "lewat-batas": "Di luar batas pembayaran di muka (12 bulan termasuk bulan ini)",
  lunas: "Sudah lunas",
};

export interface BulanPilihan {
  periode: string;
  /** `null` bila bulan itu tidak dapat dipilih dan tidak punya status. */
  status: StatusTagihan | null;
  nominal: number;
  terbayar: number;
  sisa: number;
  id_tagihan: number | null;
  dapatDipilih: boolean;
  alasan: AlasanTidakDipilih | null;
  /**
   * `false` untuk bulan depan yang belum ditagihkan: memilihnya akan membuat
   * tagihan saat pembayaran dicatat (S9), bukan menambah tagihan lebih dulu.
   */
  sudahAdaTagihan: boolean;
}

export interface InputBulanPilihan {
  /** Hanya tagihan outstanding (`sisa > 0`) — biasanya `tagihan_outstanding` S8. */
  tagihan: readonly TagihanSimpanan[];
  /** Bulan `tanggal_masuk` anggota. */
  periodeMasuk: string;
  /** Bulan berjalan menurut server (`ringkasan.periode_berjalan`). */
  bulanBerjalan: string;
  /** Nominal wajib yang berlaku pada periode; `null`/`<= 0` = belum diatur. */
  nominalEfektif: (periode: string) => number | null;
}

/**
 * Bangun seluruh bulan yang perlu ditampilkan, termasuk tahun-tahun di antara
 * tunggakan tertua dan batas prepayment. Bulan yang tidak relevan tetap
 * dikembalikan (dengan `alasan`) agar pengguna melihat *mengapa* tidak bisa
 * dipilih, bukan sekadar tidak ada chip.
 */
export function bangunBulanPilihan(input: InputBulanPilihan): BulanPilihan[] {
  const { tagihan, periodeMasuk, bulanBerjalan } = input;
  const batas = periodeMaksPrepayment(bulanBerjalan);
  const peta = new Map(tagihan.map((baris) => [baris.periode, baris]));

  const tahun = new Set<number>([
    Number(bulanBerjalan.slice(0, 4)),
    Number(batas.slice(0, 4)),
  ]);
  if (adalahPeriode(periodeMasuk)) {
    tahun.add(Number(periodeMasuk.slice(0, 4)));
  }
  for (const baris of tagihan) {
    if (adalahPeriode(baris.periode)) tahun.add(Number(baris.periode.slice(0, 4)));
  }

  const hasil: BulanPilihan[] = [];

  for (const y of [...tahun].sort((a, b) => a - b)) {
    for (let bulan = 1; bulan <= 12; bulan += 1) {
      const periode = `${y}-${String(bulan).padStart(2, "0")}`;
      const ada = peta.get(periode) ?? null;
      const nominalKonfigurasi = input.nominalEfektif(periode) ?? 0;
      const nominal = ada ? ada.nominal : Math.max(0, nominalKonfigurasi);

      if (ada) {
        const lunas = ada.sisa <= 0;
        hasil.push({
          periode,
          status: ada.status,
          nominal: ada.nominal,
          terbayar: ada.terbayar,
          sisa: ada.sisa,
          id_tagihan: ada.id_tagihan,
          dapatDipilih: !lunas,
          alasan: lunas ? "lunas" : null,
          sudahAdaTagihan: true,
        });
        continue;
      }

      let alasan: AlasanTidakDipilih | null = null;
      if (periode < periodeMasuk) alasan = "sebelum-masuk";
      else if (periode > batas) alasan = "lewat-batas";
      else if (nominalKonfigurasi <= 0) alasan = "tanpa-nominal";
      else if (periode <= bulanBerjalan) alasan = "lunas";

      hasil.push({
        periode,
        status: alasan === "lunas" ? "Lunas" : null,
        nominal,
        terbayar: alasan === "lunas" ? nominal : 0,
        sisa: alasan === null || alasan === "lewat-batas" ? nominal : 0,
        id_tagihan: null,
        dapatDipilih: alasan === null,
        alasan,
        sudahAdaTagihan: false,
      });
    }
  }

  return hasil;
}

export interface TahunBulan {
  tahun: number;
  bulan: BulanPilihan[];
}

/** Kelompokkan hasil `bangunBulanPilihan` per tahun untuk tata letak grid. */
export function kelompokkanPerTahun(
  bulan: readonly BulanPilihan[],
): TahunBulan[] {
  const peta = new Map<number, BulanPilihan[]>();

  for (const item of bulan) {
    const tahun = Number(item.periode.slice(0, 4));
    const daftar = peta.get(tahun);
    if (daftar) daftar.push(item);
    else peta.set(tahun, [item]);
  }

  return [...peta.entries()]
    .sort(([a], [b]) => a - b)
    .map(([tahun, daftar]) => ({
      tahun,
      bulan: daftar.sort((a, b) => a.periode.localeCompare(b.periode)),
    }));
}

/** Total nominal terpilih; selalu bilangan bulat ≥ 0. */
export function totalTerpilih(
  terpilih: Readonly<Record<string, number>>,
): number {
  return Object.values(terpilih).reduce(
    (jumlah, nominal) =>
      jumlah +
      (Number.isFinite(nominal) ? Math.max(0, Math.trunc(nominal)) : 0),
    0,
  );
}

/** Pilih tepat bulan dengan `sisa > 0` yang masih dapat dipilih. */
export function pilihSemuaTunggakan(
  bulan: readonly BulanPilihan[],
): Record<string, number> {
  const hasil: Record<string, number> = {};

  for (const item of bulan) {
    if (item.dapatDipilih && item.sudahAdaTagihan && item.sisa > 0) {
      hasil[item.periode] = item.sisa;
    }
  }

  return hasil;
}

/**
 * Sisa tagihan setelah pembayaran pada bulan terpilih.
 *
 * Bulan yang belum ditagihkan tidak menambah sisa (tagihannya baru dibuat saat
 * pembayaran dicatat), sehingga hasilnya tidak pernah negatif.
 */
export function sisaSetelahBayar(
  bulan: readonly BulanPilihan[],
  terpilih: Readonly<Record<string, number>>,
): number {
  let sisa = 0;

  for (const item of bulan) {
    const dibayar = terpilih[item.periode];
    if (dibayar === undefined || !item.sudahAdaTagihan) continue;
    sisa += Math.max(0, item.sisa - dibayar);
  }

  return sisa;
}

/** Bulan terpilih dalam urutan menaik, siap dikirim sebagai alokasi S9. */
export function keAlokasi(
  terpilih: Readonly<Record<string, number>>,
): { periode: string; nominal: number }[] {
  return Object.entries(terpilih)
    .filter(([periode, nominal]) => adalahPeriode(periode) && nominal > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([periode, nominal]) => ({ periode, nominal: Math.trunc(nominal) }));
}
