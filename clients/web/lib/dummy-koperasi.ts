import type { DataKeanggotaanKoperasi } from "@/types/koperasi";

export const DUMMY_KEANGGOTAAN_KOPERASI: DataKeanggotaanKoperasi = {
  keanggotaan: {
    no_anggota: "ANG-2023-0842",
    tanggal_masuk: "15 Januari 2023",
    status_keanggotaan: "Aktif",
    jenis_anggota: "Anggota Penuh (Primer)",
    unit_kerja: "Kantor Pusat Bandung",
  },
  koperasi: {
    id_koperasi: 1,
    nama_koperasi: "Koperasi Simpan Pinjam Sejahtera Bersama",
    bentuk: "Primer",
    nomor_induk_koperasi: "3273010020001",
    no_badan_hukum: "AHU-0012345.AH.01.26.TAHUN 2021",
    tanggal_pendirian: "12 Maret 2015",
    status: "Aktif",
    npwp: "01.234.567.8-428.000",
    alamat_lengkap: "Jl. Dipati Ukur No. 45, Coblong, Kota Bandung, Jawa Barat 40132",
    email: "sekretariat@koperasisejahtera.co.id",
    nomor_telpon: "(022) 2501234",
    total_anggota: 1248,
    total_unit_cabang: 3,
  },
  pengurus: [
    {
      jabatan: "Ketua Pengurus",
      nama: "Drs. H. Ahmad Fauzi, M.M.",
      periode: "2023 - 2028",
    },
    {
      jabatan: "Sekretaris",
      nama: "Siti Aminah, S.E.",
      periode: "2023 - 2028",
    },
    {
      jabatan: "Bendahara",
      nama: "Ir. Budi Wicaksono",
      periode: "2023 - 2028",
    },
  ],
  pengawas: [
    {
      jabatan: "Ketua Pengawas",
      nama: "Prof. Dr. Hendra Gunawan",
      periode: "2023 - 2028",
    },
    {
      jabatan: "Anggota Pengawas",
      nama: "Rahmat Hidayat, S.H.",
      periode: "2023 - 2028",
    },
    {
      jabatan: "Anggota Pengawas",
      nama: "Dewi Sartika, M.Ak.",
      periode: "2023 - 2028",
    },
  ],
};

