export interface DashboardNavItem {
  id: string;
  label: string;
  href: string | null;
  badge: string | null;
}

/**
 * Navigasi Dashboard Umum (/dashboard) — khusus pengguna baru registrasi
 * yang belum terdaftar sebagai anggota koperasi.
 */
export const DASHBOARD_UMUM_NAV: DashboardNavItem[] = [
  {
    id: "overview",
    label: "Ringkasan",
    href: "/dashboard",
    badge: "Utama",
  },
  {
    id: "individu",
    label: "Data Individu",
    href: "/dashboard/data-individu",
    badge: null,
  },
  {
    id: "dokumen",
    label: "Dokumen & Berkas",
    href: "/dashboard/dokumen",
    badge: "Wajib",
  },
  {
    id: "pendaftaran",
    label: "Pendaftaran Anggota",
    href: "/dashboard/pendaftaran",
    badge: null,
  },
  {
    id: "pengaturan",
    label: "Pengaturan Akun",
    href: "/dashboard/pengaturan",
    badge: null,
  },
];
