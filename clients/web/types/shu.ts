import type { ApiErrorResponse, ApiSuccessResponse } from "./auth";
import type { MetaPagination } from "./anggota";

export interface PeriodeShu { tanggal_mulai: string; tanggal_selesai: string }
export interface MetadataPerhitungan { periode: PeriodeShu; zona_waktu: "Asia/Jakarta"; dihitung_pada: string; versi_perhitungan: string }
/** Metadata yang menempel pada setiap agregat (docs/api/10 §Konvensi). */
export interface MetadataAgregat { dihitung_pada: string; versi_perhitungan: string }
export interface KomponenPenghasilan { total_pendapatan: number; total_hpp: number; total_beban: number; penghasilan_bersih: number }
export interface RingkasanShu extends MetadataPerhitungan, KomponenPenghasilan { jumlah_unit_toko: number }
export interface PenghasilanUnitShu extends KomponenPenghasilan, MetadataAgregat { id_unit_usaha: number; nama_unit: string; jumlah_transaksi: number }

export interface AktivitasTransaksiAnggota { jumlah_transaksi: number; total_nominal: number; transaksi_terakhir: string | null }
export interface KontribusiSukarelaAnggota { jumlah_setoran: number; total_setoran: number; setoran_terakhir: string | null }
export interface KontribusiAnggotaShu extends MetadataAgregat {
  id_anggota: number; no_anggota: string; nama: string;
  transaksi_toko: AktivitasTransaksiAnggota;
  simpanan_sukarela: KontribusiSukarelaAnggota;
}
export interface DetailKontribusiAnggotaShu extends KontribusiAnggotaShu {
  periode: PeriodeShu;
  unit_usaha: Array<{ id_unit_usaha: number; nama_unit: string; jumlah_transaksi: number; total_nominal: number; transaksi_terakhir: string | null }>;
}

export type UrutanKontribusiShu = "nama" | "jumlah_transaksi" | "total_transaksi" | "total_simpanan" | "transaksi_terakhir";
export interface FilterKontribusiShu { q?: string; urut?: UrutanKontribusiShu; arah?: "asc" | "desc"; page?: number; limit?: number }

type Sukses<T> = ApiSuccessResponse<T> & { data: T };
export type RingkasanShuApiResponse = Sukses<RingkasanShu> | ApiErrorResponse;
export type PenghasilanUnitShuApiResponse = (Sukses<PenghasilanUnitShu[]> & { meta?: MetaPagination }) | ApiErrorResponse;
export type KontribusiAnggotaShuApiResponse = (Sukses<KontribusiAnggotaShu[]> & { meta: MetaPagination }) | ApiErrorResponse;
export type DetailKontribusiAnggotaShuApiResponse = Sukses<DetailKontribusiAnggotaShu> | ApiErrorResponse;
