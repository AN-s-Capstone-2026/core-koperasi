import Link from "next/link";

import { formatRupiah } from "@/lib/tagihan-simpanan";
import type { KonflikTerbayar } from "@/types/simpanan";

import { formatPeriodePanjang } from "../../_utils/format";

/**
 * Daftar tagihan yang menghalangi perubahan nominal.
 *
 * Dipakai dua tempat dengan data yang sama bentuknya (kontrak §B1): pratinjau
 * S13 (`konflik`) dan galat `409 NOMINAL_DI_BAWAH_TERBAYAR` pada S2/S4
 * (`details`). Setiap baris menautkan Buku Anggota agar pengurus dapat
 * memeriksa pembayaran yang sudah tercatat sebelum menurunkan nominal.
 */
export default function KonflikTerbayarList({
  konflik,
  batas = 5,
  anggotaHrefPrefix = "/dashboard/pengurus/anggota",
}: {
  konflik: readonly KonflikTerbayar[];
  /** Jumlah baris yang ditampilkan sebelum diringkas. */
  batas?: number;
  /** Prefix tautan Buku Anggota; `null` menampilkan teks biasa. */
  anggotaHrefPrefix?: string | null;
}) {
  if (konflik.length === 0) return null;

  const tampil = konflik.slice(0, batas);
  const sisa = konflik.length - tampil.length;

  return (
    <div className="rounded-lg border border-red-200 bg-red-50/70">
      <p className="border-b border-red-200 px-3 py-2 text-[11px] font-medium text-red-800">
        {konflik.length} tagihan sudah dibayar melebihi nominal baru
      </p>

      <ul className="divide-y divide-red-100">
        {tampil.map((baris) => (
          <li
            key={`${baris.id_anggota}-${baris.periode}-${baris.jenis_simpanan}`}
            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[11px]"
          >
            <span className="min-w-0">
              {anggotaHrefPrefix ? (
                <Link
                  href={`${anggotaHrefPrefix}/${baris.id_anggota}`}
                  className="font-medium text-red-900 underline-offset-2 hover:underline"
                >
                  {baris.no_anggota}
                </Link>
              ) : (
                <span className="font-medium text-red-900">
                  {baris.no_anggota}
                </span>
              )}
              <span className="ml-1.5 text-red-700">
                {baris.jenis_simpanan} · {formatPeriodePanjang(baris.periode)}
              </span>
            </span>
            <span className="tabular-nums text-red-800">
              terbayar {formatRupiah(baris.terbayar)} &gt; nominal baru{" "}
              {formatRupiah(baris.nominal_baru)}
            </span>
          </li>
        ))}
      </ul>

      {sisa > 0 && (
        <p className="px-3 py-2 text-[10px] text-red-700">
          dan {sisa} tagihan lainnya. Turunkan nominal secara bertahap atau
          gunakan override per periode setelah pembayaran ditinjau.
        </p>
      )}
    </div>
  );
}
