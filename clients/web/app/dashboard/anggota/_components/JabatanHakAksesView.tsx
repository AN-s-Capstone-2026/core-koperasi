"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  fetchStrukturalKoperasi,
  fetchJabatanAnggotaAktif,
} from "@/lib/koperasi";
import { adalahAkunPengurus } from "@/lib/roles";
import {
  getTugasActionForPermission,
  getUnlockedTugasModules,
} from "@/lib/tugas-anggota";
import type { MeResponseData } from "@/types/auth";
import type { StrukturalItem, JabatanAnggotaItem } from "@/types/koperasi";

interface JabatanHakAksesViewProps {
  user: MeResponseData | null;
}

const PERMISSION_METADATA: Record<
  string,
  { label: string; modul: string; desc: string }
> = {
  "user.view.all": {
    label: "Lihat Semua Pengguna",
    modul: "Pengguna",
    desc: "Akses membaca data seluruh akun pengguna pada sistem",
  },
  "user.manage": {
    label: "Kelola Status Pengguna",
    modul: "Pengguna",
    desc: "Mengubah status akun pengguna (Aktif/Nonaktif/Locked)",
  },
  "koperasi.update": {
    label: "Update Profil Koperasi",
    modul: "Organisasi",
    desc: "Memperbarui data legalitas dan profil resmi koperasi",
  },
  "jenis_anggota.manage": {
    label: "Kelola Jenis Anggota",
    modul: "Keanggotaan",
    desc: "Mengatur klasifikasi dan ketentuan jenis anggota",
  },
  "pendaftaran.review": {
    label: "Review Pendaftaran",
    modul: "Pendaftaran",
    desc: "Memeriksa dan menyetujui pengajuan pendaftaran anggota baru",
  },
  "anggota.view.all": {
    label: "Lihat Buku Anggota",
    modul: "Keanggotaan",
    desc: "Mengakses daftar lengkap seluruh anggota koperasi",
  },
  "anggota.manage": {
    label: "Kelola Data Anggota",
    modul: "Keanggotaan",
    desc: "Memperbarui status dan rincian keanggotaan",
  },
  "anggota.keluarkan": {
    label: "Pemberhentian Anggota",
    modul: "Keanggotaan",
    desc: "Memproses pengeluaran anggota sesuai ketentuan AD/ART",
  },
  "pengelola.view.all": {
    label: "Lihat Data Pengelola",
    modul: "Operasional",
    desc: "Melihat daftar seluruh staf dan pengelola harian koperasi",
  },
  "pengelola.manage": {
    label: "Kelola Data Pengelola",
    modul: "Operasional",
    desc: "Menambah atau memperbarui penugasan staf pengelola",
  },
  "struktural.manage": {
    label: "Kelola Struktur Organisasi",
    modul: "Struktural",
    desc: "Mengatur komposisi dan urutan jabatan struktural koperasi",
  },
  "jabatan_anggota.assign": {
    label: "Penetapan Jabatan Anggota",
    modul: "Struktural",
    desc: "Menetapkan atau mencabut penugasan jabatan struktural anggota",
  },
  "hak_akses.view": {
    label: "Lihat Konfigurasi Hak Akses",
    modul: "Keamanan",
    desc: "Melihat matriks permission dan hak istimewa pengguna",
  },
  "hak_akses.manage": {
    label: "Kelola Hak Akses",
    modul: "Keamanan",
    desc: "Mengonfigurasi dan menetapkan kewenangan khusus modul",
  },
  "audit_log.view": {
    label: "Lihat Rekam Jejak Audit",
    modul: "Audit",
    desc: "Memantau catatan audit log aktivitas dan mutasi data sistem",
  },
  "dokumen.verify": {
    label: "Verifikasi Dokumen",
    modul: "Dokumen",
    desc: "Memvalidasi berkas identitas dan dokumen persyaratan",
  },
  "anggota.update": {
    label: "Perbarui Keanggotaan & Peran",
    modul: "Keanggotaan",
    desc: "Mengubah data keanggotaan, jabatan, dan peran anggota koperasi",
  },
  "simpanan.view": {
    label: "Lihat Simpanan & Tagihan",
    modul: "Simpanan",
    desc: "Melihat konfigurasi nominal, tagihan, dan transaksi simpanan",
  },
  "simpanan.record": {
    label: "Catat Transaksi Simpanan",
    modul: "Simpanan",
    desc: "Mencatat setoran simpanan pokok, wajib, dan sukarela anggota",
  },
  "simpanan.config": {
    label: "Konfigurasi & Generator Tagihan",
    modul: "Simpanan",
    desc: "Mengubah nominal simpanan dan membuat tagihan bulanan anggota",
  },
  "shu.view": {
    label: "Lihat Informasi Dasar SHU",
    modul: "SHU",
    desc: "Melihat ringkasan usaha, penghasilan unit, dan kontribusi anggota SHU",
  },
  "rat.view": {
    label: "Lihat Rapat Anggota (RAT)",
    modul: "RAT",
    desc: "Melihat jadwal, agenda, dan dokumen Rapat Anggota Tahunan",
  },
  "rat.manage": {
    label: "Kelola Jadwal & Status RAT",
    modul: "RAT",
    desc: "Membuat, mengubah, dan mengendalikan status pelaksanaan RAT",
  },
  "rat.document.manage": {
    label: "Unggah Dokumen RAT (LPJ/RAB)",
    modul: "RAT",
    desc: "Mengunggah dan memperbarui dokumen LPJ serta Rencana Anggaran RAT",
  },
  "rat.lhp.upload": {
    label: "Unggah LHP Pengawas",
    modul: "RAT",
    desc: "Mengunggah Laporan Hasil Pengawasan untuk Rapat Anggota Tahunan",
  },
  "rat.audit.view": {
    label: "Lihat Audit Versi Dokumen RAT",
    modul: "RAT",
    desc: "Melihat seluruh riwayat versi dokumen RAT beserta status arsipnya",
  },
  "unit_usaha.view": {
    label: "Lihat Unit Usaha",
    modul: "Unit Usaha",
    desc: "Melihat daftar unit usaha koperasi beserta ringkasan operasionalnya",
  },
  "unit_usaha.manage": {
    label: "Kelola Unit Usaha",
    modul: "Unit Usaha",
    desc: "Membuat atau memperbarui unit usaha dan penugasan pengelola",
  },
  "unit_usaha.transaksi.view": {
    label: "Lihat Transaksi Unit Usaha",
    modul: "Unit Usaha",
    desc: "Melihat buku transaksi operasional unit usaha",
  },
  "unit_usaha.transaksi.create": {
    label: "Catat Transaksi Unit Usaha",
    modul: "Unit Usaha",
    desc: "Mencatat transaksi pemasukan atau pengeluaran unit usaha",
  },
  "unit_usaha.transaksi.reverse": {
    label: "Reversal Transaksi Unit Usaha",
    modul: "Unit Usaha",
    desc: "Membalikkan catatan transaksi unit usaha secara terkendali",
  },
  "dana_koperasi.view": {
    label: "Lihat Dana Koperasi",
    modul: "Unit Usaha",
    desc: "Melihat rekapitulasi total dana koperasi lintas unit usaha",
  },
  "unit_usaha.barang.view": {
    label: "Lihat Master Barang & Stok",
    modul: "Retail",
    desc: "Melihat katalog barang dan posisi stok unit toko",
  },
  "unit_usaha.barang.manage": {
    label: "Kelola Master Barang",
    modul: "Retail",
    desc: "Menambah atau memperbarui data barang dan harga jual unit toko",
  },
  "unit_usaha.pembelian.view": {
    label: "Lihat Pembelian Stok",
    modul: "Retail",
    desc: "Melihat riwayat transaksi pembelian stok unit toko",
  },
  "unit_usaha.pembelian.create": {
    label: "Catat Pembelian Stok",
    modul: "Retail",
    desc: "Mencatat pembelian stok barang dari pemasok",
  },
  "unit_usaha.pembelian.reverse": {
    label: "Reversal Pembelian Stok",
    modul: "Retail",
    desc: "Membalikkan transaksi pembelian stok unit toko",
  },
  "unit_usaha.penjualan.view": {
    label: "Lihat Penjualan Unit",
    modul: "Retail",
    desc: "Melihat riwayat penjualan barang di unit toko",
  },
  "unit_usaha.penjualan.create": {
    label: "Catat Penjualan Unit",
    modul: "Retail",
    desc: "Mencatat transaksi penjualan barang di unit toko",
  },
  "unit_usaha.penjualan.reverse": {
    label: "Reversal Penjualan Unit",
    modul: "Retail",
    desc: "Membalikkan transaksi penjualan unit toko",
  },
  "buku_kas.view": {
    label: "Lihat Buku Kas",
    modul: "Buku Kas",
    desc: "Melihat catatan arus kas sesuai cakupan peran dan unit",
  },
  "buku_kas.export": {
    label: "Ekspor Buku Kas",
    modul: "Buku Kas",
    desc: "Mengunduh laporan catatan Buku Kas koperasi",
  },
  "pemasok.manage": {
    label: "Kelola Master Pemasok",
    modul: "Retail",
    desc: "Menambah dan memperbarui daftar pemasok barang unit usaha",
  },
  "access_template.view": {
    label: "Lihat Template Akses Pengelola",
    modul: "Keamanan",
    desc: "Melihat daftar template hak akses pengelola unit usaha",
  },
  "access_template.create": {
    label: "Buat Template Akses Pengelola",
    modul: "Keamanan",
    desc: "Membuat atau menduplikasi template hak akses pengelola",
  },
  "access_template.update": {
    label: "Ubah Template Akses Pengelola",
    modul: "Keamanan",
    desc: "Mengubah rincian izin pada template hak akses kustom",
  },
  "access_template.delete": {
    label: "Hapus Template Akses Pengelola",
    modul: "Keamanan",
    desc: "Menghapus template hak akses kustom yang tidak digunakan",
  },
  "unit.manager.assign": {
    label: "Tetapkan Template Pengelola",
    modul: "Keamanan",
    desc: "Menetapkan template hak akses ke pengelola unit usaha",
  },
  "pengurus.dashboard.view": {
    label: "Akses Dashboard Pengurus",
    modul: "Organisasi",
    desc: "Penanda akses ringkasan administrasi pengurus koperasi",
  },
};

