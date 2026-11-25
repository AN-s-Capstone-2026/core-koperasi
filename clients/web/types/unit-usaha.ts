import type { MetaPagination } from "./anggota";
import type { ApiErrorResponse, ApiSuccessResponse } from "./auth";

export type StatusUnitUsaha = "Aktif" | "Nonaktif";
export type JenisTransaksiUnit = "Pemasukan" | "Pengeluaran";
export type StatusTransaksiUnit = "Tercatat" | "Dibalik";
export type MetodeTransaksiUnit = "Tunai" | "Transfer";
export type JenisUnitUsahaKode =
  | "TOKO_BARANG"
  | "SIMPAN_PINJAM"
  | "PEMASARAN"
  | "PRODUKSI_PENGOLAHAN"
  | "JASA";
export type ModulUnitUsahaKode =
  | "BUKU_KAS" | "TIM_PENGELOLA" | "LAPORAN"
  | "KATALOG_BARANG" | "PEMBELIAN" | "PENJUALAN" | "INVENTARIS" | "HARGA_ANGGOTA"
  | "PRODUK_SIMPANAN" | "PINJAMAN" | "ANALISIS_PINJAMAN" | "ANGSURAN" | "PENAGIHAN"
  | "PENERIMAAN_HASIL" | "GRADING" | "PACKAGING" | "OFFTAKER" | "DISTRIBUSI_HASIL"
  | "BAHAN_BAKU" | "BATCH_PRODUKSI" | "HASIL_PRODUKSI" | "QUALITY_CONTROL" | "ASET_PRODUKSI"
  | "KATALOG_LAYANAN" | "BOOKING" | "PENYEWAAN_ASET" | "PPOB" | "PEMELIHARAAN";

export interface JenisUnitUsaha {
  kode: JenisUnitUsahaKode;
  nama: string;
  deskripsi: string;
  modul_default: ModulUnitUsahaKode[];
  status: StatusUnitUsaha;
}

export interface PengelolaUnitRingkas {
  id_pengelola: number;
  nip: string;
  nama: string;
  posisi_fungsional: string;
  role_unit: string;
  id_template?: string;
  access_template?: {
    id_template: string;
    code: string;
    name: string;
    source: "SYSTEM" | "CUSTOM";
  };
  permissions_efektif: string[];
  status: "Aktif" | "Nonaktif" | "Cuti" | "Resign";
}

export interface UnitUsaha {
  id_unit_usaha: number;
  nama_unit: string;
  jenis_utama: JenisUnitUsahaKode;
  jenis_label: string;
  modul_aktif: ModulUnitUsahaKode[];
  deskripsi: string | null;
  alamat: string | null;
  status: StatusUnitUsaha;
  saldo_saat_ini: number;
  jumlah_transaksi: number;
  pengelola: PengelolaUnitRingkas[];
  updated_at: string;
}

export interface UnitUsahaInput {
  nama_unit: string;
  jenis_utama: JenisUnitUsahaKode;
  modul_aktif?: ModulUnitUsahaKode[];
  deskripsi?: string | null;
  alamat?: string | null;
}

export type UbahUnitUsahaInput = Partial<UnitUsahaInput> & {
  status?: StatusUnitUsaha;
};

export interface UnitUsahaFilter {
  q?: string;
  jenis?: JenisUnitUsahaKode | "";
  status?: StatusUnitUsaha | "";
  page?: number;
  limit?: number;
}

export interface RingkasanUnitUsaha {
  id_unit_usaha: number;
  dari: string;
  sampai: string;
  saldo_awal: number;
  total_pemasukan: number;
  total_pengeluaran: number;
  saldo_akhir: number;
  jumlah_transaksi: number;
}

export interface KategoriTransaksiUnit {
  id_kategori: number;
  kode: string;
  nama: string;
  jenis: JenisTransaksiUnit;
}

export interface AktorTransaksiUnit {
  id_user: number;
  nama: string;
  peran: "Pengurus" | "Pengelola" | string;
}

