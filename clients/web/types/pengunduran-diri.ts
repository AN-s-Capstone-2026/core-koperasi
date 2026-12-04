import type { ApiErrorResponse, ApiSuccessResponse } from "./auth";

/**
 * Kode standar dokumen wajib pengunduran diri sesuai flowchart:
 * 1. Surat Permohonan
 * 2. Foto KTP
 * 3. Bukti Kepemilikan Simpanan
 * (Server dapat menambah syarat dokumen lain melalui `ketentuan.dokumen_wajib`).
 */
export type KodeDokumenPengunduranDiri =
  | "surat_permohonan"
  | "foto_ktp"
  | "bukti_kepemilikan_simpanan"
  | (string & {});

/**
 * Status pengajuan pengunduran diri anggota (selaras dengan Flowchart Anggota
 * dan Flow 26 Pengurus).
 */
export type StatusPengunduranDiri =
  | "Diajukan"
  | "Ditinjau"
  | "Menunggu_Pelunasan"
  | "Disetujui"
  | "Ditolak"
  | "Dibatalkan";

/** Definisi satu dokumen syarat pengunduran diri yang dikirim server (`ketentuan`). */
export interface SyaratDokumenPengunduranDiri {
  kode: KodeDokumenPengunduranDiri;
  label: string;
  deskripsi: string;
  wajib: boolean;
  /** Daftar MIME type yang diterima, dikirim oleh server/ketentuan. */
  format_diterima: string[];
  /** Batas ukuran berkas dalam byte dari ketentuan server. */
  maks_ukuran_byte: number;
}

/**
 * Ketentuan prosedur pengunduran diri menurut AD/ART koperasi yang dikirim server.
 *
 * PENTING: Undang-Undang No. 25 Tahun 1992 menyerahkan rincian syarat/prosedur
 * pengakhiran keanggotaan kepada Anggaran Dasar (AD/ART) masing-masing koperasi.
 * Oleh karena itu UI tidak mengkodekan angka tetap (seperti jumlah hari masa tunggu),
 * melainkan merender nilai dari objek `ketentuan` ini.
 */
export interface KetentuanPengunduranDiri {
  /** Penanda apakah data ini contoh mock lokal (ketika server belum mengirim ketentuan AD/ART). */
  is_mock: boolean;
  /** Label sumber ketentuan, mis. referensi bab/pasal AD/ART dari server atau label contoh mock. */
  sumber_ketentuan: string;
  /** Keterangan masa pemberitahuan/peninjauan dari AD/ART koperasi (datang dari server). */
  catatan_masa_pemberitahuan: string;
  /** Keterangan penyelesaian kewajiban/tunggakan menurut AD/ART koperasi. */
  catatan_penyelesaian_kewajiban: string;
  /** Keterangan tata cara pencairan simpanan & SHU menurut AD/ART koperasi. */
  catatan_pencairan_simpanan: string;
  /** Daftar dokumen yang wajib diunggah anggota. */
  dokumen_wajib: SyaratDokumenPengunduranDiri[];
}

/** Rincian satu kewajiban/tunggakan anggota yang belum lunas. */
export interface RincianKewajibanAnggota {
  id_kewajiban: string;
  kategori: "Tunggakan Simpanan Wajib" | "Simpanan Pokok" | "Kewajiban Lain";
  deskripsi: string;
  periode?: string | null;
  nominal_sisa: number;
  status: string;
}

/**
 * Ringkasan catatan keuangan anggota yang ditampilkan sebelum mengisi form
 * permohonan pengunduran diri (sesuai Flowchart: "Tampil ringkasan: simpanan saya,
 * tunggakan, kewajiban lain").
 */
export interface RingkasanKeuanganPengunduranDiri {
  is_mock: boolean;
  simpanan_pokok_terbayar: number;
  simpanan_wajib_terbayar: number;
  saldo_simpanan_sukarela: number;
  /** SHU yang belum diambil (opsional bila dikirim backend pada perhitungan settlement). */
  shu_belum_diambil?: number | null;
  total_simpanan_tercatat: number;
  total_tunggakan_simpanan: number;
  total_kewajiban_lain: number;
  total_seluruh_kewajiban: number;
  estimasi_hak_bersih: number;
  rincian_kewajiban: RincianKewajibanAnggota[];
  /** Jabatan aktif yang masih dipegang anggota (Flow 26: jabatan aktif diakhiri sebelum disetujui). */
  jabatan_aktif: string[];
}

/** Metadata berkas dokumen yang telah diunggah untuk pengajuan pengunduran diri. */
export interface BerkasPengunduranDiri {
  kode_dokumen: KodeDokumenPengunduranDiri;
  nama_syarat: string;
  id_dokumen?: number;
  nama_file: string;
  ukuran_byte: number;
  mime_type: string;
  diunggah_pada: string;
  url_preview?: string | null;
}

