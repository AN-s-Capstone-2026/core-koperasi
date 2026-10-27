export interface KoperasiPengurus {
  jabatan: string;
  nama: string;
  periode: string;
}

export interface KoperasiPengawas {
  jabatan: string;
  nama: string;
  periode: string;
}

export interface DataKeanggotaanKoperasi {
  keanggotaan: {
    no_anggota: string;
    tanggal_masuk: string;
    status_keanggotaan: "Aktif" | "Calon" | "Tidak Aktif";
    jenis_anggota: string;
    unit_kerja: string;
  };
  koperasi: {
    id_koperasi: number;
    nama_koperasi: string;
    bentuk: "Primer" | "Sekunder";
    nomor_induk_koperasi: string;
    no_badan_hukum: string;
    tanggal_pendirian: string;
    status: "Aktif" | "Tidak Aktif";
    npwp: string;
    alamat_lengkap: string;
    email: string;
    nomor_telpon: string;
    total_anggota: number;
    total_unit_cabang: number;
  };
  pengurus: KoperasiPengurus[];
  pengawas: KoperasiPengawas[];
}