export interface PembalikanTransaksiUnit {
  no_referensi: string;
  alasan: string;
  dibalik_oleh: AktorTransaksiUnit;
  dibalik_pada: string;
}

export interface TransaksiUnitUsaha {
  id_transaksi: number;
  no_referensi: string;
  unit: { id_unit_usaha: number; nama_unit: string };
  jenis: JenisTransaksiUnit;
  kategori: { id_kategori: number; nama: string };
  nominal: number;
  tanggal_transaksi: string;
  metode: MetodeTransaksiUnit;
  referensi_eksternal: string | null;
  deskripsi: string;
  status: StatusTransaksiUnit;
  dicatat_oleh: AktorTransaksiUnit;
  pembalikan?: PembalikanTransaksiUnit | null;
  created_at: string;
}

export interface CatatTransaksiUnitInput {
  jenis: JenisTransaksiUnit;
  id_kategori: number;
  nominal: number;
  tanggal_transaksi: string;
  metode: MetodeTransaksiUnit;
  referensi_eksternal?: string | null;
  deskripsi: string;
}

export interface FilterTransaksiUnit {
  id_unit_usaha?: number;
  jenis?: JenisTransaksiUnit | "";
  id_kategori?: number;
  dari?: string;
  sampai?: string;
  q?: string;
  page?: number;
  limit?: number;
}

export interface PengelolaAssignmentOption extends PengelolaUnitRingkas {
  status: "Aktif" | "Nonaktif" | "Cuti" | "Resign";
  id_unit_usaha: number | null;
  nama_unit: string | null;
}

export interface PengelolaSaya {
  id_pengelola: number;
  id_koperasi: number;
  status: "Aktif" | "Nonaktif" | "Cuti" | "Resign";
  unit_usaha: { id_unit_usaha: number; nama_unit: string } | null;
  permissions: string[];
}

export interface UnitTransactionAccess {
  mode: "pengurus" | "pengelola";
  unitId: number | null;
  canView: boolean;
  canCreate: boolean;
  canReverse: boolean;
}

export interface RingkasanDanaKoperasi {
  as_of: string;
  mata_uang: "IDR";
  total_dana_koperasi: number;
  total_simpanan_anggota: {
    total: number;
    pokok: number;
    wajib: number;
    sukarela: number;
  };
  dana_operasional_unit_usaha: {
    total: number;
    per_unit: Array<{
      id_unit_usaha: number;
      nama_unit: string;
      saldo: number;
    }>;
  };
  eliminasi_internal: number;
  versi_perhitungan: string;
}

type DataResponse<T> =
  | (ApiSuccessResponse<T> & { data: T })
  | ApiErrorResponse;

type ListResponse<T> =
  | (ApiSuccessResponse<T[]> & { data: T[]; meta?: MetaPagination })
  | ApiErrorResponse;

export type UnitUsahaListApiResponse = ListResponse<UnitUsaha>;
export type JenisUnitUsahaApiResponse = DataResponse<JenisUnitUsaha[]>;
export type UnitUsahaApiResponse = DataResponse<UnitUsaha>;
export type RingkasanUnitApiResponse = DataResponse<RingkasanUnitUsaha>;
export type KategoriTransaksiApiResponse = DataResponse<
  KategoriTransaksiUnit[]
>;
export type TransaksiUnitListApiResponse = ListResponse<TransaksiUnitUsaha>;
export type TransaksiUnitApiResponse = DataResponse<TransaksiUnitUsaha>;
export type PengelolaAssignmentListApiResponse =
  ListResponse<PengelolaAssignmentOption>;
export type PengelolaAssignmentApiResponse =
  DataResponse<PengelolaAssignmentOption>;
export type PengelolaSayaApiResponse = DataResponse<PengelolaSaya>;
export type RingkasanDanaApiResponse = DataResponse<RingkasanDanaKoperasi>;
