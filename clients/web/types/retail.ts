import type { MetaPagination } from "./anggota";
import type { ApiErrorResponse, ApiSuccessResponse } from "./auth";

export type StatusMasterRetail = "Aktif" | "Nonaktif";
export type StatusTransaksiRetail = "Tercatat" | "Dibalik";
export type StatusStok = "tersedia" | "habis" | "menipis";
export type SisiBukuKas = "Debit" | "Kredit";
export type MetodePenjualan = "Tunai" | "Transfer";
export type JenisPelanggan = "Anggota" | "Umum";
export type ModeAksesRetail = "pengurus" | "pengelola" | "pengawas";

export interface AktorRetail {
  id_user: number;
  nama: string;
  peran: string;
}

export interface UnitRetailRingkas {
  id_unit_usaha: number;
  nama_unit: string;
}

export interface RetailAccess {
  mode: ModeAksesRetail;
  unitId: number | null;
  canView: boolean;
  canManageCatalog: boolean;
  canPurchase: boolean;
  canSell: boolean;
  canReverse: boolean;
  canExportCashbook: boolean;
}

export interface Barang {
  id_barang: number;
  kode_barang: string;
  nama_barang: string;
  merek: string | null;
  jenis: string | null;
  varian: string | null;
  ukuran: string | null;
  satuan: string;
  harga_jual_aktif: number | null;
  stok_saat_ini: number;
  status: StatusMasterRetail;
  updated_at: string;
}

export interface BuatBarangInput {
  kode_barang: string;
  nama_barang: string;
  merek?: string | null;
  jenis?: string | null;
  varian?: string | null;
  ukuran?: string | null;
  satuan: string;
  harga_jual_aktif?: number | null;
}

export type UbahBarangInput = Partial<BuatBarangInput> & {
  status?: StatusMasterRetail;
};

export interface FilterBarang {
  q?: string;
  status?: StatusMasterRetail | "";
  stok?: StatusStok | "";
  page?: number;
  limit?: number;
}

export interface Pemasok {
  id_pemasok: number;
  nama: string;
  alamat: string | null;
  nomor_telepon: string | null;
  status: StatusMasterRetail;
  unit_usaha: UnitRetailRingkas[];
  updated_at: string;
}

export interface BuatPemasokInput {
  nama: string;
  alamat?: string | null;
  nomor_telepon?: string | null;
}

export type UbahPemasokInput = Partial<BuatPemasokInput> & {
  status?: StatusMasterRetail;
};

export interface FilterPemasok {
  q?: string;
  status?: StatusMasterRetail | "";
  page?: number;
  limit?: number;
}

export interface BarangTransaksiRingkas {
  id_barang: number;
  kode_barang: string;
  nama_barang: string;
}

export interface PembelianItemInput {
  id_barang: number;
  jumlah: number;
  harga_beli_per_unit: number;
  harga_jual_baru?: number | null;
}

export interface PembelianItem {
  id_detail: number;
  barang: BarangTransaksiRingkas;
  jumlah: number;
  harga_beli_per_unit: number;
  harga_jual_ditetapkan: number | null;
  subtotal: number;
}

export interface BuatPembelianInput {
  tanggal_pembelian: string;
  id_pemasok?: number | null;
  nama_pemasok: string;
  nomor_faktur?: string | null;
  items: PembelianItemInput[];
}

export interface FilterPembelian {
  dari?: string;
  sampai?: string;
  id_pemasok?: number;
  q?: string;
  status?: StatusTransaksiRetail | "";
  page?: number;
  limit?: number;
}

export interface ReferensiPembalikan {
  no_referensi: string;
  alasan: string;
  dibalik_oleh: AktorRetail;
  dibalik_pada: string;
}

export interface BarisBukuKasRingkas {
  id_baris: number;
  debit: number;
  kredit: number;
  saldo_setelah: number;
}

export interface Pembelian {
  id_pembelian: number;
  no_referensi: string;
  unit: UnitRetailRingkas;
  tanggal_pembelian: string;
  pemasok: { id_pemasok: number | null; nama: string };
  nomor_faktur: string | null;
  total_pembelian: number;
  status: StatusTransaksiRetail;
  jumlah_item?: number;
  items?: PembelianItem[];
  baris_buku_kas?: BarisBukuKasRingkas;
  dicatat_oleh: AktorRetail;
  pembalikan?: ReferensiPembalikan | null;
  created_at: string;
}

export type JenisMutasiStok =
  | "Pembelian"
  | "Penjualan"
  | "Pembalikan Pembelian"
  | "Pembalikan Penjualan";

export type SumberMutasiStok =
  | {
      jenis: "Pembelian";
      id_transaksi: number;
      no_referensi: string;
    }
  | {
      jenis: "Penjualan";
      id_transaksi: number;
      no_referensi: string;
    }
  | {
      jenis: "Pembalikan";
      id_transaksi: number;
      no_referensi: string;
      id_transaksi_asal: number;
      no_referensi_asal: string;
      alasan?: string;
      dibalik_oleh?: AktorRetail;
      dibalik_pada?: string;
    };

