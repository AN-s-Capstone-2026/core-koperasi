"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import PengurusShell from "../_components/PengurusShell";
import {
  AlertBox,
  BukanPengurusCard,
  FullPageSpinner,
  InlineSpinner,
} from "../_components/PengurusStates";
import { usePengurusSession } from "../_hooks/usePengurusSession";
import {
  fetchDaftarDokumen,
  fetchDokumenById,
  verifikasiDokumen,
} from "@/lib/dokumen";
import type { DokumenItem, DokumenJenis } from "@/types/dokumen";

function formatTanggal(iso?: string | null): string {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function formatUkuran(byte?: number): string {
  if (!byte || byte <= 0) return "—";
  if (byte < 1024) return `${byte} B`;
  if (byte < 1024 * 1024) return `${(byte / 1024).toFixed(1)} KB`;
  return `${(byte / (1024 * 1024)).toFixed(2)} MB`;
}

function renderStatusBadge(status: string) {
  switch (status) {
    case "Diterima":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          Diterima
        </span>
      );
    case "Pending":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
          Menunggu Review
        </span>
      );
    case "Ditolak":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
          <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
          Ditolak
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-xs font-medium text-slate-600">
          {status}
        </span>
      );
  }
}

export default function PengurusVerifikasiDokumenPage() {
  const session = usePengurusSession();
  const [dokumenList, setDokumenList] = useState<DokumenItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [galat, setGalat] = useState<string | null>(null);
  const [sukses, setSukses] = useState<string | null>(null);

  // Filter
  const [filterStatus, setFilterStatus] = useState<string>("Semua");
  const [filterJenis, setFilterJenis] = useState<string>("Semua");

  // Aksi verifikasi
  const [memprosesId, setMemprosesId] = useState<number | null>(null);

  // Dialog tolak
  const [dialogTolak, setDialogTolak] = useState(false);
  const [targetTolakId, setTargetTolakId] = useState<number | null>(null);
  const [alasanTolak, setAlasanTolak] = useState("");
  const [errorAlasan, setErrorAlasan] = useState<string | null>(null);

  // Cari ID Dokumen manual
  const [inputSearchId, setInputSearchId] = useState("");
  const [searchingId, setSearchingId] = useState(false);

  const muatData = async (maxScanId = 50) => {
    const token = localStorage.getItem("access_token");
    if (!token) return;

    setLoading(true);
    setGalat(null);

    const docMap = new Map<number, DokumenItem>();

    // 1. Ambil dokumen milik akun saat ini
    const res = await fetchDaftarDokumen(token);
    if (res.success && res.data) {
      res.data.forEach((d) => docMap.set(d.id_dokumen, d));
    }

    // 2. Karena endpoint GET /dokumen bawaan backend hanya me-list dokumen milik user pemanggil,
    // pengurus memerlukan pemindaian dokumen pemohon lain via GET /dokumen/:id.
    // Kita pindai ID dokumen (1..maxScanId) secara paralel.
    try {
      const probeIds = Array.from({ length: maxScanId }, (_, i) => i + 1);
      const probeResults = await Promise.all(
        probeIds.map((id) => fetchDokumenById(token, id)),
      );

      probeResults.forEach((result) => {
        if (result.success && result.data) {
          docMap.set(result.data.id_dokumen, result.data);
        }
      });
    } catch {
      // Abaikan galat probing
    }

    const mergedList = Array.from(docMap.values());
    mergedList.sort((a, b) => b.id_dokumen - a.id_dokumen);

    setDokumenList(mergedList);
    setLoading(false);
  };

  useEffect(() => {
    if (session.loading) return;
    muatData();
  }, [session.loading]);

  // Handler Cari Dokumen Tertentu berdasarkan ID
  const handleCariDokumen = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem("access_token");
    if (!token) return;

    const id = Number(inputSearchId.trim());
    if (!id || id <= 0) {
      setGalat("Masukkan ID Dokumen yang valid.");
      return;
    }

    setSearchingId(true);
    setGalat(null);
    setSukses(null);

    const res = await fetchDokumenById(token, id);
    setSearchingId(false);

    if (res.success && res.data) {
      const doc = res.data;
      setDokumenList((prev) => {
        const ada = prev.some((d) => d.id_dokumen === doc.id_dokumen);
        if (ada) {
          return prev.map((d) => (d.id_dokumen === doc.id_dokumen ? doc : d));
        }
        return [doc, ...prev];
      });
      setSukses(`Dokumen #${id} (${doc.jenis}) berhasil ditemukan.`);
      setInputSearchId("");
    } else {
      const errMsg = !res.success ? res.error?.message : `Dokumen #${id} tidak ditemukan.`;
      setGalat(errMsg || `Dokumen #${id} tidak ditemukan.`);
    }
  };

  // Handler Verifikasi Terima (Diterima)
  const handleSetujuiDokumen = async (idDokumen: number) => {
    const token = localStorage.getItem("access_token");
    if (!token) return;

    setGalat(null);
    setSukses(null);
    setMemprosesId(idDokumen);

    const res = await verifikasiDokumen(token, idDokumen, "Diterima");
    setMemprosesId(null);

    if (res.success) {
      setSukses(`Dokumen #${idDokumen} berhasil diverifikasi (Status: Diterima). Calon anggota kini dapat melanjutkan pendaftaran.`);
      // Update list di state
      setDokumenList((prev) =>
        prev.map((d) =>
          d.id_dokumen === idDokumen ? { ...d, status: "Diterima" } : d,
        ),
      );
    } else {
      setGalat(res.error?.message || "Gagal memverifikasi dokumen.");
    }
  };

  // Handler Buka Dialog Tolak
  const handleBukaDialogTolak = (idDokumen: number) => {
    setTargetTolakId(idDokumen);
    setAlasanTolak("");
    setErrorAlasan(null);
    setDialogTolak(true);
  };

  // Handler Konfirmasi Tolak Dokumen
  const handleKonfirmasiTolak = async () => {
    const token = localStorage.getItem("access_token");
    if (!token || !targetTolakId) return;

    if (!alasanTolak.trim()) {
      setErrorAlasan("Alasan penolakan dokumen wajib diisi.");
      return;
    }

    setGalat(null);
    setSukses(null);
    setMemprosesId(targetTolakId);

    const res = await verifikasiDokumen(
      token,
      targetTolakId,
      "Ditolak",
      alasanTolak.trim(),
    );
    setMemprosesId(null);

    if (res.success) {
      setDialogTolak(false);
      setSukses(`Dokumen #${targetTolakId} telah ditolak. Pemohon akan diminta mengunggah ulang.`);
      setDokumenList((prev) =>
        prev.map((d) =>
          d.id_dokumen === targetTolakId
            ? { ...d, status: "Ditolak", catatan_verifikasi: alasanTolak.trim() }
            : d,
        ),
      );
    } else {
      setErrorAlasan(res.error?.message || "Gagal menolak dokumen.");
    }
  };

  // Filter dokumen yang ditampilkan
  const dokumenFiltered = dokumenList.filter((d) => {
    if (filterStatus !== "Semua" && d.status !== filterStatus) return false;
    if (filterJenis !== "Semua" && d.jenis !== filterJenis) return false;
    return true;
  });

  if (session.loading) {
    return <FullPageSpinner />;
  }

  return (
    <PengurusShell
      session={session}
      activeId="dokumen"
      title="Verifikasi Dokumen"
      subtitle="Tinjau dan sahkan dokumen identitas (e-KTP, KK, dan berkas pendukung) pemohon"
    >
      <div className="space-y-6">
        {/* Banner Edukasi Alur KYC */}
        <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 flex items-start gap-3">
          <span className="text-blue-600 text-base mt-0.5 font-bold">ℹ</span>
          <div className="space-y-1 text-xs">
            <h3 className="font-semibold text-blue-900">
              Alur Verifikasi Dokumen Kependudukan (Tahap 1 KYC)
            </h3>
            <p className="text-blue-700 leading-relaxed">
              Berdasarkan aturan backend koperasi, calon anggota hanya dapat mengajukan permohonan keanggotaan apabila dokumen identitas wajib (e-KTP dan Kartu Keluarga) telah diverifikasi dan disetujui (status <strong>Diterima</strong>) oleh pengurus di menu ini.
            </p>
          </div>
        </div>

        {/* Notifikasi Pesan Sukses / Galat */}
        {sukses && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-medium text-emerald-800 flex items-center justify-between">
            <span>✓ {sukses}</span>
            <button
              onClick={() => setSukses(null)}
              className="text-emerald-600 hover:text-emerald-900 font-bold ml-2"
            >
              ✕
            </button>
          </div>
        )}

        {galat && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-medium text-rose-800 flex items-center justify-between">
            <span>⚠ {galat}</span>
            <button
              onClick={() => setGalat(null)}
              className="text-rose-600 hover:text-rose-900 font-bold ml-2"
            >
              ✕
            </button>
          </div>
        )}

        {/* Bar Pencarian Dokumen Berdasarkan ID & Filter */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          {/* Form Pencarian ID */}
          <form onSubmit={handleCariDokumen} className="flex items-center gap-2">
            <input
              type="number"
              placeholder="Cari ID Dokumen (mis. 8, 9)..."
              value={inputSearchId}
              onChange={(e) => setInputSearchId(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-900 w-56"
            />
            <button
              type="submit"
              disabled={searchingId || !inputSearchId.trim()}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 transition disabled:opacity-50"
            >
              {searchingId ? "Mencari..." : "Cari Dokumen"}
            </button>
          </form>

          {/* Filter Dropdown */}
          <div className="flex items-center gap-3 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">Status:</span>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-1 focus:ring-slate-900"
              >
                <option value="Semua">Semua Status</option>
                <option value="Pending">Menunggu Review (Pending)</option>
                <option value="Diterima">Diterima</option>
                <option value="Ditolak">Ditolak</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">Jenis:</span>
              <select
                value={filterJenis}
                onChange={(e) => setFilterJenis(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-1 focus:ring-slate-900"
              >
                <option value="Semua">Semua Jenis</option>
                <option value="KTP">e-KTP</option>
                <option value="KK">Kartu Keluarga (KK)</option>
                <option value="NPWP">NPWP</option>
                <option value="Pas_Foto">Pas Foto</option>
                <option value="Lainnya">Lainnya</option>
              </select>
            </div>

            <button
              onClick={() => muatData(50)}
              disabled={loading}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50 transition"
              title="Muat Ulang"
            >
              ↻ Segarkan
            </button>
          </div>
        </div>

        {/* Tabel / Daftar Dokumen Verifikasi */}
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="border-b border-slate-100 p-4 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Antrean Berkas Dokumen Persyaratan
            </h3>
            <span className="text-xs text-slate-500">
              Total {dokumenFiltered.length} berkas
            </span>
          </div>

          {loading ? (
            <div className="py-12 flex justify-center">
              <InlineSpinner label="Memuat berkas dokumen..." />
            </div>
          ) : dokumenFiltered.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400 space-y-2">
              <p>Tidak ada dokumen yang sesuai dengan filter.</p>
              <p className="text-[11px] text-slate-400">
                Gunakan kotak pencarian di atas jika ingin memuat ID dokumen tertentu.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {dokumenFiltered.map((dok) => (
                <div
                  key={dok.id_dokumen}
                  className="p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4 hover:bg-slate-50/60 transition"
                >
                  {/* Info Dokumen */}
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-xs font-bold text-slate-900 bg-slate-100 border border-slate-200 rounded px-1.5 py-0.5">
                        #{dok.id_dokumen}
                      </span>
                      <span className="font-semibold text-sm text-slate-900">
                        {dok.jenis === "KTP"
                          ? "Kartu Tanda Penduduk (e-KTP)"
                          : dok.jenis === "KK"
                          ? "Kartu Keluarga (KK)"
                          : dok.jenis}
                      </span>
                      {renderStatusBadge(dok.status)}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span>
                        Nama File:{" "}
                        <strong className="text-slate-700">
                          {dok.nama_file || "—"}
                        </strong>
                      </span>
                      <span>Ukuran: {formatUkuran(dok.ukuran_byte)}</span>
                      <span>Diunggah: {formatTanggal(dok.created_at)}</span>
                    </div>

                    {dok.catatan_verifikasi && (
                      <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200/80 rounded px-2.5 py-1">
                        Catatan pengurus: {dok.catatan_verifikasi}
                      </p>
                    )}
                  </div>

                  {/* Aksi Dokumen */}
                  <div className="flex items-center gap-2 shrink-0">
                    {dok.url_preview ? (
                      <a
                        href={dok.url_preview}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition shadow-2xs"
                      >
                        <span>Pratinjau Berkas</span>
                        <span>↗</span>
                      </a>
                    ) : (
                      <span className="text-xs text-slate-400 italic">
                        Pratinjau tidak ada
                      </span>
                    )}

                    {dok.status === "Pending" && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleSetujuiDokumen(dok.id_dokumen)}
                          disabled={memprosesId === dok.id_dokumen}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 transition disabled:opacity-50"
                        >
                          {memprosesId === dok.id_dokumen
                            ? "Memproses..."
                            : "✓ Verifikasi (Diterima)"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleBukaDialogTolak(dok.id_dokumen)}
                          disabled={memprosesId === dok.id_dokumen}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 transition disabled:opacity-50"
                        >
                          ✕ Tolak
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Dialog Modal Tolak Dokumen */}
      {dialogTolak && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Tolak Dokumen #{targetTolakId}
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Tuliskan alasan penolakan berkas agar calon anggota dapat memperbaiki dan mengunggah ulang dokumen yang benar.
            </p>

            <div className="space-y-1">
              <textarea
                value={alasanTolak}
                onChange={(e) => {
                  setAlasanTolak(e.target.value);
                  setErrorAlasan(null);
                }}
                rows={3}
                placeholder="Misal: Foto KTP buram, nomor NIK terpotong, atau dokumen bukan e-KTP asli..."
                className="w-full rounded-lg border border-slate-300 p-3 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-900"
              />
              {errorAlasan && (
                <p className="text-xs text-rose-600">{errorAlasan}</p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDialogTolak(false)}
                disabled={memprosesId !== null}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleKonfirmasiTolak}
                disabled={memprosesId !== null || !alasanTolak.trim()}
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-700 transition disabled:opacity-50"
              >
                {memprosesId !== null ? "Menyimpan..." : "Tolak Dokumen"}
              </button>
            </div>
          </div>
        </div>
      )}
    </PengurusShell>
  );
}
