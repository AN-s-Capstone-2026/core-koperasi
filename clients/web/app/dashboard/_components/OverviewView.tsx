"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { MeResponseData } from "@/types/auth";
import type { PendaftaranAnggotaItem } from "@/types/pendaftaran";
import type { DokumenItem } from "@/types/dokumen";
import { fetchRiwayatPendaftaranSaya } from "@/lib/pendaftaran";
import { fetchDaftarDokumen } from "@/lib/dokumen";

interface OverviewViewProps {
  user: MeResponseData | null;
}

export default function OverviewView({ user }: OverviewViewProps) {
  const [pendaftaranAktif, setPendaftaranAktif] = useState<PendaftaranAnggotaItem | null>(null);
  const [dokumenList, setDokumenList] = useState<DokumenItem[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : null;

  useEffect(() => {
    if (!token) {
      setLoadingData(false);
      return;
    }

    let active = true;

    Promise.all([
      fetchRiwayatPendaftaranSaya(token),
      fetchDaftarDokumen(token, { status_aktif: true }),
    ])
      .then(([resPendaftaran, resDokumen]) => {
        if (!active) return;
        if (resPendaftaran.success && resPendaftaran.data && resPendaftaran.data.length > 0) {
          setPendaftaranAktif(resPendaftaran.data[0]);
        }
        if (resDokumen.success && resDokumen.data) {
          setDokumenList(resDokumen.data);
        }
      })
      .catch((err) => {
        console.error("Gagal memuat status pendaftaran/dokumen di overview", err);
      })
      .finally(() => {
        if (active) setLoadingData(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  const ktpDiterima = dokumenList.some((d) => d.jenis === "KTP" && d.status === "Diterima");
  const kkDiterima = dokumenList.some((d) => d.jenis === "KK" && d.status === "Diterima");
  const dokumenWajibLengkap = ktpDiterima && kkDiterima;

  const profilLengkap = Boolean(
    user?.individu &&
      user.individu.nik &&
      user.individu.nama_depan &&
      user.individu.tempat_lahir &&
      user.individu.tanggal_lahir,
  );

  return (
    <div className="space-y-6">
      {/* Welcome Banner User Umum */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-700">
            <span>
              {user?.individu
                ? "✓ Akun User & Data Individu Terdaftar"
                : "✓ Akun Pengguna Terdaftar"}
            </span>
          </div>
          <h2 className="text-lg font-semibold text-slate-900">
            Selamat Datang di Portal Pengguna Core Koperasi
          </h2>
          <p className="text-xs text-slate-500 max-w-2xl leading-relaxed">
            Ikuti alur onboarding keanggotaan: lengkapi Data Individu, unggah dokumen wajib KTP &amp; KK untuk diverifikasi pengurus, kemudian ajukan permohonan keanggotaan.
          </p>
        </div>
        <div className="shrink-0 flex items-center gap-2.5">
          {!profilLengkap ? (
            <Link
              href="/dashboard/individu?from=umum"
              className="inline-flex items-center rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800 transition"
            >
              Lengkapi Data Individu
            </Link>
          ) : !dokumenWajibLengkap ? (
            <Link
              href="/dashboard/dokumen"
              className="inline-flex items-center rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800 transition"
            >
              Unggah Dokumen Wajib
            </Link>
          ) : (
            <Link
              href="/dashboard/pendaftaran"
              className="inline-flex items-center rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800 transition"
            >
              {pendaftaranAktif ? "Cek Status Pendaftaran" : "Ajukan Jadi Anggota"}
            </Link>
          )}
        </div>
      </section>

      {/* Summary Cards (4 Kolom) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: "Status Akun User",
            value: user?.email_terverifikasi ? "Terverifikasi" : "Terdaftar",
            note: user?.email_terverifikasi
              ? `Akun ${user.status}`
              : "Menunggu verifikasi email",
          },
          {
            label: "Profil Kependudukan",
            value: profilLengkap ? "Lengkap" : "Belum Lengkap",
            note: profilLengkap
              ? "Data kependudukan terdaftar"
              : "NIK & biodata belum lengkap",
          },
          {
            label: "Dokumen Wajib (KTP & KK)",
            value: dokumenWajibLengkap
              ? "Diterima"
              : dokumenList.length > 0
              ? "Menunggu Review"
              : "Belum Lengkap",
            note: dokumenWajibLengkap
              ? "KTP dan KK telah disahkan"
              : "Syarat pengajuan anggota",
          },
          {
            label: "Status Pendaftaran",
            value: pendaftaranAktif ? pendaftaranAktif.status : "Belum Mendaftar",
            note: pendaftaranAktif
              ? pendaftaranAktif.no_pendaftaran
              : "Siap mengajukan permohonan",
          },
        ].map((card, idx) => (
          <div
            key={idx}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2"
          >
            <p className="text-xs font-medium text-slate-500">{card.label}</p>
            <p className="text-base font-semibold text-slate-900">
              {card.value}
            </p>
            <p className="text-[11px] text-slate-400">{card.note}</p>
          </div>
        ))}
      </section>

      {/* Main Grid Area Umum & Checklist Onboarding (2 Kolom) */}
      <section className="grid lg:grid-cols-12 gap-6">
        {/* Area Informasi Keanggotaan & Status Pengajuan Aktif */}
        <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between gap-6">
          <div className="border-b border-slate-100 pb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Tahapan Keanggotaan Koperasi
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Pemantauan proses pendaftaran Anda dari awal hingga disahkan
              </p>
            </div>
            <span className="rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
              {pendaftaranAktif ? `Status: ${pendaftaranAktif.status}` : "Akun Umum"}
            </span>
          </div>

          {pendaftaranAktif ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-6 space-y-4 my-auto">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="space-y-1">
                  <span className="text-[11px] font-mono text-slate-500">
                    {pendaftaranAktif.no_pendaftaran}
                  </span>
                  <h4 className="text-base font-semibold text-slate-900">
                    Pengajuan Keanggotaan: {pendaftaranAktif.nama_jenis}
                  </h4>
                  <p className="text-xs text-slate-600">
                    Status saat ini:{" "}
                    <strong className="text-slate-900">{pendaftaranAktif.status}</strong>
                  </p>
                </div>
                <div className="shrink-0">
                  <Link
                    href="/dashboard/pendaftaran"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 transition"
                  >
                    <span>Buka Rincian Pengajuan</span>
                    <span>→</span>
                  </Link>
                </div>
              </div>

              <p className="text-xs text-slate-500 leading-relaxed pt-2 border-t border-slate-200/80">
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
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-6 text-center space-y-3 my-auto">
              <p className="text-xs sm:text-sm font-semibold text-slate-800">
                Langkah Anda Untuk Menjadi Anggota Koperasi
              </p>
              <p className="text-xs text-slate-500 max-w-lg mx-auto leading-relaxed">
                Untuk mengajukan keanggotaan resmi, pastikan <strong>Data Individu</strong> terisi lengkap dan unggah dokumen <strong>KTP &amp; KK</strong> di menu dokumen. Setelah dokumen disetujui, Anda dapat mengirimkan formulir pendaftaran.
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
                <Link
                  href="/dashboard/data-individu"
                  className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
                >
                  1. Cek Data Individu
                </Link>
                <Link
                  href="/dashboard/dokumen"
                  className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
                >
                  2. Unggah Dokumen KTP &amp; KK
                </Link>
                <Link
                  href="/dashboard/pendaftaran"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 transition"
                >
                  <span>3. Ajukan Pendaftaran</span>
                  <span>→</span>
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* Panel Samping: Tahapan / Checklist Onboarding 5 Langkah */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Alur Menjadi Anggota
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              5 tahapan menuju keanggotaan resmi
            </p>
          </div>

          <ol className="space-y-2.5 text-xs">
            {/* Langkah 1: Registrasi Akun User */}
            <li className="flex items-start gap-3 p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200/70">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                ✓
              </span>
              <div>
                <p className="font-semibold text-slate-900">
                  1. Registrasi Akun User
                </p>
                <p className="text-slate-500 mt-0.5">
                  Akun portal berhasil dibuat.
                </p>
              </div>
            </li>

            {/* Langkah 2: Lengkapi Data Individu */}
            <li
              className={`flex items-start gap-3 p-2.5 rounded-lg border transition ${
                profilLengkap
                  ? "bg-emerald-50/70 border-emerald-200/70"
                  : "bg-slate-50 border-slate-200/80"
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                  profilLengkap ? "bg-emerald-600 text-white" : "bg-slate-900 text-white"
                }`}
              >
                {profilLengkap ? "✓" : "2"}
              </span>
              <div>
                <p className="font-semibold text-slate-900">
                  2. Isi Data Individu
                </p>
                <p className="text-slate-500 mt-0.5">
                  {profilLengkap
                    ? "NIK & alamat kependudukan terdaftar."
                    : "Lengkapi NIK, alamat, dan nomor kontak."}
                </p>
              </div>
            </li>

            {/* Langkah 3: Unggah Dokumen Wajib KTP & KK */}
            <li
              className={`flex items-start gap-3 p-2.5 rounded-lg border transition ${
                dokumenWajibLengkap
                  ? "bg-emerald-50/70 border-emerald-200/70"
                  : dokumenList.length > 0
                  ? "bg-amber-50/60 border-amber-200"
                  : "bg-slate-50 border-slate-200/80"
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
                <p className="font-semibold text-slate-900">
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

            {/* Langkah 4: Ajukan Pendaftaran Anggota */}
            <li
              className={`flex items-start gap-3 p-2.5 rounded-lg border transition ${
                pendaftaranAktif && pendaftaranAktif.status !== "Draft"
                  ? "bg-emerald-50/70 border-emerald-200/70"
                  : pendaftaranAktif?.status === "Draft"
                  ? "bg-blue-50/60 border-blue-200"
                  : "bg-slate-50 border-slate-200/80"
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
                <p className="font-semibold text-slate-900">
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

            {/* Langkah 5: Persetujuan Pengurus */}
            <li
              className={`flex items-start gap-3 p-2.5 rounded-lg border transition ${
                pendaftaranAktif?.status === "Approved"
                  ? "bg-emerald-50/70 border-emerald-200/70"
                  : "bg-slate-50 border-slate-200/80"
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
                <p className="font-semibold text-slate-900">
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
        </div>
      </section>
    </div>
  );
}
