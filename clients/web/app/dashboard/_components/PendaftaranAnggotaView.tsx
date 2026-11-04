"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { MeResponseData } from "@/types/auth";
import type {
  JenisAnggota,
  PendaftaranAnggotaDetail,
  PendaftaranAnggotaItem,
  StatusPendaftaranAnggota,
} from "@/types/pendaftaran";
import type { DokumenItem } from "@/types/dokumen";
import {
  buatDraftPendaftaran,
  fetchDaftarJenisAnggota,
  fetchDetailPendaftaranSaya,
  fetchRiwayatPendaftaranSaya,
  submitPengajuanPendaftaran,
  batalkanPendaftaranSaya,
} from "@/lib/pendaftaran";
import { fetchDaftarDokumen } from "@/lib/dokumen";

interface PendaftaranAnggotaViewProps {
  user: MeResponseData | null;
}

function formatTanggalIndonesia(tanggalStr?: string | null): string {
  if (!tanggalStr) return "-";
  try {
    const d = new Date(tanggalStr);
    if (isNaN(d.getTime())) return tanggalStr;
    return d.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return tanggalStr;
  }
}

function renderStatusBadge(status: StatusPendaftaranAnggota) {
  switch (status) {
    case "Draft":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700">
          <span className="h-2 w-2 rounded-full bg-slate-500" />
          Draft (Belum Dikirim)
        </span>
      );
    case "Submitted":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-xs font-medium text-blue-700">
          <span className="h-2 w-2 rounded-full bg-blue-600 animate-pulse" />
          Diajukan (Menunggu Antrean)
        </span>
      );
    case "In_Review":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-50 border border-purple-200 px-3 py-1 text-xs font-medium text-purple-700">
          <span className="h-2 w-2 rounded-full bg-purple-600 animate-pulse" />
          Sedang Ditinjau Pengurus
        </span>
      );
    case "Revision":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-medium text-amber-800">
          <span className="h-2 w-2 rounded-full bg-amber-500" />
          Perlu Perbaikan (Revisi)
        </span>
      );
    case "Approved":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-medium text-emerald-800">
          <span className="h-2 w-2 rounded-full bg-emerald-600" />
          Disetujui (Anggota Resmi)
        </span>
      );
    case "Rejected":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 border border-rose-200 px-3 py-1 text-xs font-medium text-rose-800">
          <span className="h-2 w-2 rounded-full bg-rose-600" />
          Ditolak
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600">
          {status}
        </span>
      );
  }
}

