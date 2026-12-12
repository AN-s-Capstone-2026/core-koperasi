"use client";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import type { MeResponseData } from "@/types/auth";
import type { DokumenItem, DokumenJenis } from "@/types/dokumen";
import { fetchDaftarDokumen, uploadDokumen, hapusDokumen } from "@/lib/dokumen";

interface DokumenKelolaViewProps {
  user: MeResponseData | null;
}

const JENIS_DOKUMEN_OPTIONS: { value: DokumenJenis; label: string; wajib: boolean; deskripsi: string }[] = [
  {
    value: "KTP",
    label: "Kartu Tanda Penduduk (KTP)",
    wajib: true,
    deskripsi: "Foto atau pindaian e-KTP asli yang jelas, nomor NIK dan foto terbaca.",
  },
  {
    value: "KK",
    label: "Kartu Keluarga (KK)",
    wajib: true,
    deskripsi: "Pindaian Kartu Keluarga resmi terbaru yang memuat nama Anda.",
  },
  {
    value: "Pas_Foto",
    label: "Pas Foto Resmi",
    wajib: false,
    deskripsi: "Foto formal setengah badan dengan latar belakang polos.",
  },
  {
    value: "NPWP",
    label: "NPWP (Nomor Pokok Wajib Pajak)",
    wajib: false,
    deskripsi: "Kartu NPWP fisik atau digital bagi yang telah memiliki.",
  },
  {
    value: "Surat_Kerja",
    label: "Surat Keterangan Kerja",
    wajib: false,
    deskripsi: "Surat keterangan aktif bekerja atau SK pengangkatan.",
  },
  {
    value: "Slip_Gaji",
    label: "Slip Gaji / Bukti Penghasilan",
    wajib: false,
    deskripsi: "Bukti penghasilan atau slip gaji 1-3 bulan terakhir.",
  },
  {
    value: "Lainnya",
    label: "Dokumen Pendukung Lainnya",
    wajib: false,
    deskripsi: "Dokumen resmi lain yang relevan dengan persyaratan koperasi.",
  },
];

function formatUkuranFile(bytes?: number): string {
  if (!bytes || bytes <= 0) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTanggalIndonesia(tanggalStr?: string | null): string {
  if (!tanggalStr) return "-";
  try {
    const d = new Date(tanggalStr);
    if (isNaN(d.getTime())) return tanggalStr;
    return d.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return tanggalStr;
  }
}

function renderStatusBadge(status?: string) {
  switch (status) {
    case "Diterima":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 border border-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-[0_2px_10px_-2px_rgba(16,185,129,0.55)]">
          <span className="h-1.5 w-1.5 rounded-full bg-white" />
          Diterima (Terverifikasi)
        </span>
      );
    case "Pending":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 border border-amber-500 px-2.5 py-0.5 text-[11px] font-bold text-amber-950 shadow-[0_2px_10px_-2px_rgba(245,158,11,0.45)]">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-950 animate-pulse" />
          Menunggu Review Pengurus
        </span>
      );
    case "Ditolak":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 border border-red-700 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-[0_2px_10px_-2px_rgba(220,38,38,0.5)]">
          <span className="h-1.5 w-1.5 rounded-full bg-white" />
          Ditolak (Perlu Perbaikan)
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-200 border border-slate-300 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
          Belum Diunggah
        </span>
      );
  }
}

