import type { DashboardNavItem } from "../../_config/nav";

/**
 * Navigasi Dashboard Anggota (/dashboard/anggota) — khusus pengguna yang
 * telah berstatus Anggota di koperasi.
 */
export const ANGGOTA_NAV: DashboardNavItem[] = [
  {
    id: "overview",
    label: "Ringkasan",
    href: "/dashboard/anggota",
    badge: "Anggota",
  },
  {
    id: "individu",
    label: "Data Individu",
    href: "/dashboard/anggota/data-individu",
    badge: null,
  },
  {
    id: "koperasi",
    label: "Keanggotaan Koperasi",
    href: "/dashboard/anggota/keanggotaan",
    badge: null,
  },
  {
    id: "tagihan-simpanan",
    label: "Tagihan & Simpanan",
    href: "/dashboard/anggota/tagihan-simpanan",
    badge: null,
  },
  {
    id: "rapat",
    label: "Rapat Anggota",
    href: "/dashboard/anggota/rapat",
    badge: null,
  },
  {
    id: "jabatan",
    label: "Jabatan & Hak Akses",
    href: "/dashboard/anggota/jabatan",
    badge: null,
  },
  {
    id: "pengaturan",
    label: "Pengaturan Akun",
    href: "/dashboard/anggota/pengaturan",
    badge: null,
  },
];

