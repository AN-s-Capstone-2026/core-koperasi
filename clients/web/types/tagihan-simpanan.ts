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
  id_tagihan: string;
  no_tagihan: string;
  jenis_simpanan: JenisSimpananTagihan;
  periode: string; // contoh: "Oktober 2026"
  jumlah: number; // nominal total tagihan
  terbayar: number; // nominal yang sudah dibayar
  sisa: number; // sisa yang belum dibayar (jumlah - terbayar)
  jatuh_tempo: string; // YYYY-MM-DD
  status: StatusTagihan;
  keterangan?: string;
  info_pembayaran: string; // contoh: "Bayar langsung ke pengurus"
  riwayat_pembayaran?: RiwayatPembayaranTagihan[];
}

export interface RingkasanTagihanAnggota {
  total_belum_dibayar: number;
  jumlah_tagihan_aktif: number;
  jatuh_tempo_terdekat: string | null;
  total_tagihan_lunas: number;
  daftar_tagihan: TagihanAnggota[];
}

export type JenisTransaksiSimpanan = "Setor" | "Tarik";

export type StatusTransaksiSimpanan =
  | "Berhasil"
  | "Menunggu Verifikasi"
  | "Ditolak";

export interface TransaksiSimpananSukarela {
  id_transaksi: string;
  no_referensi: string;
  tanggal: string; // YYYY-MM-DD
  waktu: string; // HH:mm WIB
  jenis: JenisTransaksiSimpanan; // "Setor" | "Tarik"
  jumlah: number;
  saldo_sebelum: number;
  saldo: number; // saldo akhir setelah transaksi
  status: StatusTransaksiSimpanan;
  metode: string;
  dicatat_oleh: string;
  keterangan: string;
}

export interface DataSimpananSukarelaAnggota {
  no_rekening_simpanan: string;
  saldo_aktif: number;
  total_setoran: number;
  total_penarikan: number;
  terakhir_diperbarui: string;
  riwayat: TransaksiSimpananSukarela[];
}