export default function PendaftaranAnggotaView({ user }: PendaftaranAnggotaViewProps) {
  const [loading, setLoading] = useState(true);
  const [pesanError, setPesanError] = useState<string | null>(null);
  const [pesanSukses, setPesanSukses] = useState<string | null>(null);

  // Data pendaftaran aktif / terkini
  const [activePendaftaran, setActivePendaftaran] = useState<PendaftaranAnggotaDetail | null>(null);
  const [pendaftaranList, setPendaftaranList] = useState<PendaftaranAnggotaItem[]>([]);

  // Dokumen aktif pengguna (untuk validasi prasyarat)
  const [dokumenAktif, setDokumenAktif] = useState<DokumenItem[]>([]);

  // Pilihan jenis anggota
  const [jenisAnggotaList, setJenisAnggotaList] = useState<JenisAnggota[]>([]);
  const [selectedJenisId, setSelectedJenisId] = useState<number | null>(null);

  // Status proses aksi
  const [creatingDraft, setCreatingDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [canceling, setCanceling] = useState(false);

  const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : null;

  const muatData = async () => {
    if (!token) return;
    setLoading(true);
    setPesanError(null);

    // 1. Ambil riwayat pendaftaran
    const resRiwayat = await fetchRiwayatPendaftaranSaya(token);
    if (resRiwayat.success && resRiwayat.data && resRiwayat.data.length > 0) {
      setPendaftaranList(resRiwayat.data);
      // Ambil yang paling baru (pertama)
      const latest = resRiwayat.data[0];
      const resDetail = await fetchDetailPendaftaranSaya(token, latest.id_pendaftaran);
      if (resDetail.success && resDetail.data) {
        setActivePendaftaran(resDetail.data);
      }
    } else {
      setActivePendaftaran(null);
    }

    // 2. Ambil dokumen aktif
    const resDok = await fetchDaftarDokumen(token, { status_aktif: true });
    if (resDok.success) {
      setDokumenAktif(resDok.data);
    }

    // 3. Ambil daftar jenis anggota
    const resJenis = await fetchDaftarJenisAnggota(token);
    if (resJenis.success) {
      setJenisAnggotaList(resJenis.data);
      if (resJenis.data.length > 0 && !selectedJenisId) {
        setSelectedJenisId(resJenis.data[0].id_jenis_anggota);
      }
    }

    setLoading(false);
  };

  useEffect(() => {
    muatData();
  }, [token]);

  // Evaluasi Kelayakan Prasyarat
  const profil = user?.individu;
  const dataKosong: string[] = [];
  if (!profil) {
    dataKosong.push("Data belum diisi");
  } else {
    if (!profil.nik) dataKosong.push("NIK");
    if (!profil.nama_depan) dataKosong.push("Nama Depan");
    if (!profil.tempat_lahir) dataKosong.push("Tempat Lahir");
    if (!profil.tanggal_lahir) dataKosong.push("Tanggal Lahir");
    if (!profil.jenis_kelamin) dataKosong.push("Jenis Kelamin");
    if (!profil.kota) dataKosong.push("Kota");
    if (!profil.kecamatan) dataKosong.push("Kecamatan");
    if (!profil.desa) dataKosong.push("Desa");
    if (!profil.rt_rw) dataKosong.push("RT/RW");
    if (!Array.isArray(profil.no_telepon) || profil.no_telepon.length === 0 || !profil.no_telepon[0]) {
      dataKosong.push("No. Telepon");
    }
  }

  const isProfilLengkap = dataKosong.length === 0;

  const ktpDokumen = dokumenAktif.find((d) => d.jenis === "KTP");
  const isKtpDiterima = ktpDokumen?.status === "Diterima";

  const kkDokumen = dokumenAktif.find((d) => d.jenis === "KK");
  const isKkDiterima = kkDokumen?.status === "Diterima";

  const semuaPrasyaratLolos = isProfilLengkap && isKtpDiterima && isKkDiterima;

  // Handler Buat Draft Pendaftaran
  const handleBuatDraft = async () => {
    if (!token || !selectedJenisId) return;

    setCreatingDraft(true);
    setPesanError(null);
    setPesanSukses(null);

    const res = await buatDraftPendaftaran(token, selectedJenisId);
    setCreatingDraft(false);

    if (res.success) {
      setPesanSukses("Draft formulir pendaftaran anggota berhasil dibuat! Periksa rincian data Anda lalu kirim pengajuan.");
      // Muat ulang detail pendaftaran yang baru dibuat
      if (res.data) {
        const resDetail = await fetchDetailPendaftaranSaya(token, res.data.id_pendaftaran);
        if (resDetail.success && resDetail.data) {
          setActivePendaftaran(resDetail.data);
        }
      }
    } else {
      if (res.error?.code === "DOKUMEN_KTP_REQUIRED") {
        setPesanError("Dokumen KTP aktif belum berstatus Diterima oleh pengurus.");
      } else if (res.error?.code === "DOKUMEN_KK_REQUIRED") {
        setPesanError("Dokumen KK aktif belum berstatus Diterima oleh pengurus.");
      } else if (res.error?.code === "PROFILE_INCOMPLETE") {
        setPesanError("Data identitas kependudukan Anda belum lengkap.");
      } else if (res.error?.code === "PENDAFTARAN_EXISTS") {
        setPesanError("Anda sudah memiliki permohonan pendaftaran yang aktif.");
      } else {
        setPesanError(res.error?.message || "Gagal membuat draft pendaftaran.");
      }
    }
  };

  // Handler Kirim Pengajuan (Submit)
  const handleSubmitPengajuan = async (idPendaftaran: number) => {
    if (!token) return;

    setSubmitting(true);
    setPesanError(null);
    setPesanSukses(null);

    const res = await submitPengajuanPendaftaran(token, idPendaftaran);
    setSubmitting(false);

    if (res.success) {
      setPesanSukses("Permohonan pendaftaran anggota Anda telah berhasil dikirim ke pengurus!");
      muatData();
    } else {
      if (res.error?.code === "DOKUMEN_INCOMPLETE") {
        setPesanError("Dokumen KTP dan KK aktif harus berstatus Diterima oleh pengurus sebelum pengajuan dapat dikirim.");
      } else {
        setPesanError(res.error?.message || "Gagal mengirim permohonan pendaftaran.");
      }
    }
  };

  // Handler Batalkan Pendaftaran
  const handleBatalkanPendaftaran = async (idPendaftaran: number) => {
    if (!token) return;
    const konfirmasi = window.confirm(
      "Apakah Anda yakin ingin membatalkan permohonan pendaftaran ini? Draft atau pengajuan Anda akan dihapus.",
    );
    if (!konfirmasi) return;

    setCanceling(true);
    setPesanError(null);
    setPesanSukses(null);

    const res = await batalkanPendaftaranSaya(token, idPendaftaran);
    setCanceling(false);

    if (res.success) {
      setPesanSukses("Permohonan pendaftaran berhasil dibatalkan.");
      setActivePendaftaran(null);
      muatData();
    } else {
      setPesanError(res.error?.message || "Gagal membatalkan pendaftaran.");
    }
  };

  return (
    <div className="space-y-6">
      {/* Feedback Alert */}
      {pesanError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 flex items-start justify-between gap-3">
          <span>{pesanError}</span>
          <button
            onClick={() => setPesanError(null)}
            className="text-rose-500 hover:text-rose-700 font-bold"
          >
            ✕
          </button>
        </div>
      )}

      {pesanSukses && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-800 flex items-start justify-between gap-3">
          <span>{pesanSukses}</span>
          <button
            onClick={() => setPesanSukses(null)}
            className="text-emerald-500 hover:text-emerald-700 font-bold"
          >
            ✕
          </button>
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-xs text-slate-400">
          <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-slate-900 border-t-transparent mr-2" />
          Memeriksa status pendaftaran keanggotaan...
        </div>
      ) : activePendaftaran ? (
        /* ============================================================
         * KONDISI 1: User MEMILIKI pendaftaran aktif (Draft / Submitted / dll)
         * ============================================================ */
        <div className="space-y-6">
          {/* Header Status Pengajuan */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between pb-4 border-b border-slate-100 gap-3">
              <div>
                <div className="text-xs font-mono font-medium text-slate-500">
                  {activePendaftaran.no_pendaftaran}
                </div>
                <h2 className="text-xl font-semibold text-slate-900 mt-0.5">
                  Pengajuan Keanggotaan: {activePendaftaran.nama_jenis}
                </h2>
              </div>
              <div>{renderStatusBadge(activePendaftaran.status)}</div>
            </div>

            {/* Stepper Status Alur */}
            <div className="py-2">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                {/* Step 1: Draft */}
                <div
                  className={`p-3 rounded-lg border ${
                    activePendaftaran.status === "Draft"
                      ? "border-slate-900 bg-slate-50 font-medium text-slate-900"
                      : "border-emerald-200 bg-emerald-50/60 text-emerald-800"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-white text-[10px] font-bold">
                      {activePendaftaran.status === "Draft" ? "1" : "✓"}
                    </span>
                    <span className="font-semibold">1. Pembuatan Draft</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Formulir terisi & dokumen lengkap
                  </p>
                </div>

                {/* Step 2: Submitted */}
                <div
                  className={`p-3 rounded-lg border ${
                    activePendaftaran.status === "Submitted"
                      ? "border-blue-500 bg-blue-50 font-medium text-blue-900"
                      : activePendaftaran.status === "In_Review" ||
                        activePendaftaran.status === "Approved" ||
                        activePendaftaran.status === "Revision"
                      ? "border-emerald-200 bg-emerald-50/60 text-emerald-800"
                      : "border-slate-200 bg-slate-50/50 text-slate-400"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
                        activePendaftaran.status === "Submitted"
                          ? "bg-blue-600 text-white"
                          : activePendaftaran.status === "In_Review" ||
                            activePendaftaran.status === "Approved" ||
                            activePendaftaran.status === "Revision"
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {activePendaftaran.status === "Draft" ? "2" : "✓"}
                    </span>
                    <span className="font-semibold">2. Pengajuan Dikirim</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {activePendaftaran.tanggal_submit
                      ? formatTanggalIndonesia(activePendaftaran.tanggal_submit)
                      : "Menunggu submit"}
                  </p>
                </div>

                {/* Step 3: In Review */}
                <div
                  className={`p-3 rounded-lg border ${
                    activePendaftaran.status === "In_Review"
                      ? "border-purple-500 bg-purple-50 font-medium text-purple-900"
                      : activePendaftaran.status === "Approved"
                      ? "border-emerald-200 bg-emerald-50/60 text-emerald-800"
                      : activePendaftaran.status === "Revision"
                      ? "border-amber-300 bg-amber-50 text-amber-900"
                      : "border-slate-200 bg-slate-50/50 text-slate-400"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
                        activePendaftaran.status === "In_Review"
                          ? "bg-purple-600 text-white"
                          : activePendaftaran.status === "Approved"
                          ? "bg-emerald-600 text-white"
                          : activePendaftaran.status === "Revision"
                          ? "bg-amber-600 text-white"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {activePendaftaran.status === "Approved" ? "✓" : "3"}
                    </span>
                    <span className="font-semibold">3. Tinjauan Pengurus</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Verifikasi berkas & kelayakan
                  </p>
                </div>

                {/* Step 4: Final Decision */}
                <div
                  className={`p-3 rounded-lg border ${
                    activePendaftaran.status === "Approved"
                      ? "border-emerald-500 bg-emerald-50 font-medium text-emerald-900"
                      : activePendaftaran.status === "Rejected"
                      ? "border-rose-400 bg-rose-50 text-rose-900"
                      : "border-slate-200 bg-slate-50/50 text-slate-400"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
                        activePendaftaran.status === "Approved"
                          ? "bg-emerald-600 text-white"
                          : activePendaftaran.status === "Rejected"
                          ? "bg-rose-600 text-white"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {activePendaftaran.status === "Approved"
                        ? "✓"
                        : activePendaftaran.status === "Rejected"
                        ? "✕"
                        : "4"}
                    </span>
                    <span className="font-semibold">4. Pengesahan Anggota</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {activePendaftaran.status === "Approved"
                      ? "Resmi Menjadi Anggota"
                      : activePendaftaran.status === "Rejected"
                      ? "Ditolak Pengurus"
                      : "Persetujuan final"}
                  </p>
                </div>
              </div>
            </div>

            {/* Banner Keterangan Status Terkini */}
            {activePendaftaran.status === "Draft" && (
              <div className="rounded-xl border border-slate-300 bg-slate-50 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="space-y-1">
                  <h4 className="text-xs font-semibold text-slate-900">
                    Draft Siap Dikirim
                  </h4>
                  <p className="text-xs text-slate-600 max-w-xl leading-relaxed">
                    Formulir Anda saat ini masih tersimpan sebagai Draft. Silakan periksa kembali data di bawah, lalu klik tombol di samping untuk mengirimkan permohonan ke pengurus.
                  </p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    onClick={() => handleBatalkanPendaftaran(activePendaftaran.id_pendaftaran)}
                    disabled={canceling || submitting}
                    className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 transition disabled:opacity-50"
                  >
                    {canceling ? "Membatalkan..." : "Hapus Draft"}
                  </button>
                  <button
                    onClick={() => handleSubmitPengajuan(activePendaftaran.id_pendaftaran)}
                    disabled={submitting || canceling}
                    className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition disabled:opacity-50"
                  >
                    {submitting ? (
                      <>
                        <span className="h-3 w-3 animate-spin rounded-full border border-white border-t-transparent" />
                        <span>Mengirimkan...</span>
                      </>
                    ) : (
                      <span>Kirim Pengajuan Sekarang →</span>
                    )}
                  </button>
                </div>
              </div>
            )}

            {activePendaftaran.status === "Submitted" && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="space-y-1">
                  <h4 className="text-xs font-semibold text-blue-900">
                    Pengajuan Berhasil Terkirim
                  </h4>
                  <p className="text-xs text-blue-700 max-w-xl leading-relaxed">
                    Pengajuan Anda telah masuk ke daftar tunggu pemeriksaan pengurus koperasi. Anda akan diberitahu setelah tim pengurus mulai memeriksa berkas Anda.
                  </p>
                </div>
                <button
                  onClick={() => handleBatalkanPendaftaran(activePendaftaran.id_pendaftaran)}
                  disabled={canceling}
                  className="rounded-lg border border-blue-200 bg-white px-3.5 py-2 text-xs font-medium text-blue-700 hover:bg-blue-100/50 transition shrink-0 disabled:opacity-50"
                >
                  {canceling ? "Membatalkan..." : "Batalkan Pengajuan"}
                </button>
              </div>
            )}

            {activePendaftaran.status === "In_Review" && (
              <div className="rounded-xl border border-purple-200 bg-purple-50/80 p-4">
                <h4 className="text-xs font-semibold text-purple-900">
                  Sedang Ditinjau Aktif oleh Pengurus
                </h4>
                <p className="text-xs text-purple-700 mt-1 leading-relaxed">
                  Pengurus sedang memvalidasi data identitas dan dokumen keanggotaan Anda. Harap menunggu keputusan pengesahan.
                </p>
              </div>
            )}

            {activePendaftaran.status === "Revision" && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-3">
                <div className="space-y-1">
                  <h4 className="text-xs font-semibold text-amber-900">
                    Pengurus Meminta Perbaikan (Revisi)
                  </h4>
                  <p className="text-xs text-amber-800 leading-relaxed">
                    Catatan pengurus:{" "}
                    <strong>{activePendaftaran.catatan_pengurus || "Harap periksa kelengkapan berkas Anda."}</strong>
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Link
                    href="/dashboard/dokumen"
                    className="inline-flex items-center rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100 transition"
                  >
                    Perbarui Dokumen ↗
                  </Link>
                  <button
                    onClick={() => handleSubmitPengajuan(activePendaftaran.id_pendaftaran)}
                    disabled={submitting}
                    className="inline-flex items-center rounded-lg bg-amber-800 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-amber-900 transition disabled:opacity-50"
                  >
                    {submitting ? "Mengirim ulang..." : "Kirim Ulang Pengajuan →"}
                  </button>
                </div>
              </div>
            )}

            {activePendaftaran.status === "Approved" && (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="space-y-1">
                  <h4 className="text-xs font-semibold text-emerald-900">
                    Selamat! Pendaftaran Anda Telah Disetujui
                  </h4>
                  <p className="text-xs text-emerald-700 leading-relaxed">
                    Anda telah resmi menjadi Anggota Koperasi. Seluruh hak akses dan layanan simpan pinjam kini dapat Anda gunakan.
                  </p>
                </div>
                <Link
                  href="/dashboard/anggota"
                  className="inline-flex items-center rounded-lg bg-emerald-800 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-900 transition shrink-0"
                >
                  Buka Dashboard Anggota →
                </Link>
              </div>
            )}

            {activePendaftaran.status === "Rejected" && (
              <div className="rounded-xl border border-rose-300 bg-rose-50 p-4 space-y-2">
                <h4 className="text-xs font-semibold text-rose-900">
                  Permohonan Belum Dapat Diterima
                </h4>
                <p className="text-xs text-rose-700 leading-relaxed">
                  Alasan penolakan:{" "}
                  <strong>{activePendaftaran.catatan_pengurus || "Tidak memenuhi kriteria persyaratan keanggotaan."}</strong>
                </p>
              </div>
            )}
          </section>

          {/* Rincian Formulir & Dokumen Terlampir */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Kolom Kiri: Data Identitas Calon Anggota */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-3">
                Informasi Pemohon
              </h3>
              <div className="space-y-3 text-xs">
                <div>
                  <span className="text-slate-400 block text-[11px]">Nama Lengkap</span>
                  <span className="font-semibold text-slate-900">{activePendaftaran.nama_pendaftar}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">Nomor Induk Kependudukan (NIK)</span>
                  <span className="font-mono text-slate-800">{activePendaftaran.nik}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">Nomor Telepon</span>
                  <span className="font-mono text-slate-800">{activePendaftaran.no_telepon || "-"}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">Tempat, Tanggal Lahir</span>
                  <span className="text-slate-800">
                    {activePendaftaran.tempat_lahir || "-"}, {formatTanggalIndonesia(activePendaftaran.tanggal_lahir)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">Alamat Domisili</span>
                  <span className="text-slate-800">
                    {activePendaftaran.desa ? `Desa ${activePendaftaran.desa}, ` : ""}
                    {activePendaftaran.kecamatan ? `Kec. ${activePendaftaran.kecamatan}, ` : ""}
                    {activePendaftaran.kota ? `Kota/Kab. ${activePendaftaran.kota}` : "-"}
                    {activePendaftaran.rt_rw ? ` (RT/RW: ${activePendaftaran.rt_rw})` : ""}
                  </span>
                </div>
              </div>
            </div>

            {/* Kolom Kanan: Dokumen yang Terlampir pada Pendaftaran */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Dokumen Persyaratan Terlampir
                </h3>
                <Link
                  href="/dashboard/dokumen"
                  className="text-xs text-slate-600 hover:text-slate-900 font-medium"
                >
                  Kelola Dokumen ↗
                </Link>
              </div>

              {activePendaftaran.dokumen && activePendaftaran.dokumen.length > 0 ? (
                <div className="space-y-2.5">
                  {activePendaftaran.dokumen.map((dok) => (
                    <div
                      key={dok.id_dokumen}
                      className="p-3 rounded-lg border border-slate-200 bg-slate-50/60 flex items-center justify-between text-xs gap-3"
                    >
                      <div className="space-y-0.5">
                        <span className="font-semibold text-slate-900">{dok.jenis}</span>
                        <p className="text-[11px] text-slate-500 truncate max-w-[200px]">
                          {dok.nama_file}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-medium text-emerald-800">
                          {dok.status}
                        </span>
                        {dok.url_preview && (
                          <a
                            href={dok.url_preview}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-slate-700 hover:text-slate-900 font-medium underline text-[11px]"
                          >
                            Lihat ↗
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-6 text-center text-xs text-slate-400">
                  Tidak ada dokumen terlampir.
                </div>
              )}
            </div>
          </section>
        </div>
      ) : (
        /* ============================================================
         * KONDISI 2: User BELUM memiliki pendaftaran aktif
         * ============================================================ */
        <div className="space-y-6">
          {/* Header Penjelasan Alur */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-2">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
              Pengajuan Menjadi Anggota
            </div>
            <h2 className="text-xl font-semibold text-slate-900">
              Pendaftaran Keanggotaan Koperasi
            </h2>
            <p className="text-xs text-slate-500 max-w-2xl leading-relaxed">
              Bergabunglah menjadi anggota koperasi resmi untuk menikmati layanan tabungan simpanan, pengajuan pinjaman modal, dan partisipasi dalam Rapat Anggota Tahunan (RAT).
            </p>
          </section>

          {/* Checklist Prasyarat Onboarding */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Pemeriksaan Kelayakan Dokumen & Profil
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Pastikan tiga persyaratan utama di bawah ini telah berstatus lengkap dan disetujui pengurus:
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Syarat 1: Data Individu */}
              <div
                className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                  isProfilLengkap
                    ? "border-emerald-200 bg-emerald-50/40"
                    : "border-slate-200 bg-slate-50/50"
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Syarat 1
                    </span>
                    {isProfilLengkap ? (
                      <span className="text-emerald-700 font-bold text-xs">✓ Lengkap</span>
                    ) : (
                      <span className="text-amber-700 font-medium text-xs">Belum Lengkap</span>
                    )}
                  </div>
                  <h4 className="text-xs font-semibold text-slate-900">
                    Data Identitas Individu
                  </h4>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    NIK, Tempat/Tanggal Lahir, Jenis Kelamin, Nomor Telepon, dan Alamat Domisili.
                  </p>
                  {!isProfilLengkap && dataKosong.length > 0 && (
                    <div className="rounded-md bg-amber-50 border border-amber-200/80 p-2 text-[10px] text-amber-900">
                      <span className="font-semibold">Kurang:</span> {dataKosong.join(", ")}
                    </div>
                  )}
                  {!isProfilLengkap && dataKosong.length > 0 && (
                    <div className="rounded-md bg-amber-50 border border-amber-200/80 p-2 text-[10px] text-amber-900">
                      <span className="font-semibold">Kurang:</span> {dataKosong.join(", ")}
                    </div>
                  )}
                </div>
                {!isProfilLengkap && (
                  <Link
                    href="/dashboard/individu?from=umum"
                    className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
                  >
                    Isi Data Individu →
                  </Link>
                )}
              </div>

              {/* Syarat 2: KTP Diterima */}
              <div
                className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                  isKtpDiterima
                    ? "border-emerald-200 bg-emerald-50/40"
                    : "border-slate-200 bg-slate-50/50"
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Syarat 2
                    </span>
                    {isKtpDiterima ? (
                      <span className="text-emerald-700 font-bold text-xs">✓ Diterima</span>
                    ) : ktpDokumen ? (
                      <span className="text-amber-700 font-medium text-xs">Status: {ktpDokumen.status}</span>
                    ) : (
                      <span className="text-slate-400 font-medium text-xs">Belum Diunggah</span>
                    )}
                  </div>
                  <h4 className="text-xs font-semibold text-slate-900">
                    e-KTP Asli (Diverifikasi)
                  </h4>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Dokumen KTP harus berstatus <strong>Diterima</strong> oleh pengurus koperasi.
                  </p>
                </div>
                {!isKtpDiterima && (
                  <Link
                    href="/dashboard/dokumen"
                    className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
                  >
                    Unggah / Cek KTP →
                  </Link>
                )}
              </div>

              {/* Syarat 3: KK Diterima */}
              <div
                className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                  isKkDiterima
                    ? "border-emerald-200 bg-emerald-50/40"
                    : "border-slate-200 bg-slate-50/50"
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Syarat 3
                    </span>
                    {isKkDiterima ? (
                      <span className="text-emerald-700 font-bold text-xs">✓ Diterima</span>
                    ) : kkDokumen ? (
                      <span className="text-amber-700 font-medium text-xs">Status: {kkDokumen.status}</span>
                    ) : (
                      <span className="text-slate-400 font-medium text-xs">Belum Diunggah</span>
                    )}
                  </div>
                  <h4 className="text-xs font-semibold text-slate-900">
                    Kartu Keluarga (Diverifikasi)
                  </h4>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Dokumen KK harus berstatus <strong>Diterima</strong> oleh pengurus koperasi.
                  </p>
                </div>
                {!isKkDiterima && (
                  <Link
                    href="/dashboard/dokumen"
                    className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
                  >
                    Unggah / Cek KK →
                  </Link>
                )}
              </div>
            </div>
          </section>

          {/* Form Pemilihan Jenis Anggota & Buat Draft */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Pilih Jenis Keanggotaan
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Tentukan kategori keanggotaan koperasi yang ingin Anda daftarkan:
              </p>
            </div>

            {jenisAnggotaList.length === 0 ? (
              <p className="text-xs text-slate-400 py-4">
                Memuat kategori keanggotaan...
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {jenisAnggotaList.map((jenis) => {
                  const terpilih = selectedJenisId === jenis.id_jenis_anggota;
                  return (
                    <label
                      key={jenis.id_jenis_anggota}
                      onClick={() => setSelectedJenisId(jenis.id_jenis_anggota)}
                      className={`relative flex flex-col justify-between p-4 rounded-xl border cursor-pointer transition ${
                        terpilih
                          ? "border-slate-900 bg-slate-50/70 shadow-xs"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold text-slate-900">
                            {jenis.nama_jenis}
                          </span>
                          <input
                            type="radio"
                            name="jenis_anggota"
                            checked={terpilih}
                            onChange={() => setSelectedJenisId(jenis.id_jenis_anggota)}
                            className="h-4 w-4 text-slate-900 focus:ring-slate-900"
                          />
                        </div>
                        <p className="text-xs text-slate-500 leading-relaxed">
                          {jenis.deskripsi || "Kategori keanggotaan resmi koperasi."}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="text-xs text-slate-500">
                {!semuaPrasyaratLolos ? (
                  <span className="text-amber-700">
                    ⚠ Formulir belum dapat dibuat sebelum Data Individu dan Dokumen KTP/KK disetujui pengurus.
                  </span>
                ) : (
                  <span className="text-emerald-700 font-medium">
                    ✓ Seluruh prasyarat terpenuhi. Anda dapat membuat draft pengajuan sekarang.
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={handleBuatDraft}
                disabled={!semuaPrasyaratLolos || !selectedJenisId || creatingDraft}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-xs font-medium text-white hover:bg-slate-800 transition disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
              >
                {creatingDraft ? (
                  <>
                    <span className="h-3 w-3 animate-spin rounded-full border border-white border-t-transparent" />
                    <span>Membuat Draft...</span>
                  </>
                ) : (
                  <span>Buat Draft Pendaftaran →</span>
                )}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
