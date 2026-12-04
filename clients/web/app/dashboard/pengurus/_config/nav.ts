/**
 * Konfigurasi navigasi area pengurus.
 *
 * Area ini punya shell sendiri (`PengurusShell`) supaya user yang bukan
 * pengurus tidak pernah melihat menu ini di dashboard umum.
 */
export interface PengurusNavItem {
  id: string;
  label: string;
  href: string | null;
  badge: string | null;
}

export const PENGURUS_NAV: PengurusNavItem[] = [
  {
    id: "ringkasan",
    label: "Ringkasan",
    href: "/dashboard/pengurus",
    badge: null,
  },
  {
    id: "verifikasi",
    label: "Verifikasi Pendaftaran",
    href: "/dashboard/pengurus/pendaftaran",
    badge: null,
  },
  {
    id: "konfigurasi-pendaftaran",
    label: "Konfigurasi Pendaftaran",
    href: "/dashboard/pengurus/pendaftaran/konfigurasi",
    badge: null,
  },
  {
    id: "dokumen",
    label: "Verifikasi Dokumen",
    href: "/dashboard/pengurus/dokumen",
    badge: null,
  },
  {
    id: "anggota",
    label: "Buku Anggota",
    href: "/dashboard/pengurus/anggota",
    badge: null,
  },
  {
    id: "pengunduran-diri",
    label: "Pengunduran Diri",
    href: "/dashboard/pengurus/pengunduran-diri",
    badge: null,
  },
  {
    id: "pengelola",
    label: "Pengelola",
    href: "/dashboard/pengurus/pengelola",
    badge: null,
  },
  {
    id: "pengguna",
    label: "Manajemen Pengguna",
    href: "/dashboard/pengurus/pengguna",
    badge: null,
  },
  {
    id: "hak-akses",
    label: "Hak Akses (RBAC)",
    href: "/dashboard/pengurus/hak-akses",
    badge: null,
  },
  {
    id: "organisasi",
    label: "Organisasi & Unit",
    href: "/dashboard/pengurus/organisasi",
    badge: null,
  },
  {
    id: "audit-log",
    label: "Audit & Keputusan",
    href: "/dashboard/pengurus/audit-log",
    badge: null,
  },
  {
    id: "koperasi",
    label: "Profil Koperasi",
    href: "/dashboard/pengurus/koperasi",
    badge: null,
  },
  {
    id: "simpanan",
    label: "Simpanan & Tagihan",
    href: "/dashboard/pengurus/simpanan",
    badge: null,
  },
  {
    id: "dana",
    label: "Dana Koperasi",
    href: "/dashboard/pengurus/dana",
    badge: null,
  },
  {
    id: "unit-usaha",
    label: "Unit Usaha",
    href: "/dashboard/pengurus/unit-usaha",
    badge: null,
  },
  {
    id: "pemasok",
    label: "Pemasok",
    href: "/dashboard/pengurus/pemasok",
    badge: null,
  },
  {
    id: "shu",
    label: "Informasi SHU",
    href: "/dashboard/pengurus/shu",
    badge: null,
  },
  {
    id: "rat",
    label: "Rapat Anggota",
    href: "/dashboard/pengurus/rat",
    badge: null,
  },
  {
    id: "laporan",
    label: "Laporan Koperasi",
    href: null,
    badge: "Segera",
  },
];
