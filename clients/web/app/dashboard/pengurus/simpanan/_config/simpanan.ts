/**
 * Konfigurasi sub-navigasi area Simpanan & Tagihan.
 *
 * Ketiga bagiannya adalah **sub-route**, bukan tab yang menyimpan state, agar
 * setiap bagian bisa di-deep-link dan di-bookmark (mis. pengaturan nominal
 * dikirim ke pengurus lain lewat tautan langsung).
 *
 * Semua halaman memakai `PengurusShell` dengan `activeId="simpanan"`; tab di
 * sini hanya membedakan bagian di dalamnya.
 */

export interface SimpananTab {
  id: string;
  label: string;
  href: string;
}

export const SIMPANAN_BASE = "/dashboard/pengurus/simpanan";

export const SIMPANAN_TABS: SimpananTab[] = [
  {
    id: "tagihan",
    label: "Tagihan",
    href: SIMPANAN_BASE,
  },
  {
    id: "transaksi",
    label: "Catat Transaksi",
    href: `${SIMPANAN_BASE}/transaksi`,
  },
  {
    id: "pengaturan",
    label: "Konfigurasi Nominal",
    href: `${SIMPANAN_BASE}/pengaturan`,
  },
];

/**
 * Tab aktif untuk sebuah pathname.
 *
 * Tab "Tagihan" memakai path dasar, sehingga **harus** dicocokkan persis —
 * kalau memakai `startsWith`, tab itu akan selalu aktif di semua sub-route.
 * Tab lain boleh punya turunan (mis. `/transaksi/123` di masa depan).
 */
export function adalahTabAktif(pathname: string, tab: SimpananTab): boolean {
  if (tab.href === SIMPANAN_BASE) return pathname === SIMPANAN_BASE;

  return pathname === tab.href || pathname.startsWith(`${tab.href}/`);
}
