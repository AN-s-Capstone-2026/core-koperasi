/**
 * View model dashboard anggota untuk tagihan & simpanan.
 *
 * Bentuk ini sengaja berbeda dari tipe kontrak (`types/simpanan.ts`): kontrak
 * memakai kode periode `YYYY-MM` dan enum `Pokok`/`Wajib`, sedangkan tampilan
 * membutuhkan label siap-render. Pemetaan dilakukan sekali di
 * `lib/tagihan-simpanan.ts` agar komponen tidak menghitung ulang.
 */

export type JenisSimpananTagihan = "Simpanan Pokok" | "Simpanan Wajib";

export type StatusTagihan =
  | "Belum Dibayar"
  | "Dibayar Sebagian"
  | "Jatuh Tempo"
  | "Lunas";

export interface RiwayatPembayaranTagihan {
  id_pembayaran: string;
  tanggal_bayar: string;
  nominal: number;
  metode: string;
  diterima_oleh: string;
  catatan?: string;
}

export interface TagihanAnggota {
  id_tagihan: number;
  no_tagihan: string;
  jenis_simpanan: JenisSimpananTagihan;
  /** Label periode siap tampil, mis. "November 2026". */
  periode: string;
  /** Nominal total tagihan. */
  jumlah: number;
  /** Nominal yang sudah dibayar. */
  terbayar: number;
  /** `jumlah - terbayar`, dihitung backend. */
  sisa: number;
  /** `YYYY-MM-DD`. */
  jatuh_tempo: string;
  status: StatusTagihan;
  keterangan?: string;
  info_pembayaran: string;
  riwayat_pembayaran?: RiwayatPembayaranTagihan[];
}

export interface RingkasanTagihanAnggota {
  total_belum_dibayar: number;
  jumlah_tagihan_aktif: number;
  /** `null` bila tidak ada tagihan outstanding. */
  jatuh_tempo_terdekat: string | null;
  total_tagihan_lunas: number;
  daftar_tagihan: TagihanAnggota[];
  /**
   * `false` = pengurus belum mengubah nominal simpanan apa pun. Dipakai untuk
   * membedakan "belum diatur" dari "sudah lunas" pada empty state.
   */
  konfigurasi_terisi: boolean;
}

export interface TransaksiSimpananSukarela {
  id_transaksi: number;
  no_referensi: string;
  /**
   * Penarikan simpanan sukarela ditunda (Q4), jadi setiap baris riwayat adalah
   * setoran. Tidak ada `Tarik` di view model agar UI tidak menawarkannya.
   */
  jenis: "Setor";
  jumlah: number;
  /** Saldo sebelum setoran; setoran tidak pernah mengurangi saldo (Q4). */
  saldo_sebelum: number;
  /** Saldo setelah transaksi. */
  saldo: number;
  status: "Berhasil";
  /** `YYYY-MM-DD`. */
  tanggal: string;
  metode: string;
  dicatat_oleh: string;
  keterangan: string;
}

export interface DataSimpananSukarelaAnggota {
  no_anggota: string;
  saldo_aktif: number;
  total_setoran: number;
  /** Tanggal transaksi sukarela terakhir; `null` bila belum pernah menyetor. */
  terakhir_diperbarui: string | null;
  riwayat: TransaksiSimpananSukarela[];
}
