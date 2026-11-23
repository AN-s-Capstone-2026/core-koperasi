"use client";

import Link from "next/link";

import { formatRupiah } from "@/lib/tagihan-simpanan";
import { labelPeriode } from "@/lib/simpanan";
import type { RingkasanTagihanPengurus } from "@/types/simpanan";

/**
 * Empat kartu ringkasan halaman Tagihan (S6).
 *
 * Tiga keadaan yang dibedakan dengan sengaja:
 * - **memuat** → kerangka kartu, bukan spinner penuh, supaya tata letak tidak
 *   melompat saat angka datang;
 * - **nominal belum diatur** → ajakan mengisi konfigurasi. Menampilkan "Rp 0"
 *   di sini menyesatkan: artinya bukan "tidak ada tunggakan", melainkan
 *   "belum ada tagihan yang pernah dibuat";
 * - **normal** → angka apa adanya, termasuk 0, dengan keterangan pendukung
 *   agar kartu nol tetap informatif.
 *
 * `formatRupiah` diimpor dari `lib/tagihan-simpanan.ts` (helper yang sudah
 * dipakai dasbor anggota). Saat modul itu dimigrasi ke `lib/simpanan.ts`
 * (T20), impor ini ikut dipindahkan.
 *
 * Nama bulan pada kartu "Terbayar" diambil dari `ringkasan.periode_berjalan`
 * (dikirim S6), **bukan** dari jam klien: halaman ini diprerender statis,
 * sehingga bulan yang dihitung saat render akan basi — dan memicu hydration
 * mismatch — bila build dipakai pada bulan berikutnya. Selama ringkasan belum
 * tersedia, label jatuh kembali ke "bulan ini".
 */

interface RingkasanTagihanProps {
  ringkasan: RingkasanTagihanPengurus | null;
  loading: boolean;
  /** Kedua nominal masih 0 → belum ada tagihan yang dibuat (bukan tagihan Rp 0). */
  nominalBelumDiatur: boolean;
  /** Tautan ke tab Pengaturan Simpanan; `null` menyembunyikan tombol pintas. */
  pengaturanHref?: string | null;
}

const formatAngka = (nilai: number): string => nilai.toLocaleString("id-ID");

/** Satu kartu. `<dt>`/`<dd>` dipakai agar grup kartu terbaca sebagai daftar istilah. */
function Kartu({
  label,
  nilai,
  catatan,
  tone = "netral",
}: {
  label: string;
  nilai: string;
  catatan: string;
  tone?: "netral" | "peringatan" | "bahaya";
}) {
  const warnaNilai = {
    netral: "text-slate-900",
    peringatan: "text-amber-700",
    bahaya: "text-red-700",
  }[tone];

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
        {label}
      </dt>
      <dd className="mt-2">
        <span
          className={`block text-lg font-semibold tabular-nums ${warnaNilai}`}
        >
          {nilai}
        </span>
        <span className="mt-1 block text-[11px] leading-relaxed text-slate-500">
          {catatan}
        </span>
      </dd>
    </div>
  );
}

function KerangkaKartu() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          className="animate-pulse rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <div className="h-2.5 w-24 rounded bg-slate-100" />
          <div className="mt-3 h-5 w-32 rounded bg-slate-100" />
          <div className="mt-2 h-2.5 w-20 rounded bg-slate-100" />
        </div>
      ))}
      <span className="sr-only">Memuat ringkasan tagihan…</span>
    </div>
  );
}

export default function RingkasanTagihan({
  ringkasan,
  loading,
  nominalBelumDiatur,
  pengaturanHref = "/dashboard/pengurus/simpanan/pengaturan",
}: RingkasanTagihanProps) {
  if (loading) return <KerangkaKartu />;

  if (nominalBelumDiatur) {
    return (
      <section className="rounded-xl border border-amber-200 bg-amber-50 p-6">
        <h2 className="text-sm font-semibold text-amber-900">
          Nominal simpanan belum diatur
        </h2>
        <p className="mt-1 max-w-2xl text-xs leading-relaxed text-amber-800">
          Selama nominal simpanan pokok dan wajib masih Rp 0, pengurus belum
          menetapkan iuran sehingga sistem tidak membuat tagihan apa pun. Ini
          berbeda dari tagihan bernilai Rp 0 — tidak ada tunggakan karena
          memang belum ada yang ditagihkan.
        </p>
        {pengaturanHref && (
          <Link
            href={pengaturanHref}
            className="mt-4 inline-flex items-center rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white transition hover:bg-slate-800"
          >
            Atur nominal simpanan
          </Link>
        )}
      </section>
    );
  }

  return (
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Kartu
        label="Total tunggakan"
        nilai={ringkasan ? formatRupiah(ringkasan.total_tunggakan) : "—"}
        catatan={
          !ringkasan
            ? "Ringkasan belum tersedia"
            : ringkasan.total_tunggakan === 0
              ? "Tidak ada tunggakan tercatat"
              : "Sisa tagihan seluruh anggota"
        }
        tone={
          ringkasan && ringkasan.total_tunggakan > 0 ? "peringatan" : "netral"
        }
      />
      <Kartu
        label="Anggota menunggak"
        nilai={ringkasan ? `${formatAngka(ringkasan.jumlah_anggota_menunggak)} anggota` : "—"}
        catatan={
          !ringkasan
            ? "Ringkasan belum tersedia"
            : ringkasan.jumlah_anggota_menunggak === 0
              ? "Tidak ada anggota dengan sisa tagihan"
              : "Anggota dengan sisa tagihan"
        }
      />
      <Kartu
        label="Jatuh tempo"
        nilai={
          ringkasan
            ? `${formatAngka(ringkasan.jumlah_tagihan_jatuh_tempo)} tagihan`
            : "—"
        }
        catatan={
          !ringkasan
            ? "Ringkasan belum tersedia"
            : ringkasan.jumlah_tagihan_jatuh_tempo === 0
              ? "Tidak ada tagihan lewat jatuh tempo"
              : "Tagihan lewat jatuh tempo, perlu ditindaklanjuti"
        }
        tone={
          ringkasan && ringkasan.jumlah_tagihan_jatuh_tempo > 0
            ? "bahaya"
            : "netral"
        }
      />
      <Kartu
        label={
          ringkasan
            ? `Terbayar ${labelPeriode(ringkasan.periode_berjalan)}`
            : "Terbayar bulan ini"
        }
        nilai={
          ringkasan ? formatRupiah(ringkasan.total_terbayar_bulan_ini) : "—"
        }
        catatan={
          !ringkasan
            ? "Ringkasan belum tersedia"
            : ringkasan.total_terbayar_bulan_ini === 0
              ? `Belum ada pembayaran pada ${labelPeriode(ringkasan.periode_berjalan)}`
              : `Pembayaran tercatat pada ${labelPeriode(ringkasan.periode_berjalan)}`
        }
      />
    </dl>
  );
}