/** Informasi penyelesaian (settlement) & pencairan bila pengajuan telah diproses pengurus (Flow 26). */
export interface InfoPenyelesaianPengunduranDiri {
  no_berita_acara?: string | null;
  tanggal_penyelesaian?: string | null;
  simpanan_pokok?: number;
  simpanan_wajib?: number;
  simpanan_sukarela?: number;
  shu_belum_diambil?: number;
  total_hak_simpanan: number;
  total_potongan_kewajiban: number;
  nominal_pencairan_bersih: number;
  metode_pencairan?: "Tunai" | "Transfer" | string | null;
  no_bukti_pencairan?: string | null;
  nama_file_bukti_pencairan?: string | null;
  tanggal_keluar_resmi?: string | null;
  /** Ringkasan catatan otomatis saat disetujui (Flow 22, Buku Daftar Anggota, Audit Log). */
  catatan_buku_koperasi?: string | null;
}

/** Data satu pengajuan pengunduran diri anggota. */
export interface PengajuanPengunduranDiri {
  id_pengajuan: string;
  id_anggota: number;
  no_anggota: string;
  nama_anggota: string;
  tanggal_pengajuan: string;
  alasan: string;
  status: StatusPengunduranDiri;
  pernyataan_disetujui: boolean;
  dokumen: BerkasPengunduranDiri[];
  /** Ringkasan keuangan & jabatan yang diperiksa Pengurus pada Flow 26. */
  ringkasan_keuangan?: RingkasanKeuanganPengunduranDiri | null;
  catatan_pengurus?: string | null;
  alasan_penolakan?: string | null;
  pemberitahuan_kewajiban?: string | null;
  penyelesaian?: InfoPenyelesaianPengunduranDiri | null;
  /** Penanda apakah pengurus sudah mencetak/menyusun Berita Acara Penyelesaian. */
  berita_acara_dibuat?: boolean;
  diperbarui_pada: string;
  is_mock?: boolean;
}

/** Payload untuk Pengurus menyetujui & mencairkan simpanan (Flow 26). */
export interface PayloadSetujuiPengunduranDiri {
  metode_pencairan: "Tunai" | "Transfer";
  nama_file_bukti_pencairan: string;
  no_bukti_pencairan?: string;
  tanggal_keluar_resmi?: string;
  catatan_pengurus?: string;
}

/** Payload untuk Pengurus menolak pengajuan (Flow 26: wajib isi alasan). */
export interface PayloadTolakPengunduranDiri {
  alasan_penolakan: string;
}

/** Hasil evaluasi prasyarat Flow 26 sebelum Pengurus dapat membuat Berita Acara / menyetujui. */
export interface EvaluasiPrasyaratFlow26 {
  kewajiban_lunas: boolean;
  jabatan_aktif_bersih: boolean;
  siap_buat_berita_acara: boolean;
  siap_disetujui: boolean;
  penghambat: string[];
}

/** Gabungan data yang dibutuhkan UI Pengunduran Diri di halaman Keanggotaan. */
export interface KonteksPengunduranDiri {
  ketentuan: KetentuanPengunduranDiri;
  ringkasan_keuangan: RingkasanKeuanganPengunduranDiri;
  /** Pengajuan yang sedang berjalan (`Diajukan` / `Ditinjau` / `Menunggu_Pelunasan`) atau pengajuan terakhir. */
  pengajuan_terkini: PengajuanPengunduranDiri | null;
}

/** Input form pengajuan pengunduran diri dari sisi anggota. */
export interface InputFormPengunduranDiri {
  no_anggota: string;
  nama_anggota: string;
  tanggal_pengajuan: string;
  alasan: string;
  pernyataan_disetujui: boolean;
  dokumen_terunggah: Record<string, BerkasPengunduranDiri | null | undefined>;
}

/** Peta pesan error per field (sesuai Flowchart: "Tampil error per field"). */
export interface ValidasiPengunduranDiriErrors {
  alasan?: string;
  pernyataan_disetujui?: string;
  dokumen: Record<string, string>;
}

export type KonteksPengunduranDiriApiResponse =
  | (ApiSuccessResponse<KonteksPengunduranDiri> & {
      data: KonteksPengunduranDiri;
    })
  | ApiErrorResponse;

export type PengajuanPengunduranDiriApiResponse =
  | (ApiSuccessResponse<PengajuanPengunduranDiri> & {
      data: PengajuanPengunduranDiri;
    })
  | ApiErrorResponse;
