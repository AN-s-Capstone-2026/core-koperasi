"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

import {
  AlertBox,
  InlineSpinner,
  StatusBadge,
} from "@/app/dashboard/pengurus/_components/PengurusStates";
import {
  fetchDetailPendaftaranPengurus,
  fetchDaftarJenisAnggota,
  mulaiReviewPendaftaran,
  setujuiPendaftaranAnggota,
  tolakPendaftaranAnggota,
} from "@/lib/pendaftaran";
import { verifikasiDokumen } from "@/lib/dokumen";
import { fetchRiwayatPendaftaran } from "@/lib/audit-keputusan";
import {
  formatLabelAksi,
  formatRingkasJson,
} from "@/lib/audit-keputusan-helpers";
import {
  adalahJenisAnggotaLuarBiasa,
  MAX_ALASAN_PENGECUALIAN,
  terjemahkanErrorPersetujuanPendaftaran,
  validasiPersetujuanPendaftaran,
} from "@/lib/pendaftaran-helpers";
import type { PendaftaranRiwayatItem } from "@/types/audit-keputusan";
import type {
  JenisAnggota,
  PendaftaranAnggotaDetail,
} from "@/types/pendaftaran";

function formatTanggal(iso?: string | null): string {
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

function formatWaktu(iso?: string | null): string {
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

function formatUkuran(byte: number): string {
  if (byte < 1024) return `${byte} B`;
  if (byte < 1024 * 1024) return `${Math.round(byte / 1024)} KB`;
  return `${(byte / (1024 * 1024)).toFixed(1)} MB`;
}

interface DetailPendaftaranWorkspaceProps {
  backHref?: string;
  anggotaHref?: string;
}

export function DetailPendaftaranWorkspace({
  backHref = "/dashboard/pengurus/pendaftaran",
  anggotaHref = "/dashboard/pengurus/anggota",
}: DetailPendaftaranWorkspaceProps) {
  const params = useParams<{ id: string }>();
  const idPendaftaran = Number(params?.id);

  const [detail, setDetail] = useState<PendaftaranAnggotaDetail | null>(null);
  const [jenisAnggotaList, setJenisAnggotaList] = useState<JenisAnggota[]>([]);
  const [selectedJenisId, setSelectedJenisId] = useState<number | null>(null);
  const [riwayatList, setRiwayatList] = useState<PendaftaranRiwayatItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [galat, setGalat] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [memproses, setMemproses] = useState(false);
  const [pesanError, setPesanError] = useState<string | null>(null);
  const [pesanSukses, setPesanSukses] = useState<string | null>(null);

  // Dialog Tolak
  const [dialogTolak, setDialogTolak] = useState(false);
  const [alasan, setAlasan] = useState("");
  const [errorAlasan, setErrorAlasan] = useState<string | null>(null);

  // Dialog Setujui & Pilih Role
  const [dialogSetujui, setDialogSetujui] = useState(false);
  const [alasanPengecualian, setAlasanPengecualian] = useState("");
  const [errorSetujui, setErrorSetujui] = useState<string | null>(null);

  useEffect(() => {
    let batal = false;

    void (async () => {
      const token = localStorage.getItem("access_token");
      if (!token || !Number.isFinite(idPendaftaran)) return;

      setLoading(true);
      const [resDetail, resJenis, resRiwayat] = await Promise.all([
        fetchDetailPendaftaranPengurus(token, idPendaftaran),
        fetchDaftarJenisAnggota(token),
        fetchRiwayatPendaftaran(token, idPendaftaran),
      ]);

      if (batal) return;
      setGalat(null);

      if (resRiwayat.success) {
        setRiwayatList(resRiwayat.data);
      } else {
        setRiwayatList([]);
      }

      if (!resDetail.success) {
        setGalat(
          resDetail.error.message || "Data pendaftaran tidak ditemukan.",
        );
        setDetail(null);
        setLoading(false);
        return;
      }

      if (!resDetail.data) {
        setGalat("Data pendaftaran tidak ditemukan.");
        setDetail(null);
        setLoading(false);
        return;
      }

      setDetail(resDetail.data);

      if (resJenis.success && resJenis.data) {
        const aktifJenis = resJenis.data.filter((j) => j.status === "Aktif");
        const daftarJenis = aktifJenis.length > 0 ? aktifJenis : resJenis.data;
        setJenisAnggotaList(daftarJenis);
        // Default role selection ke id_jenis_anggota permohonan (jika aktif) atau opsi pertama
        const cocokDiajukan = daftarJenis.find(
          (j) => j.id_jenis_anggota === resDetail.data.id_jenis_anggota,
        );
        if (cocokDiajukan) {
          setSelectedJenisId(cocokDiajukan.id_jenis_anggota);
        } else if (daftarJenis.length > 0) {
          setSelectedJenisId(daftarJenis[0].id_jenis_anggota);
        }
      }

      setLoading(false);
    })();

    return () => {
      batal = true;
    };
  }, [idPendaftaran, reloadKey]);

  const muatUlang = () => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  };

  // Handler Mulai Review (In_Review)
  const handleMulaiReview = async () => {
    const token = localStorage.getItem("access_token");
    if (!token || !detail) return;

    setPesanError(null);
    setPesanSukses(null);
    setMemproses(true);

    const res = await mulaiReviewPendaftaran(token, detail.id_pendaftaran);
    setMemproses(false);

    if (res.success) {
      setPesanSukses(
        "Status pendaftaran diubah menjadi 'Sedang Ditinjau'. Anda dapat melakukan verifikasi berkas dan memberi keputusan.",
      );
      muatUlang();
    } else {
      setPesanError(res.error?.message || "Gagal mengubah status pendaftaran.");
    }
  };

  // Handler Buka Modal Setujui
  const handleBukaModalSetujui = () => {
    setPesanError(null);
    setPesanSukses(null);
    setErrorSetujui(null);
    setAlasanPengecualian("");
    if (!selectedJenisId && jenisAnggotaList.length > 0) {
      setSelectedJenisId(jenisAnggotaList[0].id_jenis_anggota);
    }
    setDialogSetujui(true);
  };

  // Handler Verifikasi Dokumen Tunggal (Pengurus)
  const handleVerifikasiDokumenTunggal = async (
    idDokumen: number,
    status: "Diterima" | "Ditolak",
  ) => {
    const token = localStorage.getItem("access_token");
    if (!token) return;

    let catatan: string | undefined = undefined;
    if (status === "Ditolak") {
      const inputCatatan = window.prompt("Masukkan alasan penolakan dokumen:");
      if (!inputCatatan || !inputCatatan.trim()) {
        alert("Alasan penolakan dokumen wajib diisi.");
        return;
      }
      catatan = inputCatatan.trim();
    }

    setPesanError(null);
    setPesanSukses(null);
    setMemproses(true);

    const res = await verifikasiDokumen(token, idDokumen, status, catatan);
    setMemproses(false);

    if (res.success) {
      setPesanSukses(`Dokumen berhasil ditandai sebagai '${status}'.`);
      muatUlang();
    } else {
      setPesanError(res.error?.message || "Gagal memverifikasi dokumen.");
    }
  };

  const jenisTerpilihObj =
    jenisAnggotaList.find((j) => j.id_jenis_anggota === selectedJenisId) ??
    null;
  const perluAlasanPengecualian = adalahJenisAnggotaLuarBiasa(
    jenisTerpilihObj?.nama_jenis,
  );

  // Handler Konfirmasi Setujui & Tentukan Role (Skenario A - Persetujuan Satu Pintu)
  const handleKonfirmasiSetujui = async () => {
    const token = localStorage.getItem("access_token");
    if (!token || !detail) return;

    const validasi = validasiPersetujuanPendaftaran({
      idJenisAnggotaFinal: selectedJenisId,
      namaJenisFinal: jenisTerpilihObj?.nama_jenis,
      alasanPengecualian,
    });
    if (!validasi.ok) {
      setErrorSetujui(validasi.message);
      return;
    }

    setErrorSetujui(null);
    setPesanError(null);
    setPesanSukses(null);
    setMemproses(true);

    // Pada Skenario A: Verifikasi otomatis seluruh dokumen yang masih Pending menjadi Diterima
    if (detail.dokumen && detail.dokumen.length > 0) {
      for (const dok of detail.dokumen) {
        if (dok.status === "Pending") {
          await verifikasiDokumen(token, dok.id_dokumen, "Diterima").catch(
            () => null,
          );
        }
      }
    }

    const res = await setujuiPendaftaranAnggota(
      token,
      detail.id_pendaftaran,
      detail.status,
      validasi.payload,
    );
    setMemproses(false);

    if (!res.success) {
      setErrorSetujui(
        terjemahkanErrorPersetujuanPendaftaran(
          res.error.code,
          res.error.message,
        ),
      );
      return;
    }

    if (res.data) {
      setDialogSetujui(false);
      const namaRoleTerpilih =
        jenisTerpilihObj?.nama_jenis || "Anggota";
      setPesanSukses(
        `Pendaftaran berhasil disetujui! Nomor Anggota baru: ${res.data.no_anggota}. Seluruh dokumen disahkan, dan kategori keanggotaan final ditetapkan sebagai "${namaRoleTerpilih}".`,
      );
      muatUlang();
    }
  };

  // Handler Buka Modal Tolak
  const handleBukaModalTolak = () => {
    setAlasan("");
    setErrorAlasan(null);
    setPesanError(null);
    setPesanSukses(null);
    setDialogTolak(true);
  };

  // Handler Konfirmasi Tolak
  const handleKonfirmasiTolak = async () => {
    const token = localStorage.getItem("access_token");
    if (!token || !detail) return;

    const trimmed = alasan.trim();
    if (!trimmed) {
      setErrorAlasan(
        "Alasan penolakan wajib diisi agar pemohon mengetahui perbaikan yang diperlukan.",
      );
      return;
    }
    if (trimmed.length > 500) {
      setErrorAlasan("Alasan penolakan maksimal 500 karakter.");
      return;
    }

    setMemproses(true);
    setErrorAlasan(null);

    const res = await tolakPendaftaranAnggota(
      token,
      detail.id_pendaftaran,
      detail.status,
      trimmed,
    );
    setMemproses(false);

    if (res.success) {
      setDialogTolak(false);
      setPesanSukses(
        "Permohonan pendaftaran telah ditolak dan catatan telah dikirim ke pemohon.",
      );
      muatUlang();
    } else {
      setErrorAlasan(
        res.error?.message || "Gagal menolak permohonan pendaftaran.",
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Tombol Kembali & Refresh */}
      <div className="flex items-center justify-between gap-3">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition"
        >
          <span>←</span>
          <span>Kembali ke Daftar Permohonan</span>
        </Link>
        <button
          type="button"
          onClick={muatUlang}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 transition"
        >
          ↻ Muat Ulang
        </button>
      </div>

      {pesanSukses && <AlertBox tone="success">{pesanSukses}</AlertBox>}
      {pesanError && <AlertBox tone="error">{pesanError}</AlertBox>}
      {galat && <AlertBox tone="error">{galat}</AlertBox>}

      {loading ? (
        <InlineSpinner label="Memuat rincian formulir pendaftaran..." />
      ) : !detail ? (
        <section className="rounded-xl border border-slate-200 bg-white p-12 text-center text-xs text-slate-500 shadow-xs">
          Permohonan pendaftaran tidak ditemukan atau telah dihapus.
        </section>
      ) : (
        <div className="space-y-6">
          {/* Header Identitas Formulir */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-slate-400 font-semibold">
                  {detail.no_pendaftaran}
                </span>
                <span className="text-slate-300">·</span>
                <span className="text-xs text-slate-500">
                  Diajukan {formatWaktu(detail.tanggal_submit)}
                </span>
              </div>
              <h1 className="text-xl font-bold text-slate-900 mt-1">
                {detail.nama_pendaftar}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Kategori terdaftar:{" "}
                <span className="font-medium text-slate-800">
                  {detail.nama_jenis || "Anggota Biasa"}
                </span>
              </p>
            </div>
            <div>
              <StatusBadge status={detail.status} />
            </div>
          </section>

          {/* Banner Status Keputusan Khusus */}
          {detail.status === "Approved" && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-5 text-xs text-emerald-900 space-y-2">
              <div className="flex items-center gap-2 font-bold text-emerald-800 text-sm">
                <span>✓ Pendaftaran Telah Disetujui</span>
              </div>
              <p className="leading-relaxed">
                Pemohon telah disahkan menjadi anggota koperasi dengan kategori{" "}
                <strong>{detail.nama_jenis_final || detail.nama_jenis}</strong>{" "}
                pada {formatTanggal(detail.tanggal_verifikasi)}.
              </p>
              {anggotaHref ? (
                <div className="pt-2">
                  <Link
                    href={anggotaHref}
                    className="inline-flex items-center gap-1.5 font-semibold text-emerald-800 hover:text-emerald-950 underline"
                  >
                    Buka Data Anggota di Buku Anggota →
                  </Link>
                </div>
              ) : null}
            </div>
          )}

          {detail.status === "Rejected" && (
            <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-5 text-xs text-rose-900 space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-rose-800 text-sm">
                <span>✕ Permohonan Pendaftaran Ditolak</span>
              </div>
              <p className="leading-relaxed">
                Permohonan ini ditolak pada{" "}
                {formatTanggal(detail.tanggal_verifikasi)}.
              </p>
              {detail.catatan_pengurus && (
                <div className="rounded-lg bg-white/70 border border-rose-200 p-3 mt-2 text-rose-900 font-medium">
                  <span className="block text-[11px] text-rose-500 font-semibold mb-0.5">
                    Alasan Penolakan:
                  </span>
                  &ldquo;{detail.catatan_pengurus}&rdquo;
                </div>
              )}
            </div>
          )}

          {/* Grid: Identitas & Dokumen Terlampir */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Kolom Kiri: Data Kependudukan Pemohon */}
            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">
                  Data Identitas Kependudukan
                </h2>
                <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                  Terverifikasi
                </span>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3.5 text-xs">
                <div>
                  <dt className="text-slate-400 text-[11px]">Nama Lengkap</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {detail.nama_pendaftar || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400 text-[11px]">NIK (KTP)</dt>
                  <dd className="font-mono font-medium text-slate-900 mt-0.5">
                    {detail.nik || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400 text-[11px]">
                    Tempat, Tanggal Lahir
                  </dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {[detail.tempat_lahir, formatTanggal(detail.tanggal_lahir)]
                      .filter(Boolean)
                      .join(", ") || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400 text-[11px]">Jenis Kelamin</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {detail.jenis_kelamin === "L"
                      ? "Laki-laki"
                      : detail.jenis_kelamin === "P"
                        ? "Perempuan"
                        : detail.jenis_kelamin || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400 text-[11px]">Nomor Telepon</dt>
                  <dd className="font-mono font-medium text-slate-900 mt-0.5">
                    {detail.no_telepon || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400 text-[11px]">Alamat Email</dt>
                  <dd className="font-medium text-slate-900 mt-0.5">
                    {detail.email || "—"}
                  </dd>
                </div>
                <div className="sm:col-span-2 pt-1 border-t border-slate-50">
                  <dt className="text-slate-400 text-[11px]">
                    Alamat Domisili Kependudukan
                  </dt>
                  <dd className="font-medium text-slate-900 mt-0.5 leading-relaxed">
                    {[
                      detail.desa ? `Desa/Kel. ${detail.desa}` : "",
                      detail.kecamatan ? `Kec. ${detail.kecamatan}` : "",
                      detail.kota ? `Kota/Kab. ${detail.kota}` : "",
                      detail.rt_rw ? `(RT/RW: ${detail.rt_rw})` : "",
                    ]
                      .filter(Boolean)
                      .join(", ") || "—"}
                  </dd>
                </div>
              </dl>
            </section>

            {/* Kolom Kanan: Dokumen Wajib Terlampir */}
            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">
                  Dokumen Persyaratan Terlampir
                </h2>
                <span className="text-[11px] text-slate-500">
                  {detail.dokumen?.length || 0} berkas
                </span>
              </div>

              {!detail.dokumen || detail.dokumen.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  Tidak ada dokumen terlampir pada permohonan ini.
                </div>
              ) : (
                <div className="space-y-3">
                  {detail.dokumen.map((dok) => (
                    <div
                      key={dok.id_dokumen}
                      className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">
                            {dok.jenis}
                          </span>
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                              dok.status === "Diterima"
                                ? "bg-emerald-100 border border-emerald-300 text-emerald-800"
                                : dok.status === "Pending"
                                  ? "bg-amber-100 border border-amber-300 text-amber-800"
                                  : "bg-rose-100 border border-rose-300 text-rose-800"
                            }`}
                          >
                            {dok.status === "Pending"
                              ? "Menunggu Verifikasi"
                              : dok.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 truncate max-w-xs">
                          {dok.nama_file} · {formatUkuran(dok.ukuran_byte)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {dok.url_preview ? (
                          <a
                            href={dok.url_preview}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition shadow-2xs"
                          >
                            <span>Preview</span>
                            <span>↗</span>
                          </a>
                        ) : null}

                        {dok.status === "Pending" &&
                          (detail.status === "Submitted" ||
                            detail.status === "In_Review") && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  handleVerifikasiDokumenTunggal(
                                    dok.id_dokumen,
                                    "Diterima",
                                  )
                                }
                                disabled={memproses}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 transition disabled:opacity-50"
                                title="Verifikasi Dokumen Ini"
                              >
                                ✓ Terima
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleVerifikasiDokumenTunggal(
                                    dok.id_dokumen,
                                    "Ditolak",
                                  )
                                }
                                disabled={memproses}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2 py-1.5 text-xs font-medium text-rose-800 hover:bg-rose-100 transition disabled:opacity-50"
                                title="Tolak Dokumen Ini"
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
            </section>
          </div>

          {/* Panel Keputusan & Aksi Pengurus */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-sm font-semibold text-slate-900">
                Keputusan Pengurus Koperasi
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Pilih aksi persetujuan atau penolakan terhadap berkas permohonan
                pendaftaran ini.
              </p>
            </div>

            {/* Aksi jika masih Submitted (Bisa mulai review atau langsung proses) */}
            {detail.status === "Submitted" && (
              <div className="rounded-lg bg-blue-50/80 border border-blue-200 p-4 text-xs text-blue-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="space-y-1">
                  <p className="font-semibold text-blue-950">
                    Permohonan Menunggu Peninjauan
                  </p>
                  <p className="text-blue-700">
                    Anda dapat menandai permohonan ini sebagai &quot;Sedang
                    Ditinjau&quot;, atau langsung mengambil keputusan
                    persetujuan/penolakan.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleMulaiReview}
                  disabled={memproses}
                  className="rounded-lg border border-blue-300 bg-white px-3.5 py-2 text-xs font-medium text-blue-800 hover:bg-blue-100/60 transition shrink-0 disabled:opacity-50"
                >
                  {memproses ? "Memproses..." : "Tandai Sedang Ditinjau"}
                </button>
              </div>
            )}

            {/* Tombol Keputusan Utama (Aktif jika Submitted atau In_Review) */}
            {(detail.status === "Submitted" ||
              detail.status === "In_Review") && (
              <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-end gap-3">
                <button
                  type="button"
                  onClick={handleBukaModalTolak}
                  disabled={memproses}
                  className="rounded-lg border border-rose-300 bg-rose-50/50 px-4 py-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition disabled:opacity-50"
                >
                  ✕ Tolak Permohonan
                </button>

                <button
                  type="button"
                  onClick={handleBukaModalSetujui}
                  disabled={memproses}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 transition disabled:opacity-50 shadow-xs"
                >
                  <span>✓ Setujui &amp; Pilih Role Anggota</span>
                </button>
              </div>
            )}

            {detail.status !== "Submitted" && detail.status !== "In_Review" && (
              <p className="text-xs text-slate-500 italic">
                Permohonan ini telah selesai diproses dengan status:{" "}
                <strong className="text-slate-800">{detail.status}</strong>.
                Tidak ada tindakan lanjutan yang diperlukan.
              </p>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="border-b border-slate-100 pb-3 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Riwayat Proses &amp; Audit Pendaftaran
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Jejak perubahan status pengajuan dan verifikasi oleh pengurus.
                </p>
              </div>
              <span className="rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-mono text-slate-600">
                {riwayatList.length} catatan
              </span>
            </div>

            {riwayatList.length === 0 ? (
              <p className="text-xs text-slate-500">
                Belum ada catatan riwayat audit untuk pendaftaran ini.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {riwayatList.map((rw) => {
                  const dataBaru = formatRingkasJson(rw.data_baru);
                  return (
                    <div key={rw.id_log} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-slate-900">
                            {formatLabelAksi(rw.aksi)}
                          </span>
                          <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono text-slate-600">
                            {rw.aksi}
                          </code>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                              rw.status === "Sukses"
                                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                : "border-rose-200 bg-rose-50 text-rose-700"
                            }`}
                          >
                            {rw.status}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500">
                          {formatWaktu(rw.timestamp)}
                        </span>
                      </div>
                      {rw.keterangan ? (
                        <p className="text-xs text-slate-600">{rw.keterangan}</p>
                      ) : null}
                      {dataBaru !== "—" ? (
                        <pre className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-[11px] font-mono text-slate-700 whitespace-pre-wrap break-words">
                          {dataBaru}
                        </pre>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ============================================================
       * MODAL PERSETUJUAN & PEMILIHAN ROLE ANGGOTA
       * ============================================================ */}
      {dialogSetujui && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-xl space-y-5">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Persetujuan Pendaftaran &amp; Penetapan Kategori Final
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Tentukan kategori keanggotaan final yang akan diberikan kepada{" "}
                <strong>{detail?.nama_pendaftar}</strong> saat disahkan
                {detail?.nama_jenis ? (
                  <>
                    {" "}
                    (diajukan pemohon:{" "}
                    <span className="font-medium text-slate-700">
                      {detail.nama_jenis}
                    </span>
                    )
                  </>
                ) : null}
                .
              </p>
            </div>

            {errorSetujui && <AlertBox tone="error">{errorSetujui}</AlertBox>}

            {/* Pilihan Role / Jenis Anggota */}
            <div className="space-y-3">
              <label className="text-xs font-semibold text-slate-800 block">
                Pilih Kategori Keanggotaan Final:
              </label>

              {jenisAnggotaList.length === 0 ? (
                <p className="text-xs text-slate-400 py-3">
                  Memuat daftar kategori keanggotaan...
                </p>
              ) : (
                <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                  {jenisAnggotaList.map((jenis) => {
                    const terpilih = selectedJenisId === jenis.id_jenis_anggota;
                    const pilihJenis = () => {
                      setSelectedJenisId(jenis.id_jenis_anggota);
                      setErrorSetujui(null);
                      if (!adalahJenisAnggotaLuarBiasa(jenis.nama_jenis)) {
                        setAlasanPengecualian("");
                      }
                    };
                    return (
                      <label
                        key={jenis.id_jenis_anggota}
                        onClick={pilihJenis}
                        className={`block p-3.5 rounded-xl border cursor-pointer transition ${
                          terpilih
                            ? "border-slate-900 bg-slate-50 shadow-xs ring-1 ring-slate-900"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <span className="text-xs font-bold text-slate-900 block">
                              {jenis.nama_jenis}
                            </span>
                            <p className="text-[11px] text-slate-500 leading-relaxed">
                              {jenis.deskripsi ||
                                (jenis.nama_jenis
                                  .toLowerCase()
                                  .includes("biasa")
                                  ? "Anggota penuh dengan hak bicara, hak suara dalam RAT, serta kewajiban simpanan."
                                  : "Anggota dengan hak dan kewajiban sesuai ketentuan anggaran dasar koperasi.")}
                            </p>
                          </div>
                          <input
                            type="radio"
                            name="pilih_role_anggota"
                            checked={terpilih}
                            onChange={pilihJenis}
                            className="mt-1 h-4 w-4 text-slate-900 focus:ring-slate-900"
                          />
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {perluAlasanPengecualian && (
              <div className="space-y-1.5">
                <label
                  htmlFor="alasan-pengecualian"
                  className="text-xs font-semibold text-slate-800 block"
                >
                  Alasan Pengecualian{" "}
                  <span className="text-rose-500">*</span>
                </label>
                <textarea
                  id="alasan-pengecualian"
                  value={alasanPengecualian}
                  onChange={(e) => {
                    setAlasanPengecualian(e.target.value);
                    if (errorSetujui) setErrorSetujui(null);
                  }}
                  rows={3}
                  maxLength={MAX_ALASAN_PENGECUALIAN}
                  placeholder="Jelaskan dasar pengecualian penetapan sebagai Anggota Luar Biasa..."
                  className="w-full rounded-lg border border-slate-300 p-3 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                />
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>Wajib untuk kategori Anggota Luar Biasa</span>
                  <span>
                    {alasanPengecualian.length}/{MAX_ALASAN_PENGECUALIAN}
                  </span>
                </div>
              </div>
            )}

            <div className="rounded-lg bg-amber-50 border border-amber-200/80 p-3 text-[11px] text-amber-900 leading-relaxed">
              <strong>Catatan Pengesahan:</strong> Sistem akan otomatis
              menerbitkan Nomor Anggota resmi (contoh: <code>A-0001</code>) dan
              status pemohon akan langsung menjadi{" "}
              <strong>Anggota Aktif</strong>.
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setErrorSetujui(null);
                  setDialogSetujui(false);
                }}
                disabled={memproses}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void handleKonfirmasiSetujui()}
                disabled={
                  memproses ||
                  !selectedJenisId ||
                  (perluAlasanPengecualian && !alasanPengecualian.trim())
                }
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition disabled:opacity-50"
              >
                {memproses ? (
                  <>
                    <span className="h-3 w-3 animate-spin rounded-full border border-white border-t-transparent" />
                    <span>Mengesahkan...</span>
                  </>
                ) : (
                  <span>Setujui &amp; Terbitkan Anggota</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
       * MODAL PENOLAKAN PERMOHONAN
       * ============================================================ */}
      {dialogTolak && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Tolak Permohonan Pendaftaran
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Tuliskan alasan penolakan secara jelas agar pemohon dapat
                memperbaiki dokumen atau data yang kurang.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-800 block">
                Alasan Penolakan <span className="text-rose-500">*</span>
              </label>
              <textarea
                value={alasan}
                onChange={(e) => {
                  setAlasan(e.target.value);
                  if (errorAlasan) setErrorAlasan(null);
                }}
                rows={4}
                maxLength={500}
                placeholder="Contoh: Dokumen e-KTP buram dan tidak terbaca jelas, silakan unggah ulang foto e-KTP asli."
                className="w-full rounded-lg border border-slate-300 p-3 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
              />
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>
                  {errorAlasan ? (
                    <span className="text-rose-600 font-medium">
                      {errorAlasan}
                    </span>
                  ) : (
                    "Maksimal 500 karakter"
                  )}
                </span>
                <span>{alasan.length}/500</span>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDialogTolak(false)}
                disabled={memproses}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleKonfirmasiTolak}
                disabled={memproses}
                className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-5 py-2 text-xs font-semibold text-white hover:bg-rose-700 transition disabled:opacity-50"
              >
                {memproses ? (
                  <>
                    <span className="h-3 w-3 animate-spin rounded-full border border-white border-t-transparent" />
                    <span>Menolak...</span>
                  </>
                ) : (
                  <span>Tolak Permohonan</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
