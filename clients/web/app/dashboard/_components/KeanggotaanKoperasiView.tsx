"use client";

import { useEffect, useState } from "react";
import { DUMMY_KEANGGOTAAN_KOPERASI } from "@/lib/dummy-koperasi";
import {
  fetchProfilKoperasi,
  fetchMeAnggota,
  fetchJabatanAnggotaAktif,
} from "@/lib/koperasi";
import type { MeResponseData } from "@/types/auth";
import type {
  KoperasiPublicData,
  MeAnggotaData,
  JabatanAnggotaItem,
} from "@/types/koperasi";
import PengunduranDiriSection from "./PengunduranDiriSection";

interface KeanggotaanKoperasiViewProps {
  user: MeResponseData | null;
}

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

export default function KeanggotaanKoperasiView({
  user,
}: KeanggotaanKoperasiViewProps) {
  const [koperasi, setKoperasi] = useState<KoperasiPublicData | null>(null);
  const [keanggotaan, setKeanggotaan] = useState<MeAnggotaData | null>(null);
  const [jabatanList, setJabatanList] = useState<JabatanAnggotaItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    async function loadData() {
      setLoading(true);
      const token =
        typeof window !== "undefined"
          ? localStorage.getItem("access_token")
          : null;

      try {
        const [kopRes, anggRes, jabRes] = await Promise.allSettled([
          fetchProfilKoperasi(),
          token ? fetchMeAnggota(token) : Promise.resolve(null),
          fetchJabatanAnggotaAktif(),
        ]);

        if (!isMounted) return;

        if (kopRes.status === "fulfilled" && kopRes.value) {
          setKoperasi(kopRes.value);
        }
        if (anggRes.status === "fulfilled" && anggRes.value) {
          setKeanggotaan(anggRes.value);
        }
        if (jabRes.status === "fulfilled" && jabRes.value) {
          setJabatanList(jabRes.value);
        }
      } catch (err) {
        console.error("Gagal memuat data keanggotaan/koperasi:", err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadData();

    return () => {
      isMounted = false;
    };
  }, []);

  // Resolusi data koperasi
  const namaKoperasi =
    koperasi?.nama_koperasi ??
    DUMMY_KEANGGOTAAN_KOPERASI.koperasi.nama_koperasi;
  const noBadanHukum =
    koperasi?.no_badan_hukum ??
    DUMMY_KEANGGOTAAN_KOPERASI.koperasi.no_badan_hukum;
  const nomorIndukKoperasi =
    koperasi?.nomor_induk_koperasi ??
    DUMMY_KEANGGOTAAN_KOPERASI.koperasi.nomor_induk_koperasi;
  const tanggalPendirian = koperasi?.tanggal_pendirian
    ? formatTanggalIndo(koperasi.tanggal_pendirian)
    : DUMMY_KEANGGOTAAN_KOPERASI.koperasi.tanggal_pendirian;
  const bentukKoperasi =
    koperasi?.bentuk ?? DUMMY_KEANGGOTAAN_KOPERASI.koperasi.bentuk;
  const jenisKoperasi = koperasi?.jenis ?? "Serba Usaha";
  const statusKoperasi =
    koperasi?.status ?? DUMMY_KEANGGOTAAN_KOPERASI.koperasi.status;
  const noTelponKoperasi =
    koperasi?.nomor_telpon ?? DUMMY_KEANGGOTAAN_KOPERASI.koperasi.nomor_telpon;
  const emailKoperasi =
    koperasi?.email ?? DUMMY_KEANGGOTAAN_KOPERASI.koperasi.email;

  const alamatKantor = koperasi
    ? [
        koperasi.rt_rw ? `RT/RW ${koperasi.rt_rw}` : "",
        koperasi.desa ? `Desa/Kel. ${koperasi.desa}` : "",
        koperasi.kecamatan ? `Kec. ${koperasi.kecamatan}` : "",
        koperasi.kota || "",
      ]
        .filter(Boolean)
        .join(", ")
    : DUMMY_KEANGGOTAAN_KOPERASI.koperasi.alamat_lengkap;

  // Resolusi data keanggotaan user
  const namaAnggota =
    user?.nama ??
    (user?.individu
      ? `${user.individu.nama_depan} ${user.individu.nama_belakang || ""}`.trim()
      : "Anggota Koperasi");

  const noAnggota =
    keanggotaan?.no_anggota ??
    (user?.id_user
      ? `ANG-${user.id_user.toString().padStart(4, "0")}`
      : DUMMY_KEANGGOTAAN_KOPERASI.keanggotaan.no_anggota);

  const statusKeanggotaan =
    keanggotaan?.status_keanggotaan ??
    (user?.is_anggota
      ? "Aktif"
      : DUMMY_KEANGGOTAAN_KOPERASI.keanggotaan.status_keanggotaan);

  const jenisAnggota =
    keanggotaan?.nama_jenis ??
    (user?.is_anggota
      ? "Anggota Penuh (Primer)"
      : DUMMY_KEANGGOTAAN_KOPERASI.keanggotaan.jenis_anggota);

  const tanggalMasuk = keanggotaan?.tanggal_masuk
    ? formatTanggalIndo(keanggotaan.tanggal_masuk)
    : DUMMY_KEANGGOTAAN_KOPERASI.keanggotaan.tanggal_masuk;

  const unitKerja =
    keanggotaan?.unit_kerja ??
    (koperasi?.kota
      ? `Kantor ${koperasi.kota}`
      : DUMMY_KEANGGOTAAN_KOPERASI.keanggotaan.unit_kerja);

  // Filter susunan pengurus & pengawas dari API jika ada, fallback ke dummy jika belum di-assign di DB
  const apiPengurus = jabatanList.filter(
    (j) => !j.nama_jabatan.toLowerCase().includes("pengawas"),
  );
  const apiPengawas = jabatanList.filter((j) =>
    j.nama_jabatan.toLowerCase().includes("pengawas"),
  );

  const listPengurus =
    apiPengurus.length > 0
      ? apiPengurus.map((j) => ({
          nama: j.nama_lengkap,
          jabatan: j.nama_jabatan,
          periode: `${formatTanggalIndo(j.periode_mulai)} - ${
            j.periode_selesai
              ? formatTanggalIndo(j.periode_selesai)
              : "Sekarang"
          }`,
        }))
      : DUMMY_KEANGGOTAAN_KOPERASI.pengurus;

  const listPengawas =
    apiPengawas.length > 0
      ? apiPengawas.map((j) => ({
          nama: j.nama_lengkap,
          jabatan: j.nama_jabatan,
          periode: `${formatTanggalIndo(j.periode_mulai)} - ${
            j.periode_selesai
              ? formatTanggalIndo(j.periode_selesai)
              : "Sekarang"
          }`,
        }))
      : DUMMY_KEANGGOTAAN_KOPERASI.pengawas;

  return (
    <div className="space-y-6">
      {/* Header Informasi & Status Sinkronisasi */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white p-5 rounded-xl border border-slate-200/90 shadow-xs">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 mb-1.5">
            Afiliasi Koperasi Terdaftar
          </div>
          <h2 className="text-lg font-semibold text-slate-900">
            Informasi Keanggotaan & Koperasi
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Data keanggotaan Anda dan rincian profil koperasi tempat Anda
            terdaftar.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {koperasi ? (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200/80 text-[11px] text-emerald-800">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="font-medium">
                Data Koperasi Resmi Terverifikasi
              </span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200/80 text-[11px] text-amber-800">
              <span>ℹ</span>
              <span className="font-medium">
                {loading
                  ? "Memuat Data Koperasi..."
                  : "Data Simulasi (Dummy Data)"}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* 1. KTA DIGITAL (Kartu Tanda Anggota) */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-950 p-6 sm:p-8 text-white shadow-md border border-slate-700/60">
        <div className="absolute -right-12 -top-12 h-56 w-56 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
        <div className="absolute -left-12 -bottom-12 h-56 w-56 rounded-full bg-blue-500/10 blur-3xl pointer-events-none" />

        <div className="relative z-10 space-y-6">
          {/* Top Bar KTA */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-700/60">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-white text-slate-900 flex items-center justify-center font-bold text-sm shadow-xs">
                KP
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-slate-400 font-medium">
                  Kartu Tanda Anggota (KTA) Digital
                </p>
                <h3 className="text-sm sm:text-base font-semibold tracking-tight text-white">
                  {namaKoperasi}
                </h3>
              </div>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-3 py-1 text-xs font-semibold text-emerald-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                Status: {statusKeanggotaan}
              </span>
              {keanggotaan?.status_ratifikasi && (
                <span className="rounded-full bg-slate-700/80 px-2.5 py-1 text-[11px] font-medium text-slate-300 border border-slate-600/60">
                  Ratifikasi: {keanggotaan.status_ratifikasi}
                </span>
              )}
            </div>
          </div>

          {/* Body KTA: Nomor Anggota & Nama */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-400 font-medium">
                Nomor Anggota
              </p>
              <p className="text-lg sm:text-xl font-mono font-bold tracking-widest text-slate-100 mt-0.5">
                {noAnggota}
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-400 font-medium">
                Nama Pemegang Kartu
              </p>
              <p className="text-base sm:text-lg font-semibold text-slate-100 mt-0.5">
                {namaAnggota}
              </p>
            </div>
          </div>

          {/* Footer KTA */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-700/60 text-xs">
            <div>
              <p className="text-[10px] text-slate-400 font-medium">
                Jenis Keanggotaan
              </p>
              <p className="font-medium text-slate-200 mt-0.5">
                {jenisAnggota}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-slate-400 font-medium">
                Tanggal Bergabung
              </p>
              <p className="font-medium text-slate-200 mt-0.5">
                {tanggalMasuk}
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <p className="text-[10px] text-slate-400 font-medium">
                Unit Kerja
              </p>
              <p className="font-medium text-slate-200 mt-0.5">{unitKerja}</p>
            </div>
          </div>
        </div>
      </section>

      {/* 2. RINGKASAN METRIK KOPERASI (4 Kolom) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
          <p className="text-xs font-medium text-slate-500">
            Status Keanggotaan
          </p>
          <p className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            {statusKeanggotaan}
          </p>
          <p className="text-[11px] text-slate-400">
            {keanggotaan?.status_ratifikasi
              ? `Status ratifikasi: ${keanggotaan.status_ratifikasi}`
              : "Terdaftar di buku anggota"}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
          <p className="text-xs font-medium text-slate-500">
            Bentuk & Jenis Koperasi
          </p>
          <p className="text-base font-semibold text-slate-900">
            {bentukKoperasi} ({jenisKoperasi})
          </p>
          <p className="text-[11px] text-slate-400">Klasifikasi badan hukum</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
          <p className="text-xs font-medium text-slate-500">
            Nomor Induk Koperasi
          </p>
          <p
            className="text-base font-semibold text-slate-900 font-mono truncate"
            title={nomorIndukKoperasi}
          >
            {nomorIndukKoperasi}
          </p>
          <p className="text-[11px] text-slate-400">Tercatat di Kemenkop UKM</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
          <p className="text-xs font-medium text-slate-500">
            Status Operasional
          </p>
          <p className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            {statusKoperasi}
          </p>
          <p className="text-[11px] text-slate-400">
            Koperasi beroperasi resmi
          </p>
        </div>
      </section>

      {/* 3. SUSUNAN PENGURUS & PENGAWAS (2 Kolom) */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Dewan Pengurus */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
          <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Dewan Pengurus Koperasi
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Pengelola operasional dan manajemen koperasi
              </p>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-medium text-slate-600">
              {apiPengurus.length > 0 ? "Data Resmi Aktif" : "Periode Berjalan"}
            </span>
          </div>

          <div className="space-y-3">
            {listPengurus.map((p, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between p-3 rounded-lg bg-slate-50/70 border border-slate-200/80"
              >
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-full bg-slate-900 text-white flex items-center justify-center font-semibold text-xs shrink-0">
                    {p.nama
                      .replace(
                        /^Drs\.\s*|H\.\s*|Ir\.\s*|Prof\.\s*|Dr\.\s*/g,
                        "",
                      )
                      .split(" ")
                      .map((n) => n[0])
                      .slice(0, 2)
                      .join("")}
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-900">
                      {p.nama}
                    </p>
                    <p className="text-[11px] text-slate-500">{p.jabatan}</p>
                  </div>
                </div>
                <span className="text-[10px] font-mono text-slate-400">
                  {p.periode}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Dewan Pengawas */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
          <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Dewan Pengawas Koperasi
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Pengawas tata kelola dan kepatuhan organisasi
              </p>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-medium text-slate-600">
              {apiPengawas.length > 0 ? "Data Resmi Aktif" : "Periode Berjalan"}
            </span>
          </div>

          <div className="space-y-3">
            {listPengawas.map((p, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between p-3 rounded-lg bg-slate-50/70 border border-slate-200/80"
              >
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-full bg-slate-800 text-slate-200 flex items-center justify-center font-semibold text-xs shrink-0">
                    {p.nama
                      .replace(
                        /^Drs\.\s*|H\.\s*|Ir\.\s*|Prof\.\s*|Dr\.\s*/g,
                        "",
                      )
                      .split(" ")
                      .map((n) => n[0])
                      .slice(0, 2)
                      .join("")}
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-900">
                      {p.nama}
                    </p>
                    <p className="text-[11px] text-slate-500">{p.jabatan}</p>
                  </div>
                </div>
                <span className="text-[10px] font-mono text-slate-400">
                  {p.periode}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. INFORMASI LEGALITAS & KONTAK RESMI */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div className="border-b border-slate-100 pb-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Informasi Legalitas & Kontak Resmi Koperasi
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Data registrasi kementerian dan alamat kantor pusat
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          <div className="p-3.5 rounded-lg bg-slate-50/70 border border-slate-200/80">
            <p className="text-[11px] font-medium text-slate-500">
              Nomor Badan Hukum
            </p>
            <p className="text-xs font-semibold text-slate-900 mt-0.5 font-mono">
              {noBadanHukum}
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50/70 border border-slate-200/80">
            <p className="text-[11px] font-medium text-slate-500">
              Nomor Induk Koperasi (NIK)
            </p>
            <p className="text-xs font-semibold text-slate-900 mt-0.5 font-mono">
              {nomorIndukKoperasi}
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50/70 border border-slate-200/80">
            <p className="text-[11px] font-medium text-slate-500">
              Nomor Pokok Wajib Pajak (NPWP)
            </p>
            <p className="text-xs font-semibold text-slate-900 mt-0.5 font-mono">
              {DUMMY_KEANGGOTAAN_KOPERASI.koperasi.npwp}
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50/70 border border-slate-200/80">
            <p className="text-[11px] font-medium text-slate-500">
              Tanggal Pendirian
            </p>
            <p className="text-xs font-semibold text-slate-900 mt-0.5">
              {tanggalPendirian}
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50/70 border border-slate-200/80 sm:col-span-2">
            <p className="text-[11px] font-medium text-slate-500">
              Alamat Kantor Pusat
            </p>
            <p className="text-xs font-semibold text-slate-900 mt-0.5">
              {alamatKantor}
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50/70 border border-slate-200/80">
            <p className="text-[11px] font-medium text-slate-500">
              Telepon Resmi
            </p>
            <p className="text-xs font-semibold text-slate-900 mt-0.5 font-mono">
              {noTelponKoperasi}
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50/70 border border-slate-200/80 sm:col-span-2">
            <p className="text-[11px] font-medium text-slate-500">
              Email Sekretariat
            </p>
            <p className="text-xs font-semibold text-slate-900 mt-0.5">
              {emailKoperasi}
            </p>
          </div>
        </div>
      </section>

      {/* 5. PENGUNDURAN DIRI / KELUAR DARI KOPERASI */}
      <PengunduranDiriSection
        idUser={user?.id_user ?? null}
        idKoperasi={
          koperasi?.id_koperasi ??
          user?.id_koperasi ??
          DUMMY_KEANGGOTAAN_KOPERASI.koperasi.id_koperasi
        }
        idAnggota={keanggotaan?.id_anggota ?? user?.id_anggota ?? 1}
        noAnggota={noAnggota}
        namaAnggota={namaAnggota}
        nikMasked={user?.individu?.nik ?? null}
        jenisAnggota={jenisAnggota}
        unitKerja={unitKerja}
        tanggalMasuk={tanggalMasuk}
        statusKeanggotaan={statusKeanggotaan}
        jabatanAktif={(user?.jabatan ?? [])
          .filter((j) => !j.status || j.status === "Aktif")
          .map((j) => j.nama_jabatan)}
      />
    </div>
  );
}