export default function DokumenKelolaView({ user }: DokumenKelolaViewProps) {
  const [dokumenList, setDokumenList] = useState<DokumenItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [pesanError, setPesanError] = useState<string | null>(null);
  const [pesanSukses, setPesanSukses] = useState<string | null>(null);

  // Form upload state
  const [jenisTerpilih, setJenisTerpilih] = useState<DokumenJenis>("KTP");
  const [fileTerpilih, setFileTerpilih] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [menghapusId, setMenghapusId] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : null;

  const muatDokumen = async () => {
    if (!token) return;
    setLoading(true);
    setPesanError(null);
    const res = await fetchDaftarDokumen(token);
    setLoading(false);
    if (res.success) {
      setDokumenList(res.data);
    } else {
      setPesanError(res.error?.message || "Gagal memuat daftar dokumen.");
    }
  };

  // Pemuatan awal menerapkan hasil di callback promise (bukan di body effect),
  // sehingga tidak memicu render berantai saat mount.
  useEffect(() => {
    if (!token) return;

    let aktif = true;
    fetchDaftarDokumen(token)
      .then((res) => {
        if (!aktif) return;
        if (res.success) {
          setDokumenList(res.data);
        } else {
          setPesanError(res.error?.message || "Gagal memuat daftar dokumen.");
        }
      })
      .catch(() => {
        if (aktif) setPesanError("Gagal memuat daftar dokumen.");
      })
      .finally(() => {
        if (aktif) setLoading(false);
      });

    return () => {
      aktif = false;
    };
  }, [token]);

  // Cari dokumen aktif per jenis wajib
  const dokumenKTP = dokumenList.find((d) => d.jenis === "KTP" && d.status_aktif);
  const dokumenKK = dokumenList.find((d) => d.jenis === "KK" && d.status_aktif);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validasi ukuran 5 MB
    if (file.size > 5 * 1024 * 1024) {
      setPesanError("Ukuran file melebihi batas maksimal 5 MB.");
      setFileTerpilih(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    // Validasi tipe MIME
    const allowedTypes = ["image/jpeg", "image/png", "application/pdf"];
    if (!allowedTypes.includes(file.type)) {
      setPesanError("Format file tidak didukung. Harap unggah file JPG, PNG, atau PDF.");
      setFileTerpilih(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setPesanError(null);
    setFileTerpilih(file);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      setPesanError("Sesi login Anda tidak ditemukan. Silakan masuk kembali.");
      return;
    }
    if (!fileTerpilih) {
      setPesanError("Silakan pilih file dokumen terlebih dahulu.");
      return;
    }

    setUploading(true);
    setPesanError(null);
    setPesanSukses(null);

    const res = await uploadDokumen(token, {
      file: fileTerpilih,
      jenis: jenisTerpilih,
      tujuan: "profil",
    });

    setUploading(false);

    if (res.success) {
      setPesanSukses(
        `Dokumen ${jenisTerpilih} berhasil diunggah! Berkas Anda akan segera diperiksa oleh pengurus koperasi.`,
      );
      setFileTerpilih(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      muatDokumen();
    } else {
      if (res.error?.code === "PROFILE_INCOMPLETE") {
        setPesanError("Profil data individu belum lengkap. Silakan lengkapi data kependudukan Anda terlebih dahulu.");
      } else if (res.error?.code === "MAX_DOKUMEN_EXCEEDED") {
        setPesanError("Batas maksimal 5 dokumen aktif tercapai. Hapus dokumen yang tidak terpakai.");
      } else {
        setPesanError(res.error?.message || "Gagal mengunggah dokumen.");
      }
    }
  };

  const handleHapusDokumen = async (idDokumen: number, jenis: string) => {
    if (!token) return;
    const konfirmasi = window.confirm(
      `Apakah Anda yakin ingin membatalkan dan menghapus unggahan dokumen ${jenis}?`,
    );
    if (!konfirmasi) return;

    setMenghapusId(idDokumen);
    setPesanError(null);
    setPesanSukses(null);

    const res = await hapusDokumen(token, idDokumen);
    setMenghapusId(null);

    if (res.success) {
      setPesanSukses(`Dokumen ${jenis} berhasil dihapus.`);
      muatDokumen();
    } else {
      setPesanError(res.error?.message || "Gagal menghapus dokumen.");
    }
  };

  const profilLengkap = Boolean(user?.individu);

  return (
    <div className="space-y-6">
      {/* Alert Kelengkapan Profil */}
      {!profilLengkap && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-amber-900">
              Perhatian: Data Individu Belum Lengkap
            </h3>
            <p className="text-xs text-amber-700 leading-relaxed">
              Sebelum mengunggah dokumen wajib, pastikan Anda telah melengkapi Data Individu (NIK, Nama, Tempat/Tanggal Lahir, Alamat).
            </p>
          </div>
          <Link
            href="/dashboard/individu?from=umum"
            className="inline-flex items-center justify-center rounded-lg bg-amber-400 border border-amber-500 px-3.5 py-2 text-xs font-bold text-amber-950 hover:bg-amber-500 transition shrink-0 shadow-xs"
          >
            Lengkapi Data Individu →
          </Link>
        </div>
      )}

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

      {/* Header Penjelasan */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 mb-2">
              Persyaratan Pendaftaran Anggota
            </div>
            <h2 className="text-xl font-semibold text-slate-900">
              Dokumen & Berkas Pendukung
            </h2>
            <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed">
              Koperasi mewajibkan pengunggahan <strong>KTP</strong> dan <strong>Kartu Keluarga (KK)</strong> asli yang jelas dan terbaca. Pengurus akan memeriksa keaslian dan kesesuaian data dokumen sebelum permohonan pendaftaran anggota dapat diajukan.
            </p>
          </div>
          <div className="shrink-0">
            <Link
              href="/dashboard/pendaftaran"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 transition"
            >
              <span>Alur Pendaftaran Anggota</span>
              <span>→</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Ringkasan Dokumen Wajib (2 Kartu Utama: KTP & KK) */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Kartu KTP */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 flex flex-col justify-between">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Dokumen Wajib #1
              </span>
              {renderStatusBadge(dokumenKTP?.status)}
            </div>
            <h3 className="text-base font-semibold text-slate-900">
              Kartu Tanda Penduduk (e-KTP)
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              NIK pada e-KTP harus sesuai dengan NIK yang Anda daftarkan di Data Individu.
            </p>
            {dokumenKTP?.catatan_verifikasi && (
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
                <span className="font-medium text-slate-700">Catatan Pengurus:</span>
                <p className="text-slate-600">{dokumenKTP.catatan_verifikasi}</p>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
            {dokumenKTP ? (
              <>
                <div className="text-[11px] text-slate-400">
                  Diunggah: {formatTanggalIndonesia(dokumenKTP.created_at)}
                </div>
                <div className="flex items-center gap-2">
                  {dokumenKTP.url_preview && (
                    <a
                      href={dokumenKTP.url_preview}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
                    >
                      Lihat Berkas ↗
                    </a>
                  )}
                  {dokumenKTP.status === "Pending" && (
                    <button
                      onClick={() => handleHapusDokumen(dokumenKTP.id_dokumen, "KTP")}
                      disabled={menghapusId === dokumenKTP.id_dokumen}
                      className="inline-flex items-center rounded-lg border border-red-700 bg-red-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-red-700 transition disabled:opacity-50"
                    >
                      {menghapusId === dokumenKTP.id_dokumen ? "Menghapus..." : "Hapus"}
                    </button>
                  )}
                </div>
              </>
            ) : (
              <span className="text-xs text-amber-700 font-medium">
                Belum diunggah. Silakan unggah di formulir bawah.
              </span>
            )}
          </div>
        </div>

        {/* Kartu KK */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 flex flex-col justify-between">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Dokumen Wajib #2
              </span>
              {renderStatusBadge(dokumenKK?.status)}
            </div>
            <h3 className="text-base font-semibold text-slate-900">
              Kartu Keluarga (KK)
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Nama lengkap dan data keluarga harus jelas dan tidak buram/terpotong.
            </p>
            {dokumenKK?.catatan_verifikasi && (
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
                <span className="font-medium text-slate-700">Catatan Pengurus:</span>
                <p className="text-slate-600">{dokumenKK.catatan_verifikasi}</p>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
            {dokumenKK ? (
              <>
                <div className="text-[11px] text-slate-400">
                  Diunggah: {formatTanggalIndonesia(dokumenKK.created_at)}
                </div>
                <div className="flex items-center gap-2">
                  {dokumenKK.url_preview && (
                    <a
                      href={dokumenKK.url_preview}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
                    >
                      Lihat Berkas ↗
                    </a>
                  )}
                  {dokumenKK.status === "Pending" && (
                    <button
                      onClick={() => handleHapusDokumen(dokumenKK.id_dokumen, "KK")}
                      disabled={menghapusId === dokumenKK.id_dokumen}
                      className="inline-flex items-center rounded-lg border border-red-700 bg-red-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-red-700 transition disabled:opacity-50"
                    >
                      {menghapusId === dokumenKK.id_dokumen ? "Menghapus..." : "Hapus"}
                    </button>
                  )}
                </div>
              </>
            ) : (
              <span className="text-xs text-amber-700 font-medium">
                Belum diunggah. Silakan unggah di formulir bawah.
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Formulir Upload Dokumen */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
        <div className="border-b border-slate-100 pb-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Formulir Unggah Dokumen
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Pilih jenis berkas dan unggah file dalam format JPG, JPEG, PNG, atau PDF (maksimal 5 MB).
          </p>
        </div>

        <form onSubmit={handleUploadSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Pilihan Jenis Dokumen */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                Jenis Dokumen <span className="text-rose-500">*</span>
              </label>
              <select
                value={jenisTerpilih}
                onChange={(e) => setJenisTerpilih(e.target.value as DokumenJenis)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-hidden"
              >
                {JENIS_DOKUMEN_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label} {opt.wajib ? "(Wajib)" : "(Opsional)"}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500">
                {JENIS_DOKUMEN_OPTIONS.find((o) => o.value === jenisTerpilih)?.deskripsi}
              </p>
            </div>

            {/* Input File */}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                Pilih Berkas File <span className="text-rose-500">*</span>
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                onChange={handleFileChange}
                disabled={!profilLengkap || uploading}
                className="w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200 cursor-pointer disabled:opacity-50"
              />
              {fileTerpilih ? (
                <p className="text-[11px] text-emerald-600 font-medium">
                  Terpilih: {fileTerpilih.name} ({formatUkuranFile(fileTerpilih.size)})
                </p>
              ) : (
                <p className="text-[11px] text-slate-400">
                  Format: JPG, PNG, PDF. Maksimal 5 MB.
                </p>
              )}
            </div>
          </div>

          <div className="pt-2 flex items-center justify-between">
            <div className="text-[11px] text-slate-500">
              * Mengunggah jenis yang sama akan otomatis memperbarui berkas sebelumnya.
            </div>
            <button
              type="submit"
              disabled={!profilLengkap || !fileTerpilih || uploading}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {uploading ? (
                <>
                  <span className="h-3 w-3 animate-spin rounded-full border border-white border-t-transparent" />
                  <span>Mengunggah...</span>
                </>
              ) : (
                <span>Unggah Dokumen</span>
              )}
            </button>
          </div>
        </form>
      </section>

      {/* Tabel Daftar Semua Dokumen Pengguna */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Daftar Dokumen Anda
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Riwayat dokumen yang telah Anda unggah ke sistem koperasi
            </p>
          </div>
          <button
            onClick={muatDokumen}
            className="text-xs text-slate-600 hover:text-slate-900 font-medium"
          >
            Segarkan ⟳
          </button>
        </div>

        {loading ? (
          <div className="py-8 text-center text-xs text-slate-400">
            <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-slate-400 border-t-transparent mr-2" />
            Memuat dokumen...
          </div>
        ) : dokumenList.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
            Belum ada dokumen yang diunggah. Silakan unggah KTP dan KK Anda di formulir di atas.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 uppercase font-semibold text-[10px] tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-3 px-3">Jenis Dokumen</th>
                  <th className="py-3 px-3">Status Verifikasi</th>
                  <th className="py-3 px-3">Status Berkas</th>
                  <th className="py-3 px-3">Tanggal Unggah</th>
                  <th className="py-3 px-3">Catatan Verifikasi</th>
                  <th className="py-3 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dokumenList.map((doc) => (
                  <tr key={doc.id_dokumen} className="hover:bg-slate-50/50">
                    <td className="py-3 px-3 font-medium text-slate-900">
                      {doc.jenis}
                    </td>
                    <td className="py-3 px-3">
                      {renderStatusBadge(doc.status)}
                    </td>
                    <td className="py-3 px-3">
                      {doc.status_aktif ? (
                        <span className="inline-block rounded-full border border-emerald-600 px-2.5 py-0.5 text-[10px] font-bold bg-emerald-500 text-white">
                          Aktif
                        </span>
                      ) : (
                        <span className="inline-block rounded-full border border-slate-300 px-2.5 py-0.5 text-[10px] font-bold bg-slate-200 text-slate-700">
                          Arsip / Diganti
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-slate-500 whitespace-nowrap">
                      {formatTanggalIndonesia(doc.created_at)}
                    </td>
                    <td className="py-3 px-3 text-slate-600 max-w-xs truncate">
                      {doc.catatan_verifikasi || "-"}
                    </td>
                    <td className="py-3 px-3 text-right space-x-2 whitespace-nowrap">
                      {doc.url_preview && (
                        <a
                          href={doc.url_preview}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center text-slate-700 hover:text-slate-900 font-medium underline"
                        >
                          Pratinjau ↗
                        </a>
                      )}
                      {doc.status === "Pending" && (
                        <button
                          onClick={() => handleHapusDokumen(doc.id_dokumen, doc.jenis)}
                          disabled={menghapusId === doc.id_dokumen}
                          className="text-rose-600 hover:text-rose-800 font-medium ml-2"
                        >
                          {menghapusId === doc.id_dokumen ? "..." : "Hapus"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