function formatTanggalIndo(iso?: string | null): string {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

export default function JabatanHakAksesView({
  user,
}: JabatanHakAksesViewProps) {
  const [struktural, setStruktural] = useState<StrukturalItem[]>([]);
  const [jabatanAnggota, setJabatanAnggota] = useState<JabatanAnggotaItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    async function loadData() {
      setLoading(true);
      try {
        const [strukturalRes, jabatanRes] = await Promise.allSettled([
          fetchStrukturalKoperasi(),
          fetchJabatanAnggotaAktif(),
        ]);

        if (!isMounted) return;

        if (strukturalRes.status === "fulfilled") {
          setStruktural(strukturalRes.value);
        }
        if (jabatanRes.status === "fulfilled") {
          setJabatanAnggota(jabatanRes.value);
        }
      } catch (err) {
        console.error("Gagal memuat data jabatan & struktural:", err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadData();

    return () => {
      isMounted = false;
    };
  }, []);

  const jabatanAktifSaya = user?.jabatan ?? [];
  const permissionsSaya = user?.permissions ?? [];
  const hasJabatanAktif = jabatanAktifSaya.length > 0;
  const unlockedModules = getUnlockedTugasModules(permissionsSaya);
  const adalahPengurus = adalahAkunPengurus(user);

  // Fallback data struktural jika DB belum di-seed
  const listStruktural =
    struktural.length > 0
      ? struktural
      : [
          { id_jabatan: 1, nama_jabatan: "Ketua", urutan: 1, status: "Aktif" },
          { id_jabatan: 2, nama_jabatan: "Sekretaris", urutan: 2, status: "Aktif" },
          { id_jabatan: 3, nama_jabatan: "Bendahara", urutan: 3, status: "Aktif" },
          { id_jabatan: 4, nama_jabatan: "Ketua Pengawas", urutan: 4, status: "Aktif" },
          { id_jabatan: 5, nama_jabatan: "Anggota Pengawas", urutan: 5, status: "Aktif" },
        ];

  return (
    <div className="space-y-6">
      {/* Header & Status Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white p-5 rounded-xl border border-slate-200/90 shadow-xs">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 mb-1.5">
            Peran & Kewenangan Organisasi
          </div>
          <h2 className="text-lg font-semibold text-slate-900">
            Jabatan & Hak Akses Anggota
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Rincian amanah jabatan struktural aktif, kewenangan sistem Core Koperasi, dan struktur organisasi resmi.
          </p>
        </div>
        <div>
          {hasJabatanAktif ? (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500 border border-emerald-600 text-[11px] font-bold text-white shadow-[0_2px_10px_-2px_rgba(16,185,129,0.55)]">
              <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
              <span>
                Memegang {jabatanAktifSaya.length} Jabatan Struktural
              </span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-200 border border-slate-300 text-[11px] font-bold text-slate-800">
              <span className="h-2 w-2 rounded-full bg-slate-600" />
              <span>Hak Akses Anggota Standar</span>
            </div>
          )}
        </div>
      </div>

      {/* Quick Launch Tugas & Wewenang */}
      {(unlockedModules.length > 0 || adalahPengurus) && (
        <section className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-emerald-950">
                Menu Tugas &amp; Wewenang Aktif
              </h3>
              <p className="text-xs text-emerald-800/90 mt-0.5">
                Jabatan atau hak akses khusus Anda membuka menu kerja tambahan di sidebar &ldquo;Tugas &amp; Wewenang&rdquo;.
              </p>
            </div>
            {adalahPengurus && (
              <Link
                href="/dashboard/pengurus"
                className="self-start sm:self-auto inline-flex items-center rounded-lg bg-emerald-500 border border-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-600 transition"
              >
                Buka Portal Pengurus →
              </Link>
            )}
          </div>
          {unlockedModules.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {unlockedModules.map((mod) => (
                <Link
                  key={mod.id}
                  href={mod.href}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs font-medium text-emerald-900 hover:bg-emerald-100/70 transition"
                >
                  <span>{mod.label}</span>
                  <span aria-hidden="true">→</span>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 1. JABATAN AKTIF PENGGUNA */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Amanah Jabatan Aktif Saya
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Penugasan kepengurusan dan kepengawasan yang saat ini Anda emban
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-medium text-slate-600">
            {jabatanAktifSaya.length} Jabatan
          </span>
        </div>

        {hasJabatanAktif ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {jabatanAktifSaya.map((j) => (
              <div
                key={j.id_jabatan}
                className="relative overflow-hidden rounded-xl border border-slate-200/90 bg-gradient-to-br from-slate-50/90 to-white p-5 shadow-xs space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white font-bold text-sm shadow-xs">
                      🏛️
                    </div>
                    <div>
                      <h4 className="text-base font-bold text-slate-900">
                        {j.nama_jabatan}
                      </h4>
                      <p className="text-[11px] text-slate-500 font-mono">
                        ID Jabatan: #{j.id_jabatan}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 border border-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-[0_2px_10px_-2px_rgba(16,185,129,0.5)]">
                    <span className="h-1.5 w-1.5 rounded-full bg-white" />
                    {j.status || "Aktif"}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-xs">
                  <div>
                    <p className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">
                      Periode Mulai
                    </p>
                    <p className="font-semibold text-slate-800 mt-0.5">
                      {formatTanggalIndo(j.periode_mulai)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">
                      Periode Selesai
                    </p>
                    <p className="font-semibold text-slate-800 mt-0.5">
                      {j.periode_selesai
                        ? formatTanggalIndo(j.periode_selesai)
                        : "Sesuai SK / Berjalan"}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-3.5 rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 text-xs text-slate-600">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white border border-slate-200 text-slate-500 text-sm shadow-2xs">
              📋
            </div>
            <div>
              <p className="font-semibold text-slate-800">
                Tidak Ada Penugasan Jabatan Khusus
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                Saat ini akun Anda belum memiliki penugasan jabatan kepengurusan atau kepengawasan struktural. Seluruh hak suara dan layanan anggota tetap aktif sepenuhnya.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* 2. HAK AKSES & KEWENANGAN SISTEM */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Hak Akses & Kewenangan Sistem Saya
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Daftar izin operasional pada sistem Core Koperasi yang diberikan kepada akun Anda
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-medium text-slate-600">
            {permissionsSaya.length > 0
              ? `${permissionsSaya.length} Kewenangan Khusus`
              : "Hak Standar Anggota"}
          </span>
        </div>

        {permissionsSaya.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {permissionsSaya.map((code) => {
              const meta = PERMISSION_METADATA[code] ?? {
                label: code,
                modul: "Sistem",
                desc: "Izin operasional sistem",
              };
              const action = getTugasActionForPermission(code);

              return (
                <div
                  key={code}
                  className="flex flex-col justify-between rounded-lg border border-slate-200/80 bg-slate-50/50 p-3.5 space-y-2 transition hover:bg-slate-50"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-md bg-slate-200/80 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                        {meta.modul}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        {code}
                      </span>
                    </div>
                    <h4 className="text-xs font-bold text-slate-900">
                      {meta.label}
                    </h4>
                    <p className="text-[11px] text-slate-500 leading-tight">
                      {meta.desc}
                    </p>
                  </div>
                  {action && (
                    <div className="pt-1 border-t border-slate-200/70">
                      <Link
                        href={action.href}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-800 hover:text-slate-950 underline underline-offset-2"
                      >
                        {action.label} →
                      </Link>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 text-xs text-slate-600 space-y-2">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-blue-500" />
              <p className="font-semibold text-slate-800">
                Kewenangan Akses Anggota Primer Aktif
              </p>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Akun Anda memiliki hak akses standar anggota: melihat profil kependudukan, memantau buku keanggotaan dan KTA digital, melihat status tagihan dan simpanan, serta berpartisipasi dalam layanan perkoperasian.
            </p>
          </div>
        )}
      </section>

      {/* 3. STRUKTUR ORGANISASI KOPERASI */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Bagan Struktur Organisasi Koperasi
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Urutan dan susunan jabatan resmi yang diaktifkan dalam tata kelola koperasi
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-medium text-slate-600">
            {loading ? "Memuat..." : `${listStruktural.length} Posisi Struktural`}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {listStruktural.map((item, idx) => {
            // Cek apakah ada anggota pemegang jabatan ini dari database
            const holders = jabatanAnggota.filter(
              (ja) => ja.id_jabatan === item.id_jabatan,
            );

            return (
              <div
                key={item.id_jabatan}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center justify-center h-6 w-6 rounded-full bg-slate-900 text-white font-bold text-[10px]">
                    {item.urutan ?? idx + 1}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 border border-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                    <span className="h-1.5 w-1.5 rounded-full bg-white" />
                    {item.status}
                  </span>
                </div>

                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    {item.nama_jabatan}
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Hirarki Struktural #{item.urutan ?? idx + 1}
                  </p>
                </div>

                <div className="border-t border-slate-100 pt-2.5 text-xs">
                  <p className="text-[10px] font-medium text-slate-400">
                    Pemegang Jabatan Saat Ini:
                  </p>
                  {holders.length > 0 ? (
                    <div className="mt-1 space-y-1">
                      {holders.map((h, i) => (
                        <p key={i} className="font-semibold text-slate-800 text-[11px]">
                          👤 {h.nama_lengkap}
                        </p>
                      ))}
                    </div>
                  ) : (
                    <p className="font-medium text-slate-500 text-[11px] mt-0.5 italic">
                      Ditetapkan dalam Rapat Anggota
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

