export interface DashboardNavItem {
  id: string;
  label: string;
  href: string | null;
  badge: string | null;
}

export const DASHBOARD_NAV: DashboardNavItem[] = [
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
    id: "koperasi",
    label: "Keanggotaan Koperasi",
    href: "/dashboard/keanggotaan",
    badge: null,
  },
  {
    id: "tagihan-simpanan",
    label: "Tagihan & Simpanan",
    href: "/dashboard/tagihan-simpanan",
    badge: null,
  },
  {
    id: "jabatan",
    label: "Jabatan & Hak Akses",
    href: null,
    badge: "Segera",
  },
  {
    id: "pengaturan",
    label: "Pengaturan Akun",
    href: "/dashboard/pengaturan",
    badge: null,
  },
];

