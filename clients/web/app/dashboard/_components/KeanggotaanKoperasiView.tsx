"use client";

import { useCallback, useEffect, useState } from "react";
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
  const [reloadKey, setReloadKey] = useState(0);

  const muatUlang = useCallback(() => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function loadData() {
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

        setKoperasi(
          kopRes.status === "fulfilled" && kopRes.value ? kopRes.value : null,
        );
        setKeanggotaan(
          anggRes.status === "fulfilled" && anggRes.value
            ? anggRes.value
            : null,
        );
        setJabatanList(
          jabRes.status === "fulfilled" && Array.isArray(jabRes.value)
            ? jabRes.value
            : [],
        );
      } catch (err) {
        console.error("Gagal memuat data keanggotaan/koperasi:", err);
        if (!isMounted) return;
        setKoperasi(null);
        setKeanggotaan(null);
        setJabatanList([]);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    void loadData();

    return () => {
      isMounted = false;
    };
  }, [reloadKey]);

  const namaAnggota =
    user?.nama ||
    (user?.individu
      ? `${user.individu.nama_depan} ${user.individu.nama_belakang || ""}`.trim()
      : null) ||
    user?.username ||
    "Anggota Koperasi";

  const alamatKantor = koperasi
    ? [
        koperasi.rt_rw ? `RT/RW ${koperasi.rt_rw}` : "",
        koperasi.desa ? `Desa/Kel. ${koperasi.desa}` : "",
        koperasi.kecamatan ? `Kec. ${koperasi.kecamatan}` : "",
        koperasi.kota || "",
      ]
        .filter(Boolean)
        .join(", ") || "—"
    : "—";

  const apiPengurus = jabatanList.filter(
    (j) => !j.nama_jabatan.toLowerCase().includes("pengawas"),
  );
  const apiPengawas = jabatanList.filter((j) =>
    j.nama_jabatan.toLowerCase().includes("pengawas"),
  );

  const listPengurus = apiPengurus.map((j) => ({
    id: `${j.id_anggota}-${j.id_jabatan}`,
    nama: j.nama_lengkap,
    jabatan: j.nama_jabatan,
    periode: `${formatTanggalIndo(j.periode_mulai)} - ${
      j.periode_selesai ? formatTanggalIndo(j.periode_selesai) : "Sekarang"
    }`,
  }));

  const listPengawas = apiPengawas.map((j) => ({
    id: `${j.id_anggota}-${j.id_jabatan}`,
    nama: j.nama_lengkap,
    jabatan: j.nama_jabatan,
    periode: `${formatTanggalIndo(j.periode_mulai)} - ${
      j.periode_selesai ? formatTanggalIndo(j.periode_selesai) : "Sekarang"
    }`,
  }));

  const adaDataLengkap = Boolean(koperasi && keanggotaan);

  return (
    <div className="space-y-6">
      {/* Header Informasi & Status Sinkronisasi */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white p-5 rounded-xl border border-slate-200/90 shadow-xs">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 mb-1.5">
            Afiliasi Koperasi Terdaftar
          </div>
          <h2 className="text-lg font-semibold text-slate-900">
            Informasi Keanggotaan &amp; Koperasi
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Data keanggotaan Anda dan rincian profil koperasi tempat Anda
            terdaftar.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {loading ? (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-[11px] text-slate-700">
              <span className="h-3 w-3 animate-spin rounded-full border-2 border-slate-600 border-t-transparent" />
              <span className="font-medium">Memuat Data...</span>
            </div>
          ) : adaDataLengkap ? (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500 border border-emerald-600 text-[11px] font-bold text-white shadow-[0_2px_10px_-2px_rgba(16,185,129,0.55)]">
              <span className="h-2 w-2 rounded-full bg-white" />
              <span>Data Resmi Terverifikasi</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-400 border border-amber-500 text-[11px] font-bold text-amber-950 shadow-[0_2px_10px_-2px_rgba(245,158,11,0.45)]">
              <span>ℹ</span>
              <span>Sebagian Data Tidak Ditemukan</span>
            </div>
          )}

          <button
            type="button"
            onClick={muatUlang}
            disabled={loading}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition"
          >
            ↻ Muat Ulang
          </button>
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center shadow-xs">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-900 border-t-transparent mx-auto" />
          <p className="mt-3 text-xs text-slate-500">
            Memuat data keanggotaan dan profil koperasi...
          </p>
        </div>
      ) : (
        <>
          {/* 1. KTA DIGITAL (Kartu Tanda Anggota) */}
          {keanggotaan ? (
            <div className="flex justify-center">
              <section className="relative w-full max-w-[460px] min-h-[275px] overflow-hidden rounded-[22px] bg-gradient-to-br from-[#0B1120] via-slate-900 to-slate-950 p-5 sm:p-6 text-white shadow-[0_20px_45px_-18px_rgba(11,17,32,0.55)] border border-slate-700/70 flex flex-col justify-between">
                <div className="absolute -right-10 -top-10 h-44 w-44 rounded-full bg-emerald-500/15 blur-3xl pointer-events-none" />
                <div className="absolute -left-10 -bottom-10 h-44 w-44 rounded-full bg-blue-500/15 blur-3xl pointer-events-none" />

                <div className="relative z-10 flex flex-col justify-between flex-1 gap-5">
                  {/* Top Bar KTA */}
                  <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-white/10">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="h-9 w-9 shrink-0 rounded-xl bg-white text-[#0B1120] flex items-center justify-center font-extrabold text-xs shadow-xs">
                        KP
                      </div>
                      <div className="min-w-0">
                        <p className="text-[9px] uppercase tracking-[0.14em] text-slate-400 font-semibold">
                          KTA Digital
                        </p>
                        <h3 className="text-xs sm:text-sm font-bold tracking-tight text-white truncate">
                          {koperasi?.nama_koperasi ?? "Profil Koperasi Belum Tersedia"}
                        </h3>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 border border-emerald-400 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-[0_2px_10px_rgba(16,185,129,0.5)]">
                        <span className="h-1.5 w-1.5 rounded-full bg-white" />
                        {keanggotaan.status_keanggotaan}
                      </span>
                      {keanggotaan.status_ratifikasi && (
                        <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white border border-blue-500">
                          {keanggotaan.status_ratifikasi}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Body KTA: Nomor Anggota & Nama */}
                  <div className="space-y-3">
                    <div>
                      <p className="text-[9px] uppercase tracking-[0.14em] text-slate-400 font-semibold">
                        Nomor Anggota
                      </p>
                      <p className="text-lg sm:text-xl font-mono font-bold tracking-[0.16em] text-white mt-0.5">
                        {keanggotaan.no_anggota}
                      </p>
                    </div>
                    <div>
                      <p className="text-[9px] uppercase tracking-[0.14em] text-slate-400 font-semibold">
                        Nama Pemegang Kartu
                      </p>
                      <p className="text-sm sm:text-base font-bold text-slate-100 mt-0.5 truncate">
                        {namaAnggota}
                      </p>
                    </div>
                  </div>

                  {/* Footer KTA */}
                  <div className="grid grid-cols-3 gap-3 pt-3.5 border-t border-white/10 text-[11px]">
                    <div className="min-w-0">
                      <p className="text-[9px] uppercase tracking-wider text-slate-400 font-medium">
                        Jenis
                      </p>
                      <p className="font-semibold text-slate-100 mt-0.5 truncate">
                        {keanggotaan.nama_jenis}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[9px] uppercase tracking-wider text-slate-400 font-medium">
                        Bergabung
                      </p>
                      <p className="font-semibold text-slate-100 mt-0.5 truncate">
                        {formatTanggalIndo(keanggotaan.tanggal_masuk)}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[9px] uppercase tracking-wider text-slate-400 font-medium">
                        Unit Kerja
                      </p>
                      <p className="font-semibold text-slate-100 mt-0.5 truncate">
                        {keanggotaan.unit_kerja || "—"}
                      </p>
                    </div>
                  </div>
                </div>
              </section>
            </div>
          ) : (
            <section className="rounded-xl border border-amber-200 bg-amber-50/70 p-6 shadow-xs space-y-2">
              <h3 className="text-sm font-semibold text-amber-950">
                Data Keanggotaan Tidak Ditemukan
              </h3>
              <p className="text-xs text-amber-900/90 leading-relaxed">
                Informasi kartu anggota dan status keanggotaan Anda belum
                ditemukan dari server. Pastikan akun Anda sudah disahkan menjadi
                anggota atau coba muat ulang halaman ini.
              </p>
            </section>
          )}

          {/* 2. RINGKASAN METRIK KOPERASI & PROFIL KOPERASI */}
          {koperasi ? (
            <>
              <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
                  <p className="text-xs font-medium text-slate-500">
                    Status Keanggotaan
                  </p>
                  <p className="text-base font-semibold text-slate-900 flex items-center gap-2">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        keanggotaan?.status_keanggotaan === "Aktif"
                          ? "bg-emerald-500"
                          : "bg-slate-400"
                      }`}
                    />
                    {keanggotaan?.status_keanggotaan ?? "Tidak Ditemukan"}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {keanggotaan?.status_ratifikasi
                      ? `Status ratifikasi: ${keanggotaan.status_ratifikasi}`
                      : keanggotaan
                        ? "Terdaftar di buku anggota"
                        : "Data keanggotaan belum tersedia"}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
                  <p className="text-xs font-medium text-slate-500">
                    Bentuk &amp; Jenis Koperasi
                  </p>
                  <p className="text-base font-semibold text-slate-900">
                    {koperasi.bentuk} ({koperasi.jenis})
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Klasifikasi badan hukum
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
                  <p className="text-xs font-medium text-slate-500">
                    Nomor Induk Koperasi
                  </p>
                  <p
                    className="text-base font-semibold text-slate-900 font-mono truncate"
                    title={koperasi.nomor_induk_koperasi}
                  >
                    {koperasi.nomor_induk_koperasi || "—"}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Tercatat di Kemenkop UKM
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
                  <p className="text-xs font-medium text-slate-500">
                    Status Operasional
                  </p>
                  <p className="text-base font-semibold text-slate-900 flex items-center gap-2">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        koperasi.status === "Aktif"
                          ? "bg-emerald-500"
                          : "bg-amber-500"
                      }`}
                    />
                    {koperasi.status}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Status operasional koperasi
                  </p>
                </div>
              </section>
            </>
          ) : (
            <section className="rounded-xl border border-amber-200 bg-amber-50/70 p-6 shadow-xs space-y-2">
              <h3 className="text-sm font-semibold text-amber-950">
                Profil Koperasi Tidak Ditemukan
              </h3>
              <p className="text-xs text-amber-900/90 leading-relaxed">
                Data identitas, legalitas, dan kontak resmi koperasi belum
                tersedia atau gagal diambil dari server.
              </p>
            </section>
          )}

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
                  {listPengurus.length} Jabatan Aktif
                </span>
              </div>

              {listPengurus.length > 0 ? (
                <div className="space-y-3">
                  {listPengurus.map((p) => (
                    <div
                      key={p.id}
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
                          <p className="text-[11px] text-slate-500">
                            {p.jabatan}
                          </p>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-slate-400">
                        {p.periode}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 p-5 text-center text-xs text-slate-500">
                  Data pengurus koperasi yang berstatus aktif tidak ditemukan.
                </div>
              )}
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
                  {listPengawas.length} Jabatan Aktif
                </span>
              </div>

              {listPengawas.length > 0 ? (
                <div className="space-y-3">
                  {listPengawas.map((p) => (
                    <div
                      key={p.id}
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
                          <p className="text-[11px] text-slate-500">
                            {p.jabatan}
                          </p>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-slate-400">
                        {p.periode}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 p-5 text-center text-xs text-slate-500">
                  Data pengawas koperasi yang berstatus aktif tidak ditemukan.
                </div>
              )}
            </div>
          </section>

          {/* 4. INFORMASI LEGALITAS & KONTAK RESMI */}
          {koperasi ? (
            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Informasi Legalitas &amp; Kontak Resmi Koperasi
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
                    {koperasi.no_badan_hukum || "—"}
                  </p>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50/70 border border-slate-200/80">
                  <p className="text-[11px] font-medium text-slate-500">
                    Nomor Induk Koperasi (NIK)
                  </p>
                  <p className="text-xs font-semibold text-slate-900 mt-0.5 font-mono">
                    {koperasi.nomor_induk_koperasi || "—"}
                  </p>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50/70 border border-slate-200/80">
                  <p className="text-[11px] font-medium text-slate-500">
                    Tanggal Pendirian
                  </p>
                  <p className="text-xs font-semibold text-slate-900 mt-0.5">
                    {formatTanggalIndo(koperasi.tanggal_pendirian)}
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
                    {koperasi.nomor_telpon || "—"}
                  </p>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50/70 border border-slate-200/80 sm:col-span-2 lg:col-span-3">
                  <p className="text-[11px] font-medium text-slate-500">
                    Email Sekretariat
                  </p>
                  <p className="text-xs font-semibold text-slate-900 mt-0.5">
                    {koperasi.email || "—"}
                  </p>
                </div>
              </div>
            </section>
          ) : null}
        </>
      )}

      {/* 5. PENGUNDURAN DIRI / KELUAR DARI KOPERASI */}
      <PengunduranDiriSection
        idUser={user?.id_user ?? null}
        idKoperasi={koperasi?.id_koperasi ?? user?.id_koperasi ?? 1}
        idAnggota={keanggotaan?.id_anggota ?? user?.id_anggota ?? 1}
        noAnggota={
          keanggotaan?.no_anggota ??
          (user?.id_user
            ? `ANG-${user.id_user.toString().padStart(4, "0")}`
            : "ANG-0001")
        }
        namaAnggota={namaAnggota}
        nikMasked={user?.individu?.nik ?? null}
        jenisAnggota={
          keanggotaan?.nama_jenis ??
          (user?.is_anggota ? "Anggota Penuh" : "—")
        }
        unitKerja={
          keanggotaan?.unit_kerja ??
          (koperasi?.kota ? `Kantor ${koperasi.kota}` : "—")
        }
        tanggalMasuk={formatTanggalIndo(keanggotaan?.tanggal_masuk)}
        statusKeanggotaan={
          keanggotaan?.status_keanggotaan ??
          (user?.is_anggota ? "Aktif" : "Tidak Aktif")
        }
        jabatanAktif={(user?.jabatan ?? [])
          .filter((j) => !j.status || j.status === "Aktif")
          .map((j) => j.nama_jabatan)}
      />
    </div>
  );
}
