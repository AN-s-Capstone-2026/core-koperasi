/**
 * Persyaratan pendaftaran anggota — **statis**.
 *
 * Pengurus tidak menentukan syarat pendaftaran: tidak ada lagi menu
 * "Pengaturan Pendaftaran". Semua koperasi memakai daftar yang sama, sehingga
 * UI hanya menampilkannya sebagai checklist verifikasi tanpa memanggil
 * endpoint konfigurasi apa pun.
 *
 * Nilai syarat ditampilkan **apa adanya** (tanpa masking) pada halaman detail
 * verifikasi, sesuai kebutuhan pengurus memeriksa keabsahan data pendaftar.
 *
 * Urutan array = urutan tampil di halaman verifikasi.
 */

/** Kunci syarat; dipakai untuk memetakan nilai dari `PendaftaranDetail`. */
export type KunciSyarat =
  | "nama"
  | "nik"
  | "ttl"
  | "jenis_kelamin"
  | "alamat"
  | "telepon";

export interface SyaratPendaftaran {
  kunci: KunciSyarat;
  label: string;
}

export const SYARAT_PENDAFTARAN: readonly SyaratPendaftaran[] = [
  { kunci: "nama", label: "Nama lengkap" },
  { kunci: "nik", label: "NIK" },
  { kunci: "ttl", label: "Tempat / tanggal lahir" },
  { kunci: "jenis_kelamin", label: "Jenis kelamin" },
  { kunci: "alamat", label: "Alamat" },
  { kunci: "telepon", label: "No. telepon" },
];
