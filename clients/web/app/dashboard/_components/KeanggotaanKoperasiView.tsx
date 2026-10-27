"use client";

import { DUMMY_KEANGGOTAAN_KOPERASI } from "@/lib/dummy-koperasi";
import type { MeResponseData } from "@/types/auth";

interface KeanggotaanKoperasiViewProps {
  user: MeResponseData | null;
}

export default function KeanggotaanKoperasiView({
  user,
}: KeanggotaanKoperasiViewProps) {
  return (
    <div className="space-y-6">
      {/* Header Informasi & Disclaimer Dummy */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white p-5 rounded-xl border border-slate-200/90 shadow-xs">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 mb-1.5">
            Afiliasi Koperasi Terdaftar
          </div>
          <h2 className="text-lg font-semibold text-slate-900">
            Informasi Keanggotaan & Koperasi
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Data keanggotaan Anda dan rincian profil koperasi tempat Anda terdaftar.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200/80 text-[11px] text-amber-800">
          <span>ℹ</span>
          <span className="font-medium">Data Simulasi (Dummy Data)</span>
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
                  {DUMMY_KEANGGOTAAN_KOPERASI.koperasi.nama_koperasi}
                </h3>
              </div>
            </div>
            <div className="self-start sm:self-auto">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-3 py-1 text-xs font-semibold text-emerald-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                Status: {DUMMY_KEANGGOTAAN_KOPERASI.keanggotaan.status_keanggotaan}
              </span>
            </div>
          </div>

          {/* Body KTA: Nomor Anggota & Nama */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-400 font-medium">
                Nomor Anggota
              </p>
              <p className="text-lg sm:text-xl font-mono font-bold tracking-widest text-slate-100 mt-0.5">
                {DUMMY_KEANGGOTAAN_KOPERASI.keanggotaan.no_anggota}
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-400 font-medium">
                Nama Pemegang Kartu
              </p>
              <p className="text-base sm:text-lg font-semibold text-slate-100 mt-0.5">
                {user?.individu
                  ? `${user.individu.nama_depan} ${user.individu.nama_belakang || ""}`.trim()
                  : "Budi Santoso"}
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
                {DUMMY_KEANGGOTAAN_KOPERASI.keanggotaan.jenis_anggota}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-slate-400 font-medium">
                Tanggal Bergabung
              </p>
              <p className="font-medium text-slate-200 mt-0.5">
                {DUMMY_KEANGGOTAAN_KOPERASI.keanggotaan.tanggal_masuk}
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <p className="text-[10px] text-slate-400 font-medium">Unit Kerja</p>
              <p className="font-medium text-slate-200 mt-0.5">
                {DUMMY_KEANGGOTAAN_KOPERASI.keanggotaan.unit_kerja}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 2. RINGKASAN METRIK KOPERASI (4 Kolom) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
          <p className="text-xs font-medium text-slate-500">Status Keanggotaan</p>
          <p className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            {DUMMY_KEANGGOTAAN_KOPERASI.keanggotaan.status_keanggotaan}
          </p>
          <p className="text-[11px] text-slate-400">Terdaftar di buku anggota</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
          <p className="text-xs font-medium text-slate-500">
            Total Anggota Koperasi
          </p>
          <p className="text-base font-semibold text-slate-900">
            {DUMMY_KEANGGOTAAN_KOPERASI.koperasi.total_anggota.toLocaleString("id-ID")} Orang
          </p>
          <p className="text-[11px] text-slate-400">Komunitas anggota primer</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
          <p className="text-xs font-medium text-slate-500">Penempatan Unit</p>
          <p className="text-base font-semibold text-slate-900">
            {DUMMY_KEANGGOTAAN_KOPERASI.keanggotaan.unit_kerja}
          </p>
          <p className="text-[11px] text-slate-400">
            Dari {DUMMY_KEANGGOTAAN_KOPERASI.koperasi.total_unit_cabang} unit cabang
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
          <p className="text-xs font-medium text-slate-500">
            Bentuk & Badan Hukum
          </p>
          <p className="text-base font-semibold text-slate-900">
            Koperasi {DUMMY_KEANGGOTAAN_KOPERASI.koperasi.bentuk}
          </p>
          <p className="text-[11px] text-slate-400">Berbadan hukum resmi</p>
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
              Periode 2023 - 2028
            </span>
          </div>

          <div className="space-y-3">
            {DUMMY_KEANGGOTAAN_KOPERASI.pengurus.map((p, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between p-3 rounded-lg bg-slate-50/70 border border-slate-200/80"
              >
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-full bg-slate-900 text-white flex items-center justify-center font-semibold text-xs shrink-0">
                    {p.nama
                      .replace(/^Drs\.\s*|H\.\s*|Ir\.\s*|Prof\.\s*|Dr\.\s*/g, "")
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
              Periode 2023 - 2028
            </span>
          </div>

          <div className="space-y-3">
            {DUMMY_KEANGGOTAAN_KOPERASI.pengawas.map((p, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between p-3 rounded-lg bg-slate-50/70 border border-slate-200/80"
              >
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-full bg-slate-800 text-slate-200 flex items-center justify-center font-semibold text-xs shrink-0">
                    {p.nama
                      .replace(/^Drs\.\s*|H\.\s*|Ir\.\s*|Prof\.\s*|Dr\.\s*/g, "")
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
              {DUMMY_KEANGGOTAAN_KOPERASI.koperasi.no_badan_hukum}
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50/70 border border-slate-200/80">
            <p className="text-[11px] font-medium text-slate-500">
              Nomor Induk Koperasi (NIK)
            </p>
            <p className="text-xs font-semibold text-slate-900 mt-0.5 font-mono">
              {DUMMY_KEANGGOTAAN_KOPERASI.koperasi.nomor_induk_koperasi}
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
              {DUMMY_KEANGGOTAAN_KOPERASI.koperasi.tanggal_pendirian}
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50/70 border border-slate-200/80 sm:col-span-2">
            <p className="text-[11px] font-medium text-slate-500">
              Alamat Kantor Pusat
            </p>
            <p className="text-xs font-semibold text-slate-900 mt-0.5">
              {DUMMY_KEANGGOTAAN_KOPERASI.koperasi.alamat_lengkap}
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50/70 border border-slate-200/80">
            <p className="text-[11px] font-medium text-slate-500">
              Telepon Resmi
            </p>
            <p className="text-xs font-semibold text-slate-900 mt-0.5 font-mono">
              {DUMMY_KEANGGOTAAN_KOPERASI.koperasi.nomor_telpon}
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50/70 border border-slate-200/80 sm:col-span-2">
            <p className="text-[11px] font-medium text-slate-500">
              Email Sekretariat
            </p>
            <p className="text-xs font-semibold text-slate-900 mt-0.5">
              {DUMMY_KEANGGOTAAN_KOPERASI.koperasi.email}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

