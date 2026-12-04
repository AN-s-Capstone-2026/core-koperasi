"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Badge,
  ButtonLink,
  Card,
  IconBanknote,
  IconChevronRight,
  IconIdCard,
  IconPiggyBank,
  IconShieldCheck,
  IconWallet,
  InfoRow,
  ShortcutCard,
  StatCard,
} from "@/components/ui";
import { fetchRiwayatPendaftaranSaya } from "@/lib/pendaftaran";
import {
  perluBannerPenerimaan,
  tutupBannerPenerimaan,
} from "@/lib/banner-penerimaan.mjs";
import {
  fetchDataDashboardAnggota,
  formatRupiah,
} from "@/lib/tagihan-simpanan";
import type { DataDashboardAnggota } from "@/lib/tagihan-simpanan";
import type { MeResponseData } from "@/types/auth";
import type { PendaftaranAnggotaItem } from "@/types/pendaftaran";

interface OverviewAnggotaViewProps {
  user: MeResponseData | null;
}

/**
 * Ringkasan dashboard anggota.
 *
 * Seluruh identitas (no_anggota, koperasi, status, unit kerja) berasal dari
 * sesi: `/me` dan `GET /me/anggota` (diteruskan hook sesi sebagai
 * `user.anggota`). Data tagihan/simpanan dari S8 + S10. Tidak ada data contoh:
 * bila sesi tidak membawa identitas, kartu menampilkan placeholder eksplisit.
 */
