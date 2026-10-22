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
    id: "pengaturan",
    label: "Pengaturan Pendaftaran",
    href: "/dashboard/pengurus/pendaftaran/pengaturan",
    badge: null,
  },
  {
    id: "anggota",
    label: "Buku Anggota",
    href: "/dashboard/pengurus/anggota",
    badge: null,
  },
  {
    id: "laporan",
    label: "Laporan Koperasi",
    href: null,
    badge: "Segera",
  },
];