export interface MutasiStok {
  id_mutasi: number;
  barang: BarangTransaksiRingkas;
  jenis: JenisMutasiStok;
  jumlah_masuk: number;
  jumlah_keluar: number;
  stok_setelah: number;
  sumber: SumberMutasiStok;
  created_at: string;
}

export interface FilterMutasiStok {
  id_barang?: number;
  jenis?: JenisMutasiStok | "";
  dari?: string;
  sampai?: string;
  page?: number;
  limit?: number;
}

export type SumberBukuKas =
  | {
      jenis: "Simpanan";
      id_transaksi: number;
      no_referensi: string;
    }
  | {
      jenis: "Penarikan";
      id_transaksi: number;
      no_referensi: string;
    }
  | {
      jenis: "Pembelian";
      id_transaksi: number;
      no_referensi: string;
    }
  | {
      jenis: "Penjualan";
      id_transaksi: number;
      no_referensi: string;
    }
  | {
      jenis: "Transaksi Unit";
      id_transaksi: number;
      no_referensi: string;
    }
  | {
      jenis: "Pembalikan";
      id_transaksi: number;
      no_referensi: string;
      id_transaksi_asal: number;
      no_referensi_asal: string;
      alasan?: string;
      dibalik_oleh?: AktorRetail;
      dibalik_pada?: string;
    };

export interface BarisBukuKas {
  id_baris: number;
  tanggal: string;
  keterangan: string;
  kategori: string;
  pelaku: AktorRetail;
  debit: number;
  kredit: number;
  saldo_setelah: number;
  sumber: SumberBukuKas;
  status: StatusTransaksiRetail;
  created_at: string;
}

export interface RingkasanBukuKas {
  as_of: string;
  saldo_awal: number;
  total_debit: number;
  total_kredit: number;
  saldo_sekarang: number;
  versi_perhitungan: string;
}

export interface AksesBukuKas {
  read_only: boolean;
  can_export: boolean;
  watermark: string | null;
}

export interface FilterBukuKas {
  id_unit_usaha?: number;
  dari?: string;
  sampai?: string;
  kategori?: string;
  sisi?: SisiBukuKas | "";
  id_pelaku?: number;
  q?: string;
  page?: number;
  limit?: number;
}

export interface PenjualanItemInput {
  id_barang: number;
  jumlah: number;
  harga_jual_per_unit?: number;
}

export interface PenjualanItem {
  id_detail: number;
  barang: BarangTransaksiRingkas;
  jumlah: number;
  harga_jual_per_unit: number;
  subtotal: number;
  hpp_per_unit: number;
  total_hpp: number;
  laba: number;
}

export interface BuatPenjualanInput {
  tanggal_penjualan: string;
  metode: MetodePenjualan;
  jenis_pelanggan: JenisPelanggan;
  id_anggota?: number | null;
  referensi_eksternal?: string | null;
  items: PenjualanItemInput[];
}

export interface FilterPenjualan {
  dari?: string;
  sampai?: string;
  q?: string;
  status?: StatusTransaksiRetail | "";
  page?: number;
  limit?: number;
}

export interface Penjualan {
  id_penjualan: number;
  no_referensi: string;
  unit: UnitRetailRingkas;
  tanggal_penjualan: string;
  metode: MetodePenjualan;
  pelanggan: {
    jenis: JenisPelanggan;
    id_anggota: number | null;
    no_anggota: string | null;
    nama: string | null;
  };
  referensi_eksternal: string | null;
  total_penjualan: number;
  total_hpp: number;
  laba: number;
  status: StatusTransaksiRetail;
  items: PenjualanItem[];
  baris_buku_kas: BarisBukuKasRingkas;
  dicatat_oleh: AktorRetail;
  pembalikan?: ReferensiPembalikan | null;
  created_at: string;
}

export interface AlasanReversalInput {
  alasan: string;
}

type DataResponse<T> =
  | (ApiSuccessResponse<T> & { data: T })
  | ApiErrorResponse;

type ListResponse<T> =
  | (ApiSuccessResponse<T[]> & { data: T[]; meta?: MetaPagination })
  | ApiErrorResponse;

export type BarangApiResponse = DataResponse<Barang>;
export type BarangListApiResponse = ListResponse<Barang>;
export type PemasokApiResponse = DataResponse<Pemasok>;
export type PemasokListApiResponse = ListResponse<Pemasok>;
export type PembelianApiResponse = DataResponse<Pembelian>;
export type PembelianListApiResponse = ListResponse<Pembelian>;
export type MutasiStokListApiResponse = ListResponse<MutasiStok>;
export type RingkasanBukuKasApiResponse = DataResponse<RingkasanBukuKas>;
export type BukuKasApiResponse = DataResponse<BarisBukuKas>;
export type BukuKasListApiResponse =
  | (ApiSuccessResponse<BarisBukuKas[]> & {
      data: BarisBukuKas[];
      meta?: MetaPagination;
      access: AksesBukuKas;
    })
  | ApiErrorResponse;
export type PenjualanApiResponse = DataResponse<Penjualan>;
export type PenjualanListApiResponse = ListResponse<Penjualan>;
export type AktorRetailListApiResponse = ListResponse<AktorRetail>;