export default function OverviewAnggotaView({
  user,
}: OverviewAnggotaViewProps) {
  const [dataDashboard, setDataDashboard] =
    useState<DataDashboardAnggota | null>(null);
  const [pendaftaranDisetujui, setPendaftaranDisetujui] =
    useState<PendaftaranAnggotaItem | null>(null);
  const [notifDitutup, setNotifDitutup] = useState(false);
  const [loadingDashboard, setLoadingDashboard] = useState(true);
  const [galatDashboard, setGalatDashboard] = useState<string | null>(null);

  useEffect(() => {
    let batal = false;

    void (async () => {
      const token = localStorage.getItem("access_token");
      const idKoperasi = user?.id_koperasi;
      const idAnggota = user?.id_anggota;

      const [hasilDashboard, riwayatPendaftaran] =
        await Promise.all([
          token && idKoperasi != null && idAnggota != null
            ? fetchDataDashboardAnggota(token, idKoperasi, idAnggota)
            : Promise.resolve(null),
          token ? fetchRiwayatPendaftaranSaya(token) : Promise.resolve(null),
        ]);

      if (!batal) {
        setDataDashboard(hasilDashboard?.success ? hasilDashboard.data : null);
        setGalatDashboard(
          hasilDashboard && !hasilDashboard.success
            ? hasilDashboard.error.message
            : token
              ? null
              : "Sesi berakhir. Silakan login ulang.",
        );
        if (
          riwayatPendaftaran?.success &&
          Array.isArray(riwayatPendaftaran.data)
        ) {
          const approved = riwayatPendaftaran.data.find(
            (item) => item.status === "Approved",
          );
          setPendaftaranDisetujui(approved ?? null);
          setNotifDitutup(
            !approved ||
              !perluBannerPenerimaan(localStorage, approved.id_pendaftaran),
          );
        } else {
          setNotifDitutup(true);
        }
        setLoadingDashboard(false);
      }
    })();

    return () => {
      batal = true;
    };
  }, [user?.id_koperasi, user?.id_anggota, user?.anggota]);

  const tutupNotifikasiPenerimaan = () => {
    if (pendaftaranDisetujui) {
      tutupBannerPenerimaan(localStorage, pendaftaranDisetujui.id_pendaftaran);
    }
    setNotifDitutup(true);
  };

  const ringkasanTagihan = dataDashboard?.ringkasan;
  const simpananSukarela = dataDashboard?.simpanan_sukarela;
  const keanggotaan = user?.anggota;
  const statusKeanggotaan = keanggotaan?.status_keanggotaan ?? null;
  const anggotaAktif = statusKeanggotaan === "Aktif";
  const tampilkanNotifDiterima =
    !loadingDashboard && !notifDitutup && pendaftaranDisetujui !== null;

  let nilaiTagihan = "Tidak tersedia";
  let detailTagihan = "Data tagihan gagal dimuat";
  let nilaiSimpanan = "Tidak tersedia";
  let detailSimpanan = "Data simpanan gagal dimuat";

  if (loadingDashboard) {
    nilaiTagihan = "Memuat...";
    detailTagihan = "Mengambil data tagihan";
    nilaiSimpanan = "Memuat...";
    detailSimpanan = "Mengambil data simpanan";
  } else {
    if (ringkasanTagihan) {
      nilaiTagihan = formatRupiah(ringkasanTagihan.total_belum_dibayar);
      detailTagihan = `${ringkasanTagihan.jumlah_tagihan_aktif} periode belum lunas`;
    } else if (galatDashboard) {
      detailTagihan = galatDashboard;
    }
    if (simpananSukarela) {
      nilaiSimpanan = formatRupiah(simpananSukarela.saldo_aktif);
      detailSimpanan = `Rekening: ${simpananSukarela.no_anggota}`;
    } else if (galatDashboard) {
      detailSimpanan = galatDashboard;
    }
  }

  return (
    <div className="space-y-6">
      {tampilkanNotifDiterima && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/90 px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
              <IconShieldCheck className="h-4 w-4" />
            </span>
            <div className="space-y-1">
              <p className="text-[13px] font-bold text-emerald-950">
                Selamat! Pendaftaran Anggota Anda Telah Diterima
              </p>
              <p className="text-[12px] text-emerald-900/90 leading-relaxed">
                Anda resmi terdaftar sebagai anggota koperasi
                {keanggotaan?.no_anggota ? (
                  <>
                    {" "}
                    dengan nomor anggota{" "}
                    <span className="font-mono font-semibold">
                      {keanggotaan.no_anggota}
                    </span>
                  </>
                ) : null}
                {pendaftaranDisetujui?.no_pendaftaran ? (
                  <> (No. Pendaftaran {pendaftaranDisetujui.no_pendaftaran})</>
                ) : null}
                . Status keanggotaan:{" "}
                <span className="font-semibold">
                  {statusKeanggotaan ?? "Belum tersedia"}
                </span>
                {keanggotaan?.status_ratifikasi
                  ? ` · Ratifikasi: ${keanggotaan.status_ratifikasi}`
                  : ""}
                .
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <ButtonLink
              href="/dashboard/anggota/keanggotaan"
              variant="primary"
              size="sm"
            >
              Lihat KTA Digital
            </ButtonLink>
            <button
              type="button"
              onClick={tutupNotifikasiPenerimaan}
              className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-[12px] font-medium text-emerald-900 hover:bg-emerald-100/70 transition-colors"
            >
              Tutup notifikasi
            </button>
          </div>
        </div>
      )}

      {/* 1. Welcome Banner Anggota */}
      <Card className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5 sm:p-7">
        <div className="space-y-2.5">
          {statusKeanggotaan ? (
            <Badge variant={anggotaAktif ? "success" : "warning"} dot>
              ✓ Anggota {statusKeanggotaan}
              {keanggotaan?.no_anggota
                ? ` • ${keanggotaan.no_anggota}`
                : null}
            </Badge>
          ) : (
            <Badge variant="warning" dot>
              Identitas keanggotaan belum tersedia
            </Badge>
          )}
          <h2 className="text-[20px] sm:text-[22px] font-extrabold tracking-[-0.02em] text-[#0B1120] leading-tight">
            Selamat Datang di Dashboard Anggota Koperasi
          </h2>
          <p className="text-[13px] text-slate-500 max-w-2xl leading-relaxed">
            {user?.anggota || user?.id_koperasi != null ? (
              <>
                Pantau informasi keanggotaan Anda
                {user?.nama ? (
                  <>
                    ,{" "}
                    <span className="font-semibold text-[#0B1120]">
                      {user.nama}
                    </span>
                    ,
                  </>
                ) : (
                  <>
                    {" "}
                    di koperasi Anda
                  </>
                )}
                , rincian tagihan simpanan wajib/pokok, serta saldo simpanan
                sukarela Anda.
              </>
            ) : (
              <>
                Identitas keanggotaan belum terhubung ke sesi ini. Hubungi
                pengurus koperasi bila Anda sudah terdaftar sebagai anggota.
              </>
            )}
          </p>
        </div>
        <div className="shrink-0">
          <ButtonLink
            href="/dashboard/anggota/tagihan-simpanan"
            variant="primary"
            size="lg"
            leftIcon={<IconWallet className="h-4 w-4" />}
          >
            Cek Tagihan &amp; Simpanan
          </ButtonLink>
        </div>
      </Card>

      {/* 2. Summary Cards Anggota (4 Kolom) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Status Keanggotaan"
          value={statusKeanggotaan ?? "Belum tersedia"}
          caption={keanggotaan?.nama_jenis ?? "Data dari /me/anggota"}
          icon={<IconShieldCheck className="h-4 w-4" />}
          statusDot={anggotaAktif ? "success" : undefined}
        />

        <StatCard
          label="Tagihan Belum Dibayar"
          value={nilaiTagihan}
          caption={detailTagihan}
          icon={<IconBanknote className="h-4 w-4" />}
          valueTone={
            ringkasanTagihan && ringkasanTagihan.total_belum_dibayar > 0
              ? "warning"
              : "default"
          }
        />

        <StatCard
          label="Saldo Simpanan Sukarela"
          value={nilaiSimpanan}
          caption={detailSimpanan}
          icon={<IconPiggyBank className="h-4 w-4" />}
          valueTone={simpananSukarela ? "success" : "default"}
        />

        <StatCard
          label="Profil Individu"
          value={user?.individu ? "Lengkap" : "Belum Lengkap"}
          caption={
            user?.individu
              ? "Data kependudukan terdaftar"
              : "NIK & alamat belum diisi"
          }
          icon={<IconIdCard className="h-4 w-4" />}
        />
      </section>

      {/* 3. Main Grid: Menu Layanan Anggota + Afiliasi Koperasi */}
      <section className="grid lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-8 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3 pb-5">
            <div>
              <h3 className="text-[16px] font-bold tracking-[-0.015em] text-[#0B1120]">
                Menu Layanan Anggota
              </h3>
              <p className="mt-0.5 text-[12px] text-slate-500">
                Pintasan menuju seluruh halaman pada dashboard anggota
              </p>
            </div>
            <Badge
              variant="info"
              className="uppercase tracking-[0.08em] text-[10px]"
            >
              Area Anggota
            </Badge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 my-auto">
            <ShortcutCard
              href="/dashboard/anggota/data-individu"
              badgeText="ID"
              title="Data Individu"
              description="Kelola identitas NIK, nomor telepon, dan domisili Anda."
            />
            <ShortcutCard
              href="/dashboard/anggota/keanggotaan"
              badgeText="KP"
              title="Keanggotaan Koperasi"
              description="Lihat KTA Digital, struktur pengurus, dan profil koperasi."
            />
            <ShortcutCard
              href="/dashboard/anggota/tagihan-simpanan"
              badgeText="Rp"
              title="Tagihan & Simpanan"
              description="Cek tagihan simpanan wajib/pokok dan saldo simpanan sukarela."
            />
          </div>
        </Card>

        {/* Panel Samping: Afiliasi Koperasi */}
        <Card className="lg:col-span-4 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div>
              <h3 className="text-[16px] font-bold tracking-[-0.015em] text-[#0B1120]">
                Afiliasi Koperasi
              </h3>
              <p className="mt-0.5 text-[12px] text-slate-500">
                Informasi penempatan anggota
              </p>
            </div>

            <div className="space-y-3">
              <InfoRow
                label="Unit Kerja"
                value={keanggotaan?.unit_kerja ?? "Belum tersedia"}
              />
              <InfoRow
                label="Tanggal Masuk"
                value={keanggotaan?.tanggal_masuk ?? "Belum tersedia"}
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-[12px]">
            <span className="inline-flex items-center gap-1.5 text-slate-500">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  anggotaAktif ? "bg-blue-500" : "bg-amber-500"
                }`}
              />
              {statusKeanggotaan
                ? `Status: ${statusKeanggotaan}`
                : "Menunggu identitas anggota"}
            </span>
            <Link
              href="/dashboard?umum=1"
              className="inline-flex items-center gap-1 font-semibold text-[#0B1120] hover:text-blue-600 transition-colors"
            >
              <span>Lihat Dashboard Umum</span>
              <IconChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </Card>
      </section>
    </div>
  );
}
