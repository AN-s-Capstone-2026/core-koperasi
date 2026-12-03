"use client";

import { useEffect, useState } from "react";
import {
  Badge,
  ButtonLink,
  Card,
  IconFileCheck,
  IconIdCard,
  IconShieldCheck,
  IconUserCheck,
  StatCard,
} from "@/components/ui";
import type { MeResponseData } from "@/types/auth";
import type { PendaftaranAnggotaItem } from "@/types/pendaftaran";
import type { DokumenItem } from "@/types/dokumen";
import { fetchRiwayatPendaftaranSaya } from "@/lib/pendaftaran";
import { fetchDaftarDokumen } from "@/lib/dokumen";

interface OverviewViewProps {
  user: MeResponseData | null;
}

export default function OverviewView({ user }: OverviewViewProps) {
  const [pendaftaranAktif, setPendaftaranAktif] =
    useState<PendaftaranAnggotaItem | null>(null);
  const [dokumenList, setDokumenList] = useState<DokumenItem[]>([]);
  const token =
    typeof window !== "undefined" ? localStorage.getItem("access_token") : null;
  const [loadingData, setLoadingData] = useState<boolean>(() => Boolean(token));

  useEffect(() => {
    if (!token) {
      return;
    }

    let active = true;

    Promise.all([
      fetchRiwayatPendaftaranSaya(token),
      fetchDaftarDokumen(token, { status_aktif: true }),
    ])
      .then(([resPendaftaran, resDokumen]) => {
        if (!active) return;
        if (
          resPendaftaran.success &&
          resPendaftaran.data &&
          resPendaftaran.data.length > 0
        ) {
          setPendaftaranAktif(resPendaftaran.data[0]);
        }
        if (resDokumen.success && resDokumen.data) {
          setDokumenList(resDokumen.data);
        }
      })
      .catch((err) => {
        console.error(
          "Gagal memuat status pendaftaran/dokumen di overview",
          err,
        );
      })
      .finally(() => {
        if (active) setLoadingData(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  const ktpDiterima = dokumenList.some(
    (d) => d.jenis === "KTP" && d.status === "Diterima",
  );
  const kkDiterima = dokumenList.some(
    (d) => d.jenis === "KK" && d.status === "Diterima",
  );
  const dokumenWajibLengkap = ktpDiterima && kkDiterima;

  const profilLengkap = Boolean(
    user?.individu &&
      user.individu.nik &&
      user.individu.nama_depan &&
      user.individu.tempat_lahir &&
      user.individu.tanggal_lahir,
  );

  void loadingData;

  return (
    <div className="space-y-6">
      {(user?.is_pengurus || user?.is_anggota || pendaftaranAktif?.status === "Approved") && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-emerald-900">
              {user?.is_pengurus
                ? "Anda Terdaftar sebagai Pengurus & Anggota Koperasi"
                : "Selamat! Keanggotaan Koperasi Anda Telah Diterima"}
            </p>
            <p className="text-xs text-emerald-800/90 leading-relaxed">
              Anda sedang melihat tampilan Portal Pengguna Umum. Gunakan tombol
              di samping atau menu Peran Aktif di sidebar untuk kembali ke
              dashboard peran Anda.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {(user?.is_anggota || pendaftaranAktif?.status === "Approved") && (
              <ButtonLink href="/dashboard/anggota" variant="secondary" size="sm">
                Dashboard Anggota →
              </ButtonLink>
            )}
            {user?.is_pengurus && (
              <ButtonLink href="/dashboard/pengurus" variant="primary" size="sm">
                Dashboard Pengurus →
              </ButtonLink>
            )}
          </div>
        </div>
      )}

      {/* 1. Welcome Banner User Umum */}
      <Card className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5 sm:p-7">
        <div className="space-y-2.5">
          <Badge variant="success" dot>
            {user?.individu
              ? "✓ Akun User & Data Individu Terdaftar"
              : "✓ Akun Pengguna Terdaftar"}
          </Badge>
          <h2 className="text-[20px] sm:text-[22px] font-extrabold tracking-[-0.02em] text-[#0B1120] leading-tight">
            Selamat Datang di Portal Pengguna Core Koperasi
          </h2>
          <p className="text-[13px] text-slate-500 max-w-2xl leading-relaxed">
            Ikuti alur onboarding keanggotaan: lengkapi Data Individu, unggah
            dokumen wajib KTP &amp; KK untuk diverifikasi pengurus, kemudian
            ajukan permohonan keanggotaan.
          </p>
        </div>
        <div className="shrink-0">
          {!profilLengkap ? (
            <ButtonLink
              href="/dashboard/individu?from=umum"
              variant="primary"
              size="lg"
              leftIcon={<IconIdCard className="h-4 w-4" />}
            >
              Lengkapi Data Individu
            </ButtonLink>
          ) : !dokumenWajibLengkap ? (
            <ButtonLink
              href="/dashboard/dokumen"
              variant="primary"
              size="lg"
              leftIcon={<IconFileCheck className="h-4 w-4" />}
            >
              Unggah Dokumen Wajib
            </ButtonLink>
          ) : (
            <ButtonLink
              href="/dashboard/pendaftaran"
              variant="primary"
              size="lg"
              leftIcon={<IconUserCheck className="h-4 w-4" />}
            >
              {pendaftaranAktif
                ? "Cek Status Pendaftaran"
                : "Ajukan Jadi Anggota"}
            </ButtonLink>
          )}
        </div>
      </Card>

      {/* 2. Summary Cards (4 Kolom) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Status Akun User"
          value={user?.email_terverifikasi ? "Terverifikasi" : "Terdaftar"}
          caption={
            user?.email_terverifikasi
              ? `Akun ${user.status}`
              : "Menunggu verifikasi email"
          }
          icon={<IconShieldCheck className="h-4 w-4" />}
          statusDot={user?.email_terverifikasi ? "success" : "warning"}
        />

        <StatCard
          label="Profil Kependudukan"
          value={profilLengkap ? "Lengkap" : "Belum Lengkap"}
          caption={
            profilLengkap
              ? "Data kependudukan terdaftar"
              : "NIK & biodata belum lengkap"
          }
          icon={<IconIdCard className="h-4 w-4" />}
          statusDot={profilLengkap ? "success" : null}
        />

        <StatCard
          label="Dokumen Wajib (KTP & KK)"
          value={
            dokumenWajibLengkap
              ? "Diterima"
              : dokumenList.length > 0
              ? "Menunggu Review"
              : "Belum Lengkap"
          }
          caption={
            dokumenWajibLengkap
              ? "KTP dan KK telah disahkan"
              : "Syarat pengajuan anggota"
          }
          icon={<IconFileCheck className="h-4 w-4" />}
          valueTone={
            dokumenWajibLengkap
              ? "success"
              : dokumenList.length > 0
              ? "warning"
              : "default"
          }
        />

        <StatCard
          label="Status Pendaftaran"
          value={pendaftaranAktif ? pendaftaranAktif.status : "Belum Mendaftar"}
          caption={
            pendaftaranAktif
              ? pendaftaranAktif.no_pendaftaran
              : "Siap mengajukan permohonan"
          }
          icon={<IconUserCheck className="h-4 w-4" />}
        />
      </section>

      {/* 3. Main Grid Area Umum & Checklist Onboarding (2 Kolom) */}
      <section className="grid lg:grid-cols-12 gap-6">
        {/* Area Informasi Keanggotaan & Status Pengajuan Aktif */}
        <Card className="lg:col-span-8 flex flex-col justify-between gap-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-[16px] font-bold tracking-[-0.015em] text-[#0B1120]">
                Tahapan Keanggotaan Koperasi
              </h3>
              <p className="mt-0.5 text-[12px] text-slate-500">
                Pemantauan proses pendaftaran Anda dari awal hingga disahkan
              </p>
            </div>
            <Badge
              variant="info"
              className="uppercase tracking-[0.08em] text-[10px]"
            >
              {pendaftaranAktif
                ? `Status: ${pendaftaranAktif.status}`
                : "Akun Umum"}
            </Badge>
          </div>

          {pendaftaranAktif ? (
            <div className="rounded-[16px] border border-blue-100/80 bg-[#F4F7FF] p-6 space-y-4 my-auto">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="space-y-1">
                  <span className="text-[11px] font-mono font-semibold text-slate-500">
                    {pendaftaranAktif.no_pendaftaran}
                  </span>
                  <h4 className="text-[16px] font-bold text-[#0B1120]">
                    Pengajuan Keanggotaan: {pendaftaranAktif.nama_jenis}
                  </h4>
                  <p className="text-xs text-slate-600">
                    Status saat ini:{" "}
                    <strong className="text-[#0B1120]">
                      {pendaftaranAktif.status}
                    </strong>
                  </p>
                </div>
                <div className="shrink-0">
                  <ButtonLink
                    href="/dashboard/pendaftaran"
                    variant="primary"
                    size="md"
                  >
                    Buka Rincian Pengajuan →
                  </ButtonLink>
                </div>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed pt-3 border-t border-blue-100">
                {pendaftaranAktif.status === "Draft"
                  ? "Formulir pendaftaran masih berupa Draft. Buka menu Pendaftaran Anggota untuk mengirimkan permohonan ke pengurus."
                  : pendaftaranAktif.status === "Submitted"
                  ? "Pengajuan Anda telah berhasil dikirim dan masuk dalam antrean pemeriksaan tim verifikator."
                  : pendaftaranAktif.status === "In_Review"
                  ? "Pengurus sedang memeriksa berkas dan keabsahan data keanggotaan Anda."
                  : pendaftaranAktif.status === "Approved"
                  ? "Pendaftaran Anda telah disetujui! Anda telah resmi menjadi Anggota Koperasi."
                  : "Silakan periksa detail permohonan untuk informasi lebih lanjut."}
              </p>
            </div>
          ) : (
            <div className="rounded-[16px] border border-blue-100/80 bg-[#F4F7FF] p-6 sm:p-7 text-center space-y-3.5 my-auto">
              <p className="text-[15px] font-bold text-[#0B1120]">
                Langkah Anda Untuk Menjadi Anggota Koperasi
              </p>
              <p className="text-[13px] text-slate-500 max-w-lg mx-auto leading-relaxed">
                Untuk mengajukan keanggotaan resmi, pastikan{" "}
                <strong className="text-[#0B1120]">Data Individu</strong> terisi
                lengkap dan unggah dokumen{" "}
                <strong className="text-[#0B1120]">KTP &amp; KK</strong> di menu
                dokumen. Setelah dokumen disetujui, Anda dapat mengirimkan
                formulir pendaftaran.
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
                <ButtonLink
                  href="/dashboard/data-individu"
                  variant="secondary"
                  size="md"
                >
                  1. Cek Data Individu
                </ButtonLink>
                <ButtonLink
                  href="/dashboard/dokumen"
                  variant="secondary"
                  size="md"
                >
                  2. Unggah Dokumen KTP &amp; KK
                </ButtonLink>
                <ButtonLink
                  href="/dashboard/pendaftaran"
                  variant="primary"
                  size="md"
                >
                  3. Ajukan Pendaftaran →
                </ButtonLink>
              </div>
            </div>
          )}
        </Card>

        {/* Panel Samping: Checklist Onboarding 5 Langkah */}
        <Card className="lg:col-span-4 space-y-4">
          <div>
            <h3 className="text-[16px] font-bold tracking-[-0.015em] text-[#0B1120]">
              Alur Menjadi Anggota
            </h3>
            <p className="text-[12px] text-slate-500 mt-0.5">
              5 tahapan menuju keanggotaan resmi
            </p>
          </div>

          <ol className="space-y-2.5 text-xs">
            {/* Langkah 1 */}
            <li className="flex items-start gap-3 p-3 rounded-[14px] bg-emerald-50/80 border border-emerald-200/70">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                ✓
              </span>
              <div>
                <p className="font-bold text-[#0B1120]">
                  1. Registrasi Akun User
                </p>
                <p className="text-slate-500 mt-0.5">
                  Akun portal berhasil dibuat.
                </p>
              </div>
            </li>

            {/* Langkah 2 */}
            <li
              className={`flex items-start gap-3 p-3 rounded-[14px] border transition ${
                profilLengkap
                  ? "bg-emerald-50/80 border-emerald-200/70"
                  : "bg-[#F4F7FF] border-blue-100/80"
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                  profilLengkap
                    ? "bg-emerald-600 text-white"
                    : "bg-[#0B1120] text-white"
                }`}
              >
                {profilLengkap ? "✓" : "2"}
              </span>
              <div>
                <p className="font-bold text-[#0B1120]">2. Isi Data Individu</p>
                <p className="text-slate-500 mt-0.5">
                  {profilLengkap
                    ? "NIK & alamat kependudukan terdaftar."
                    : "Lengkapi NIK, alamat, dan nomor kontak."}
                </p>
              </div>
            </li>

            {/* Langkah 3 */}
            <li
              className={`flex items-start gap-3 p-3 rounded-[14px] border transition ${
                dokumenWajibLengkap
                  ? "bg-emerald-50/80 border-emerald-200/70"
                  : dokumenList.length > 0
                  ? "bg-amber-50/80 border-amber-200"
                  : "bg-[#F4F7FF] border-blue-100/80"
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                  dokumenWajibLengkap
                    ? "bg-emerald-600 text-white"
                    : dokumenList.length > 0
                    ? "bg-amber-600 text-white"
                    : "bg-slate-200 text-slate-700"
                }`}
              >
                {dokumenWajibLengkap ? "✓" : "3"}
              </span>
              <div>
                <p className="font-bold text-[#0B1120]">
                  3. Unggah Dokumen KTP &amp; KK
                </p>
                <p className="text-slate-500 mt-0.5">
                  {dokumenWajibLengkap
                    ? "KTP dan KK telah diverifikasi pengurus."
                    : dokumenList.length > 0
                    ? "Dokumen terunggah, menunggu persetujuan pengurus."
                    : "Unggah e-KTP dan Kartu Keluarga asli."}
                </p>
              </div>
            </li>

            {/* Langkah 4 */}
            <li
              className={`flex items-start gap-3 p-3 rounded-[14px] border transition ${
                pendaftaranAktif && pendaftaranAktif.status !== "Draft"
                  ? "bg-emerald-50/80 border-emerald-200/70"
                  : pendaftaranAktif?.status === "Draft"
                  ? "bg-blue-50/80 border-blue-200"
                  : "bg-[#F4F7FF] border-blue-100/80"
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                  pendaftaranAktif && pendaftaranAktif.status !== "Draft"
                    ? "bg-emerald-600 text-white"
                    : pendaftaranAktif?.status === "Draft"
                    ? "bg-blue-600 text-white"
                    : "bg-slate-200 text-slate-700"
                }`}
              >
                {pendaftaranAktif && pendaftaranAktif.status !== "Draft"
                  ? "✓"
                  : "4"}
              </span>
              <div>
                <p className="font-bold text-[#0B1120]">
                  4. Ajukan Pendaftaran Anggota
                </p>
                <p className="text-slate-500 mt-0.5">
                  {pendaftaranAktif && pendaftaranAktif.status !== "Draft"
                    ? `Pengajuan terkirim (${pendaftaranAktif.no_pendaftaran}).`
                    : pendaftaranAktif?.status === "Draft"
                    ? "Draft tersimpan, klik kirim pengajuan."
                    : "Pilih jenis anggota dan kirim formulir."}
                </p>
              </div>
            </li>

            {/* Langkah 5 */}
            <li
              className={`flex items-start gap-3 p-3 rounded-[14px] border transition ${
                pendaftaranAktif?.status === "Approved"
                  ? "bg-emerald-50/80 border-emerald-200/70"
                  : "bg-[#F4F7FF] border-blue-100/80"
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                  pendaftaranAktif?.status === "Approved"
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-200 text-slate-700"
                }`}
              >
                {pendaftaranAktif?.status === "Approved" ? "✓" : "5"}
              </span>
              <div>
                <p className="font-bold text-[#0B1120]">
                  5. Verifikasi &amp; Pengesahan
                </p>
                <p className="text-slate-500 mt-0.5">
                  {pendaftaranAktif?.status === "Approved"
                    ? "Resmi disahkan sebagai Anggota Koperasi."
                    : "Pengurus memvalidasi dan mengesahkan keanggotaan."}
                </p>
              </div>
            </li>
          </ol>
        </Card>
      </section>
    </div>
  );
}
