export interface RegisterUserFormData {
  email: string; // Gmail / Email (atribut tambahan pada tabel Users)
  username: string; // Unique (ERD: User.Username)
  password: string; // ERD: User.Password
  confirmPassword: string;
}

export interface LoginFormData {
  identifier: string; // Username atau Gmail
  password: string; // ERD: User.Password
  rememberMe: boolean;
}

// Tipe untuk pengisian tabel "Individu" setelah User selesai membuat akun (Relasi: User Memiliki Individu)
export interface AlamatIndividu {
  kota: string;
  kecamatan: string;
  desa: string;
  rtRw: string;
}

export interface IndividuProfileData {
  idIndividu?: string;
  nik: string;
  nama: {
    namaDepan: string;
    namaBelakang: string;
  };
  ttl: {
    tempatLahir: string;
    tanggalLahir: string;
  };
  jenisKelamin: "Laki-laki" | "Perempuan" | "";
  statusHidup: "Hidup" | "Meninggal";
  noTelepon: string[];
  alamat: AlamatIndividu[];
}
