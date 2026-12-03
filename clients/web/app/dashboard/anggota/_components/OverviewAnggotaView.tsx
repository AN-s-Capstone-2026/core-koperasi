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
import { fetchMeAnggota, fetchProfilKoperasi } from "@/lib/koperasi";
import { fetchRiwayatPendaftaranSaya } from "@/lib/pendaftaran";
import {
  fetchDataDashboardAnggota,
  formatRupiah,
} from "@/lib/tagihan-simpanan";
import type { DataDashboardAnggota } from "@/lib/tagihan-simpanan";
import type { MeResponseData } from "@/types/auth";
import type { KoperasiPublicData, MeAnggotaData } from "@/types/koperasi";
import type { PendaftaranAnggotaItem } from "@/types/pendaftaran";

interface OverviewAnggotaViewProps {
  user: MeResponseData | null;
}

export default function OverviewAnggotaView({
  user,
}: OverviewAnggotaViewProps) {
  const [dataDashboard, setDataDashboard] =
    useState<DataDashboardAnggota | null>(null);
  const [meAnggota, setMeAnggota] = useState<MeAnggotaData | null>(null);
  const [profilKoperasi, setProfilKoperasi] =
    useState<KoperasiPublicData | null>(null);
  const [pendaftaranDisetujui, setPendaftaranDisetujui] =
    useState<PendaftaranAnggotaItem | null>(null);
  const [notifDitutup, setNotifDitutup] = useState(false);
  const [loadingDashboard, setLoadingDashboard] = useState(true);

  useEffect(() => {
    let batal = false;

    void (async () => {
      const token = localStorage.getItem("access_token");
      const idKoperasi = user?.id_koperasi;
      const idAnggota = user?.id_anggota;

      if (idAnggota != null) {
        const keyNotif = `notif_anggota_diterima_${idAnggota}`;
        if (localStorage.getItem(keyNotif) === "1" && !batal) {
          setNotifDitutup(true);
        }
      }

      const [hasilDashboard, anggotaData, koperasiData, riwayatPendaftaran] =
        await Promise.all([
          token && idKoperasi != null && idAnggota != null
            ? fetchDataDashboardAnggota(token, idKoperasi, idAnggota)
            : Promise.resolve(null),
          token ? fetchMeAnggota(token) : Promise.resolve(null),
          fetchProfilKoperasi(),
          token ? fetchRiwayatPendaftaranSaya(token) : Promise.resolve(null),
        ]);

      if (!batal) {
        setDataDashboard(hasilDashboard?.success ? hasilDashboard.data : null);
        setMeAnggota(anggotaData);
        setProfilKoperasi(koperasiData);
        if (
          riwayatPendaftaran?.success &&
          Array.isArray(riwayatPendaftaran.data)
        ) {
          const approved = riwayatPendaftaran.data.find(
            (item) => item.status === "Approved",
          );
          setPendaftaranDisetujui(approved ?? null);
        }
        setLoadingDashboard(false);
      }
    })();

    return () => {
      batal = true;
    };
  }, [user?.id_koperasi, user?.id_anggota]);

  const tutupNotifikasiPenerimaan = () => {
    const idTarget = meAnggota?.id_anggota ?? user?.id_anggota;
    if (idTarget != null) {
      localStorage.setItem(`notif_anggota_diterima_${idTarget}`, "1");
    }
    setNotifDitutup(true);
  };

  const namaKoperasi = profilKoperasi?.nama_koperasi ?? "Koperasi";
  const nomorAnggota =
    meAnggota?.no_anggota ??
    dataDashboard?.simpanan_sukarela?.no_anggota ??
    (user?.id_anggota != null
      ? `Anggota #${user.id_anggota}`
      : "Anggota Aktif");
  const statusKeanggotaan =
    meAnggota?.status_keanggotaan ?? (user?.is_anggota ? "Aktif" : "Terdaftar");
  const jenisAnggota =
    meAnggota?.nama_jenis ??
    pendaftaranDisetujui?.nama_jenis ??
    "Anggota Koperasi";
  const unitKerja = meAnggota?.unit_kerja || "Belum ditetapkan";
  const tampilkanNotifDiterima =
    !loadingDashboard &&
    !notifDitutup &&
    (meAnggota !== null || pendaftaranDisetujui !== null);

  const ringkasanTagihan = dataDashboard?.ringkasan;
  const simpananSukarela = dataDashboard?.simpanan_sukarela;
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
    }
    if (simpananSukarela) {
      nilaiSimpanan = formatRupiah(simpananSukarela.saldo_aktif);
      detailSimpanan = `Rekening: ${simpananSukarela.no_anggota}`;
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
                Anda resmi terdaftar sebagai anggota{" "}
                <span className="font-semibold">{namaKoperasi}</span>
                {meAnggota?.no_anggota ? (
                  <>
                    {" "}
                    dengan nomor anggota{" "}
                    <span className="font-mono font-semibold">
                      {meAnggota.no_anggota}
                    </span>
                  </>
                ) : null}
                {pendaftaranDisetujui?.no_pendaftaran ? (
                  <> (No. Pendaftaran {pendaftaranDisetujui.no_pendaftaran})</>
                ) : null}
                . Status keanggotaan:{" "}
                <span className="font-semibold">{statusKeanggotaan}</span>
                {meAnggota?.status_ratifikasi
                  ? ` · Ratifikasi: ${meAnggota.status_ratifikasi}`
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
          <Badge variant="success" dot>
            ✓ {statusKeanggotaan} • {nomorAnggota}
          </Badge>
          <h2 className="text-[20px] sm:text-[22px] font-extrabold tracking-[-0.02em] text-[#0B1120] leading-tight">
            Selamat Datang di Dashboard Anggota Koperasi
          </h2>
          <p className="text-[13px] text-slate-500 max-w-2xl leading-relaxed">
            Pantau informasi keanggotaan Anda di{" "}
            <span className="font-semibold text-[#0B1120]">{namaKoperasi}</span>
            , rincian tagihan simpanan wajib/pokok, serta saldo simpanan
            sukarela Anda.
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
          value={statusKeanggotaan}
          caption={jenisAnggota}
          icon={<IconShieldCheck className="h-4 w-4" />}
          statusDot="success"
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
              <InfoRow label="Nama Koperasi" value={namaKoperasi} />
              <InfoRow label="Unit Kerja" value={unitKerja} />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-[12px]">
            <span className="inline-flex items-center gap-1.5 text-slate-500">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Data Keanggotaan Resmi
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
