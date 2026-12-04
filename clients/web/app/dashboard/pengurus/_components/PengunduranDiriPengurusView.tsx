"use client";

import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import {
  DASAR_HUKUM_PENGUNDURAN_DIRI,
  akhiriJabatanAktifPengunduranDiri,
  buatBeritaAcaraPengunduranDiri,
  catatPelunasanKewajibanPengurus,
  evaluasiPrasyaratFlow26,
  fetchDaftarPengunduranDiriPengurus,
  formatBatasUkuran,
  kirimPemberitahuanKewajibanPengurus,
  mulaiTinjauPengunduranDiri,
  setujuiPengunduranDiriPengurus,
  tolakPengunduranDiriPengurus,
} from "@/lib/pengunduran-diri";
import { formatRupiah } from "@/lib/tagihan-simpanan";
import type {
  PengajuanPengunduranDiri,
  StatusPengunduranDiri,
} from "@/types/pengunduran-diri";

type FilterStatus = StatusPengunduranDiri | "Semua";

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

function renderStatusBadge(status: StatusPengunduranDiri) {
  switch (status) {
    case "Diajukan":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 border border-blue-700 px-2.5 py-0.5 text-[11px] font-bold text-white">
          <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
          Diajukan
        </span>
      );
    case "Ditinjau":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-600 border border-purple-700 px-2.5 py-0.5 text-[11px] font-bold text-white">
          <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
          Ditinjau
        </span>
      );
    case "Menunggu_Pelunasan":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 border border-amber-500 px-2.5 py-0.5 text-[11px] font-bold text-amber-950">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-950 animate-pulse" />
          Menunggu Pelunasan
        </span>
      );
    case "Disetujui":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 border border-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
          <span className="h-1.5 w-1.5 rounded-full bg-white" />
          Disetujui (Berhenti)
        </span>
      );
    case "Ditolak":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 border border-red-700 px-2.5 py-0.5 text-[11px] font-bold text-white">
          <span className="h-1.5 w-1.5 rounded-full bg-white" />
          Ditolak
        </span>
      );
    case "Dibatalkan":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-200 border border-slate-300 px-2.5 py-0.5 text-[11px] font-bold text-slate-800">
          <span className="h-1.5 w-1.5 rounded-full bg-slate-600" />
          Dibatalkan
        </span>
      );
  }
}

export default function PengunduranDiriPengurusView() {
  const [loading, setLoading] = useState(true);
  const [isMock, setIsMock] = useState(false);
  const [galatMuat, setGalatMuat] = useState<string | null>(null);
  const [daftar, setDaftar] = useState<PengajuanPengunduranDiri[]>([]);
  const [idTerpilih, setIdTerpilih] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<FilterStatus>("Semua");
  const [kataKunci, setKataKunci] = useState("");

  // State input form aksi Pengurus (Flow 26)
  const [pesanKewajiban, setPesanKewajiban] = useState("");
  const [shuBelumDiambil, setShuBelumDiambil] = useState("0");
  const [noBeritaAcara, setNoBeritaAcara] = useState("");
  const [metodePencairan, setMetodePencairan] = useState<"Tunai" | "Transfer">(
    "Transfer",
  );
  const [noBuktiPencairan, setNoBuktiPencairan] = useState("");
  const [namaFileBuktiPencairan, setNamaFileBuktiPencairan] = useState("");
  const [catatanSetujui, setCatatanSetujui] = useState("");
  const [alasanPenolakan, setAlasanPenolakan] = useState("");
  const [modeKeputusan, setModeKeputusan] = useState<
    "idle" | "setujui" | "tolak"
  >("idle");

  // Feedback
  const [sedangMemproses, setSedangMemproses] = useState(false);
  const [pesanSukses, setPesanSukses] = useState<string | null>(null);
  const [pesanError, setPesanError] = useState<string | null>(null);

  const muatDaftar = async () => {
    setLoading(true);
    const token =
      typeof window !== "undefined"
        ? window.localStorage.getItem("access_token")
        : null;
    const hasil = await fetchDaftarPengunduranDiriPengurus(token);

    if (!hasil.success) {
      // 403/500 tidak boleh berubah menjadi antrean yang bisa ditinjau.
      setIsMock(false);
      setGalatMuat(hasil.error.message);
      setDaftar([]);
      setIdTerpilih(null);
      setLoading(false);
      return;
    }

    setGalatMuat(null);
    setIsMock(hasil.is_mock);
    setDaftar(hasil.data);
    setIdTerpilih((prev) => {
      if (prev && hasil.data.some((d) => d.id_pengajuan === prev)) return prev;
      return hasil.data[0]?.id_pengajuan ?? null;
    });
    setLoading(false);
  };

  // Pemuatan awal menerapkan hasil di callback promise (bukan di body effect),
  // sehingga tidak memicu render berantai saat mount.
  useEffect(() => {
    let aktif = true;
    void Promise.resolve().then(() => {
      if (aktif) void muatDaftar();
    });

    return () => {
      aktif = false;
    };
  }, []);

  const daftarTersaring = useMemo(() => {
    const q = kataKunci.trim().toLowerCase();
    return daftar.filter((item) => {
      if (filterStatus !== "Semua" && item.status !== filterStatus) return false;
      if (!q) return true;
      return (
        item.nama_anggota.toLowerCase().includes(q) ||
        item.no_anggota.toLowerCase().includes(q) ||
        item.id_pengajuan.toLowerCase().includes(q)
      );
    });
  }, [daftar, filterStatus, kataKunci]);

  const terpilih = useMemo(
    () => daftar.find((d) => d.id_pengajuan === idTerpilih) ?? null,
    [daftar, idTerpilih],
  );

  // Sinkronkan nilai default form saat pengurus memilih pengajuan berbeda.
  //
  // Ini pola "menyesuaikan state saat render" dari React: perubahan seleksi
  // dideteksi lewat pembanding `idForm`, jadi tidak perlu effect yang memanggil
  // setState (yang memicu render berantai).
  const idTerpilihAktif = terpilih?.id_pengajuan ?? null;
  const [idForm, setIdForm] = useState<string | null>(null);
  if (idTerpilihAktif !== idForm) {
    setIdForm(idTerpilihAktif);
    setModeKeputusan("idle");
    setPesanError(null);
    setAlasanPenolakan("");
    setNamaFileBuktiPencairan(
      terpilih?.penyelesaian?.nama_file_bukti_pencairan ?? "",
    );
    setNoBuktiPencairan(terpilih?.penyelesaian?.no_bukti_pencairan ?? "");
    setCatatanSetujui("");
    setShuBelumDiambil(
      String(terpilih?.ringkasan_keuangan?.shu_belum_diambil ?? 0),
    );
    const tgl = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    setNoBeritaAcara(
      terpilih?.penyelesaian?.no_berita_acara ??
        `BA-SETTLE/${tgl}/${String(terpilih?.id_anggota ?? 0).padStart(4, "0")}`,
    );

    const kewajiban = terpilih?.ringkasan_keuangan?.total_seluruh_kewajiban ?? 0;
    setPesanKewajiban(
      terpilih?.pemberitahuan_kewajiban ??
        (kewajiban > 0
          ? `Mohon melunasi kewajiban/tunggakan simpanan sebesar ${formatRupiah(
              kewajiban,
            )} melalui Bendahara Koperasi sebelum pengajuan pengunduran diri diproses ke tahap penyelesaian.`
          : ""),
    );
  }

  const evaluasi = useMemo(
    () => (terpilih ? evaluasiPrasyaratFlow26(terpilih) : null),
    [terpilih],
  );

  const perbaruiItemDiState = (itemBaru: PengajuanPengunduranDiri) => {
    setDaftar((prev) =>
      prev.map((item) =>
        item.id_pengajuan === itemBaru.id_pengajuan ? itemBaru : item,
      ),
    );
  };

  const getToken = () =>
    typeof window !== "undefined"
      ? window.localStorage.getItem("access_token")
      : null;

  const jalankanAksi = async (
    aksi: () => Promise<{
      success: boolean;
      data?: PengajuanPengunduranDiri;
      error?: { message: string };
    }>,
    pesanBerhasil: string,
  ) => {
    setSedangMemproses(true);
    setPesanError(null);
    setPesanSukses(null);
    const res = await aksi();
    setSedangMemproses(false);

    if (!res.success || !res.data) {
      setPesanError(res.error?.message ?? "Gagal memproses aksi pengajuan.");
      return;
    }

    perbaruiItemDiState(res.data);
    setPesanSukses(pesanBerhasil);
  };

  const handlePilihBuktiPencairan = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNamaFileBuktiPencairan(file.name);
    setPesanError(null);
  };

  // Ringkasan hitungan metrik antrean
  const hitungStatus = useMemo(() => {
    return {
      diajukan: daftar.filter((d) => d.status === "Diajukan").length,
      proses: daftar.filter(
        (d) => d.status === "Ditinjau" || d.status === "Menunggu_Pelunasan",
      ).length,
      disetujui: daftar.filter((d) => d.status === "Disetujui").length,
      ditolak: daftar.filter((d) => d.status === "Ditolak").length,
    };
  }, [daftar]);

  const sedangAktifDiproses =
    terpilih &&
    (terpilih.status === "Ditinjau" ||
      terpilih.status === "Menunggu_Pelunasan");

  return (
    <div className="space-y-6">
      {/* Galat pemuatan: tampilkan apa adanya, jangan antrean palsu */}
      {galatMuat && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50/90 p-4 text-xs text-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="space-y-0.5">
            <p className="font-semibold">Gagal memuat antrean pengunduran diri</p>
            <p className="text-[11px] text-rose-800 leading-relaxed">
              {galatMuat}
            </p>
          </div>
          <button
            type="button"
            onClick={muatDaftar}
            className="shrink-0 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-rose-900 hover:bg-rose-100 transition cursor-pointer"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {/* Banner status sinkronisasi backend / contoh data mock */}
      {isMock && !galatMuat && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/90 p-4 text-xs text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="font-semibold">
              Mode Simulasi Lokal (tanpa koneksi ke server)
            </p>
            <p className="text-[11px] text-amber-900 leading-relaxed">
              Antrean di bawah ini hanya tersimpan di peramban ini dan belum
              tentu ada di server. Hubungkan ke API lalu muat ulang untuk
              melihat antrean sungguhan.
            </p>
          </div>
          <button
            type="button"
            onClick={muatDaftar}
            className="shrink-0 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 transition cursor-pointer"
          >
            Muat Ulang Antrean
          </button>
        </div>
      )}

      {/* Kartu Ringkasan Antrean */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-medium text-slate-500">
            Menunggu Tinjauan (Diajukan)
          </p>
          <p className="text-xl font-bold text-blue-700 mt-1">
            {hitungStatus.diajukan}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-medium text-slate-500">
            Sedang Diproses (Ditinjau / Kewajiban)
          </p>
          <p className="text-xl font-bold text-purple-700 mt-1">
            {hitungStatus.proses}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-medium text-slate-500">
            Disetujui (Status Berhenti)
          </p>
          <p className="text-xl font-bold text-emerald-700 mt-1">
            {hitungStatus.disetujui}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-medium text-slate-500">
            Ditolak Pengurus
          </p>
          <p className="text-xl font-bold text-rose-700 mt-1">
            {hitungStatus.ditolak}
          </p>
        </div>
      </section>

      {/* Grid Utama: Kiri = Daftar Antrean, Kanan = Detail & Proses Flow 26 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* KOLOM KIRI: Antrean Pengajuan */}
        <section className="lg:col-span-4 rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Antrean Pengunduran Diri
              </h2>
              <p className="text-[11px] text-slate-500">
                Pilih pengajuan untuk membuka detail surat, berkas & keuangan
              </p>
            </div>

            <input
              type="text"
              value={kataKunci}
              onChange={(e) => setKataKunci(e.target.value)}
              placeholder="Cari nama / no. anggota..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
            />

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  "Semua",
                  "Diajukan",
                  "Ditinjau",
                  "Menunggu_Pelunasan",
                  "Disetujui",
                  "Ditolak",
                ] as FilterStatus[]
              ).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setFilterStatus(st)}
                  className={`rounded-md px-2.5 py-1 text-[10px] font-medium transition cursor-pointer ${
                    filterStatus === st
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {st === "Menunggu_Pelunasan" ? "Pelunasan" : st}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[640px] overflow-y-auto">
            {loading ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Memuat antrean pengajuan...
              </div>
            ) : daftarTersaring.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Tidak ada pengajuan pengunduran diri pada filter ini.
              </div>
            ) : (
              daftarTersaring.map((item) => {
                const aktif = item.id_pengajuan === idTerpilih;
                return (
                  <button
                    key={item.id_pengajuan}
                    type="button"
                    onClick={() => {
                      setIdTerpilih(item.id_pengajuan);
                      setPesanSukses(null);
                      setPesanError(null);
                    }}
                    className={`w-full text-left p-4 transition cursor-pointer ${
                      aktif
                        ? "bg-slate-900/5 border-l-4 border-l-slate-900"
                        : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate">
                          {item.nama_anggota}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                          {item.no_anggota}
                        </p>
                      </div>
                      {renderStatusBadge(item.status)}
                    </div>
                    <p className="text-[11px] text-slate-500 line-clamp-2 mt-2">
                      {item.alasan}
                    </p>
                    <p className="text-[10px] text-slate-400 mt-1.5">
                      Diajukan: {formatTanggalIndo(item.tanggal_pengajuan)}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* KOLOM KANAN: Detail & Pemrosesan Flow 26 */}
        <section className="lg:col-span-8 space-y-5">
          {!terpilih ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
              Pilih salah satu pengajuan di daftar sebelah kiri untuk mulai
              memproses.
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-6">
              {/* Header Detail */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-mono font-semibold text-slate-500">
                      {terpilih.id_pengajuan}
                    </span>
                    {terpilih.is_mock && (
                      <span className="rounded-full bg-amber-400 border border-amber-500 px-2.5 py-0.5 text-[10px] font-bold text-amber-950">
                        Contoh data mock
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 mt-1">
                    {terpilih.nama_anggota}
                  </h3>
                  <p className="text-xs text-slate-500">
                    No. Anggota:{" "}
                    <span className="font-mono font-medium text-slate-700">
                      {terpilih.no_anggota}
                    </span>{" "}
                    • Diajukan:{" "}
                    {formatTanggalIndo(terpilih.tanggal_pengajuan)}
                  </p>
                </div>
                <div>{renderStatusBadge(terpilih.status)}</div>
              </div>

              {/* Feedback */}
              {pesanSukses && (
                <div
                  role="status"
                  className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900"
                >
                  ✓ {pesanSukses}
                </div>
              )}
              {pesanError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900"
                >
                  ⚠ {pesanError}
                </div>
              )}

              {/* 1. DETAIL SURAT, ALASAN, DAN DOKUMEN */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-2">
                  <p className="font-semibold text-slate-900">
                    Surat & Alasan Pengunduran Diri
                  </p>
                  <p className="text-slate-700 leading-relaxed bg-white p-3 rounded border border-slate-200/80">
                    {terpilih.alasan}
                  </p>
                  <p className="text-[11px] text-emerald-700">
                    ✓ Anggota telah menyetujui pernyataan pelunasan kewajiban &
                    pencairan simpanan.
                  </p>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-2">
                  <p className="font-semibold text-slate-900">
                    Dokumen Lampiran Anggota ({terpilih.dokumen.length})
                  </p>
                  <ul className="space-y-1.5">
                    {terpilih.dokumen.map((dok) => (
                      <li
                        key={dok.kode_dokumen}
                        className="flex items-center justify-between gap-2 rounded bg-white border border-slate-200/80 px-3 py-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-slate-800 truncate">
                            {dok.nama_syarat}
                          </p>
                          <p className="text-[10px] text-slate-500 truncate">
                            {dok.nama_file} ({formatBatasUkuran(dok.ukuran_byte)}
                            )
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full bg-emerald-500 px-2.5 py-0.5 text-[10px] font-bold text-white border border-emerald-600">
                          Terlampir
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* AKSI TAHAP 1: Mulai Tinjau (Diajukan -> Ditinjau) */}
              {terpilih.status === "Diajukan" && (
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs text-blue-950 space-y-0.5">
                    <p className="font-semibold">
                      Langkah 1 (Flow 26): Mulai Peninjauan Pengajuan
                    </p>
                    <p className="text-[11px] text-blue-800">
                      Klik tombol di samping untuk mengubah status menjadi{" "}
                      <strong>Ditinjau</strong> agar sistem memeriksa catatan
                      keuangan & jabatan aktif anggota.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={sedangMemproses}
                    onClick={() =>
                      jalankanAksi(
                        () =>
                          mulaiTinjauPengunduranDiri({
                            accessToken: getToken(),
                            pengajuan: terpilih,
                          }),
                        "Status pengajuan diperbarui menjadi 'Ditinjau'. Silakan lanjutkan pemeriksaan keuangan dan jabatan.",
                      )
                    }
                    className="shrink-0 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition cursor-pointer"
                  >
                    Mulai Tinjau (Ubah ke Ditinjau)
                  </button>
                </div>
              )}

              {/* AKSI TAHAP 2 & 3 (Saat status Ditinjau / Menunggu_Pelunasan) */}
              {sedangAktifDiproses && evaluasi && terpilih.ringkasan_keuangan && (
                <div className="space-y-5 border-t border-slate-100 pt-5">
                  {/* 2A. PEMERIKSAAN CATATAN KEUANGAN & KEWAJIBAN */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                          Pemeriksaan 1 • Catatan Keuangan Anggota
                        </span>
                        <h4 className="text-sm font-semibold text-slate-900">
                          Ada Kewajiban / Tunggakan Belum Lunas?
                        </h4>
                      </div>
                      {evaluasi.kewajiban_lunas ? (
                        <span className="rounded-full bg-emerald-500 px-3 py-1 text-[11px] font-bold text-white">
                          ✓ Lunas (Tidak Ada Tunggakan)
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-400 px-3 py-1 text-[11px] font-bold text-amber-950">
                          ⚠ Ada Kewajiban Belum Lunas (
                          {formatRupiah(
                            terpilih.ringkasan_keuangan.total_seluruh_kewajiban,
                          )}
                          )
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div className="rounded-lg bg-white border border-slate-200 p-3">
                        <p className="text-[10px] text-slate-500">
                          Simpanan Pokok
                        </p>
                        <p className="font-semibold text-slate-900 mt-0.5">
                          {formatRupiah(
                            terpilih.ringkasan_keuangan.simpanan_pokok_terbayar,
                          )}
                        </p>
                      </div>
                      <div className="rounded-lg bg-white border border-slate-200 p-3">
                        <p className="text-[10px] text-slate-500">
                          Simpanan Wajib
                        </p>
                        <p className="font-semibold text-slate-900 mt-0.5">
                          {formatRupiah(
                            terpilih.ringkasan_keuangan.simpanan_wajib_terbayar,
                          )}
                        </p>
                      </div>
                      <div className="rounded-lg bg-white border border-slate-200 p-3">
                        <p className="text-[10px] text-slate-500">
                          Simpanan Sukarela
                        </p>
                        <p className="font-semibold text-emerald-700 mt-0.5">
                          {formatRupiah(
                            terpilih.ringkasan_keuangan.saldo_simpanan_sukarela,
                          )}
                        </p>
                      </div>
                      <div className="rounded-lg bg-white border border-slate-200 p-3">
                        <p className="text-[10px] text-slate-500">
                          Total Tunggakan / Kewajiban
                        </p>
                        <p
                          className={`font-semibold mt-0.5 ${
                            evaluasi.kewajiban_lunas
                              ? "text-emerald-700"
                              : "text-amber-800"
                          }`}
                        >
                          {formatRupiah(
                            terpilih.ringkasan_keuangan.total_seluruh_kewajiban,
                          )}
                        </p>
                      </div>
                    </div>

                    {/* Cabang YA: Ada kewajiban belum lunas */}
                    {!evaluasi.kewajiban_lunas && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50/80 p-4 space-y-3 text-xs">
                        {terpilih.ringkasan_keuangan.rincian_kewajiban.length >
                          0 && (
                          <ul className="space-y-1 text-[11px]">
                            {terpilih.ringkasan_keuangan.rincian_kewajiban.map(
                              (k) => (
                                <li
                                  key={k.id_kewajiban}
                                  className="flex justify-between rounded bg-white px-2.5 py-1.5 border border-amber-200/70"
                                >
                                  <span>
                                    {k.deskripsi} ({k.status})
                                  </span>
                                  <span className="font-semibold">
                                    {formatRupiah(k.nominal_sisa)}
                                  </span>
                                </li>
                              ),
                            )}
                          </ul>
                        )}

                        <div className="space-y-1.5">
                          <label className="block text-[11px] font-semibold text-amber-950">
                            Pesan Pemberitahuan Kewajiban + Rincian ke Anggota
                          </label>
                          <textarea
                            rows={2}
                            value={pesanKewajiban}
                            onChange={(e) => setPesanKewajiban(e.target.value)}
                            className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs text-slate-900"
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={sedangMemproses}
                            onClick={() =>
                              jalankanAksi(
                                () =>
                                  kirimPemberitahuanKewajibanPengurus({
                                    accessToken: getToken(),
                                    pengajuan: terpilih,
                                    pesanPemberitahuan: pesanKewajiban,
                                  }),
                                "Pemberitahuan kewajiban + rincian telah dikirim ke anggota (Status: Menunggu Pelunasan).",
                              )
                            }
                            className="rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
                          >
                            Kirim Pemberitahuan Kewajiban ke Anggota
                          </button>

                          <button
                            type="button"
                            disabled={sedangMemproses}
                            onClick={() =>
                              jalankanAksi(
                                () =>
                                  catatPelunasanKewajibanPengurus({
                                    accessToken: getToken(),
                                    pengajuan: terpilih,
                                  }),
                                "Pelunasan kewajiban dicatat (Flow 17). Sistem memeriksa ulang catatan keuangan: kini sudah lunas.",
                              )
                            }
                            className="rounded-lg border border-emerald-300 bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                          >
                            Catat Pelunasan Kewajiban (Flow 17)
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 2B. PEMERIKSAAN JABATAN AKTIF (Flow 12) */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Pemeriksaan 2 • Jabatan Struktural
                      </span>
                      <h4 className="text-sm font-semibold text-slate-900">
                        Anggota Masih Memegang Jabatan Aktif?
                      </h4>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {evaluasi.jabatan_aktif_bersih
                          ? "Tidak ada jabatan aktif. Syarat jabatan terpenuhi."
                          : `Jabatan aktif tercatat: ${terpilih.ringkasan_keuangan.jabatan_aktif.join(
                              ", ",
                            )}. Sesuai Flow 26, akhiri jabatan terlebih dahulu (Flow 12).`}
                      </p>
                    </div>
                    {evaluasi.jabatan_aktif_bersih ? (
                      <span className="shrink-0 rounded-full bg-emerald-500 px-3 py-1 text-[11px] font-bold text-white">
                        ✓ Tidak Ada Jabatan Aktif
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={sedangMemproses}
                        onClick={() =>
                          jalankanAksi(
                            () =>
                              akhiriJabatanAktifPengunduranDiri({
                                accessToken: getToken(),
                                pengajuan: terpilih,
                              }),
                            "Jabatan aktif anggota telah diakhiri (Flow 12).",
                          )
                        }
                        className="shrink-0 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                      >
                        Akhiri Jabatan Dulu (Flow 12)
                      </button>
                    )}
                  </div>

                  {/* 3. HITUNG PENYELESAIAN & BUAT BERITA ACARA (SETTLEMENT) */}
                  <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                          Tahap 3 • Perhitungan Penyelesaian (Settlement)
                        </span>
                        <h4 className="text-sm font-semibold text-slate-900">
                          Buat Berita Acara / Lembar Penyelesaian
                        </h4>
                      </div>
                      {terpilih.berita_acara_dibuat && (
                        <span className="rounded-full bg-emerald-500 px-3 py-1 text-[11px] font-bold text-white">
                          ✓ Berita Acara Tersusun
                        </span>
                      )}
                    </div>

                    {!evaluasi.siap_buat_berita_acara ? (
                      <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                        Selesaikan pemeriksaan di atas terlebih dahulu (
                        {evaluasi.penghambat.join(" ")}) sebelum menyusun Berita
                        Acara Penyelesaian.
                      </p>
                    ) : (
                      <div className="space-y-4 text-xs">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="block text-[11px] font-medium text-slate-700">
                              SHU yang Belum Diambil (Rp)
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={shuBelumDiambil}
                              onChange={(e) =>
                                setShuBelumDiambil(e.target.value)
                              }
                              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="block text-[11px] font-medium text-slate-700">
                              Nomor Berita Acara / Lembar Penyelesaian
                            </label>
                            <input
                              type="text"
                              value={noBeritaAcara}
                              onChange={(e) => setNoBeritaAcara(e.target.value)}
                              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono text-slate-900"
                            />
                          </div>
                        </div>

                        <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-slate-600">
                            Total Settlement (Pokok + Wajib + Sukarela + SHU):
                          </span>
                          <span className="text-sm font-bold text-slate-900">
                            {formatRupiah(
                              terpilih.ringkasan_keuangan
                                .total_simpanan_tercatat +
                                Math.max(0, Number(shuBelumDiambil) || 0),
                            )}
                          </span>
                        </div>

                        <button
                          type="button"
                          disabled={sedangMemproses}
                          onClick={() =>
                            jalankanAksi(
                              () =>
                                buatBeritaAcaraPengunduranDiri({
                                  accessToken: getToken(),
                                  pengajuan: terpilih,
                                  shuBelumDiambil:
                                    Math.max(0, Number(shuBelumDiambil) || 0),
                                  noBeritaAcara,
                                }),
                              "Berita Acara / Lembar Penyelesaian (settlement) berhasil disusun.",
                            )
                          }
                          className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                        >
                          {terpilih.berita_acara_dibuat
                            ? "Perbarui Berita Acara Penyelesaian"
                            : "Buat Berita Acara / Lembar Penyelesaian"}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* 4. KEPUTUSAN PENGURUS: SETUJUI (+ PENCAIRAN) ATAU TOLAK (+ WAJIB ALASAN) */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                          Tahap 4 • Keputusan Pengurus (Flow 26)
                        </span>
                        <h4 className="text-sm font-semibold text-slate-900">
                          Pengurus Menyetujui Pengunduran Diri?
                        </h4>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={!evaluasi.siap_disetujui}
                          onClick={() => setModeKeputusan("setujui")}
                          className={`rounded-lg px-4 py-2 text-xs font-bold transition cursor-pointer ${
                            modeKeputusan === "setujui"
                              ? "bg-emerald-600 text-white ring-2 ring-emerald-300"
                              : "bg-emerald-500 text-white hover:bg-emerald-600 disabled:opacity-40"
                          }`}
                        >
                          Ya, Setujui & Cairkan Simpanan
                        </button>
                        <button
                          type="button"
                          onClick={() => setModeKeputusan("tolak")}
                          className={`rounded-lg px-4 py-2 text-xs font-bold transition cursor-pointer ${
                            modeKeputusan === "tolak"
                              ? "bg-red-700 text-white ring-2 ring-red-300"
                              : "border border-red-700 bg-red-600 text-white hover:bg-red-700"
                          }`}
                        >
                          Tidak, Tolak Pengajuan
                        </button>
                      </div>
                    </div>

                    {/* FORM SETUJUI & PENCAIRAN */}
                    {modeKeputusan === "setujui" && evaluasi.siap_disetujui && (
                      <div className="rounded-lg border border-emerald-200 bg-white p-4 space-y-4 text-xs">
                        <p className="font-semibold text-emerald-950">
                          Formulir Pencairan Simpanan & Pengesahan Berhenti
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="block text-[11px] font-medium text-slate-700">
                              Metode Pencairan Simpanan *
                            </label>
                            <select
                              value={metodePencairan}
                              onChange={(e) =>
                                setMetodePencairan(
                                  e.target.value as "Tunai" | "Transfer",
                                )
                              }
                              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 bg-white"
                            >
                              <option value="Transfer">Transfer Bank</option>
                              <option value="Tunai">Tunai di Kantor</option>
                            </select>
                          </div>
                          <div className="space-y-1">
                            <label className="block text-[11px] font-medium text-slate-700">
                              Nomor Kuitansi / Bukti Pencairan (Opsional)
                            </label>
                            <input
                              type="text"
                              value={noBuktiPencairan}
                              onChange={(e) =>
                                setNoBuktiPencairan(e.target.value)
                              }
                              placeholder="Otomatis jika dikosongkan"
                              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono text-slate-900"
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="block text-[11px] font-medium text-slate-700">
                            Unggah Bukti Pencairan / Kuitansi *
                          </label>
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="inline-flex items-center rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer">
                              <span>
                                {namaFileBuktiPencairan
                                  ? "Ganti Bukti Pencairan"
                                  : "Pilih File Bukti Pencairan"}
                              </span>
                              <input
                                type="file"
                                accept="application/pdf,image/jpeg,image/png"
                                onChange={handlePilihBuktiPencairan}
                                className="sr-only"
                              />
                            </label>
                            {namaFileBuktiPencairan && (
                              <span className="text-[11px] font-medium text-emerald-700">
                                📄 {namaFileBuktiPencairan}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="block text-[11px] font-medium text-slate-700">
                            Catatan Tambahan Pengurus (Opsional)
                          </label>
                          <input
                            type="text"
                            value={catatanSetujui}
                            onChange={(e) => setCatatanSetujui(e.target.value)}
                            placeholder="Mis. Dana ditransfer ke rekening anggota, kuitansi diserahkan"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                          />
                        </div>

                        <div className="rounded-lg bg-emerald-50/70 border border-emerald-200 p-3 text-[11px] text-emerald-900 space-y-1">
                          <p className="font-semibold">
                            Tindakan otomatis saat disetujui (Flow 26):
                          </p>
                          <ul className="list-disc pl-4 space-y-0.5">
                            <li>
                              Catat Dana Keluar di Buku Koperasi (Flow 22) &
                              terbitkan kuitansi pencairan.
                            </li>
                            <li>
                              Status anggota menjadi <strong>Berhenti</strong>{" "}
                              beserta tanggal keluar di Buku Daftar Anggota
                              (riwayat tetap tersimpan).
                            </li>
                            <li>
                              Peran Anggota dilepas dari Pilih Peran (peran
                              Pengelola tetap jika ada), kirim notifikasi &
                              catat audit log.
                            </li>
                          </ul>
                        </div>

                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setModeKeputusan("idle")}
                            className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            disabled={sedangMemproses}
                            onClick={() =>
                              jalankanAksi(
                                () =>
                                  setujuiPengunduranDiriPengurus({
                                    accessToken: getToken(),
                                    pengajuan: terpilih,
                                    payload: {
                                      metode_pencairan: metodePencairan,
                                      nama_file_bukti_pencairan:
                                        namaFileBuktiPencairan,
                                      no_bukti_pencairan: noBuktiPencairan,
                                      catatan_pengurus: catatanSetujui,
                                    },
                                  }),
                                "Pengunduran diri disetujui, pencairan simpanan tercatat, dan status anggota diperbarui menjadi Berhenti.",
                              )
                            }
                            className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                          >
                            Konfirmasi Setujui & Selesaikan
                          </button>
                        </div>
                      </div>
                    )}

                    {/* FORM TOLAK (WAJIB ISI ALASAN) */}
                    {modeKeputusan === "tolak" && (
                      <div className="rounded-lg border border-rose-200 bg-white p-4 space-y-3 text-xs">
                        <p className="font-semibold text-rose-950">
                          Tolak Pengajuan Pengunduran Diri (Wajib Isi Alasan)
                        </p>
                        <textarea
                          rows={3}
                          value={alasanPenolakan}
                          onChange={(e) => setAlasanPenolakan(e.target.value)}
                          placeholder="Tuliskan alasan penolakan secara jelas (minimal 10 karakter)..."
                          className="w-full rounded-lg border border-rose-300 px-3 py-2 text-xs text-slate-900"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setModeKeputusan("idle")}
                            className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            disabled={sedangMemproses}
                            onClick={() =>
                              jalankanAksi(
                                () =>
                                  tolakPengunduranDiriPengurus({
                                    accessToken: getToken(),
                                    pengajuan: terpilih,
                                    payload: {
                                      alasan_penolakan: alasanPenolakan,
                                    },
                                  }),
                                "Pengajuan pengunduran diri telah ditolak dan notifikasi beserta alasannya telah dikirim ke anggota.",
                              )
                            }
                            className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                          >
                            Konfirmasi Tolak Pengajuan
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* RINGKASAN HASIL FINAL (Disetujui / Ditolak / Dibatalkan) */}
              {terpilih.status === "Disetujui" && terpilih.penyelesaian && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-950 space-y-2">
                  <p className="font-semibold">
                    ✓ Pengunduran Diri Selesai & Dicatat di Buku Daftar Anggota
                  </p>
                  <p>
                    Berita Acara:{" "}
                    <span className="font-mono font-semibold">
                      {terpilih.penyelesaian.no_berita_acara}
                    </span>{" "}
                    • Pencairan Bersih:{" "}
                    <strong>
                      {formatRupiah(
                        terpilih.penyelesaian.nominal_pencairan_bersih,
                      )}
                    </strong>{" "}
                    ({terpilih.penyelesaian.metode_pencairan}) • Kuitansi:{" "}
                    <span className="font-mono">
                      {terpilih.penyelesaian.no_bukti_pencairan}
                    </span>
                  </p>
                  {terpilih.penyelesaian.catatan_buku_koperasi && (
                    <p className="text-[11px] text-emerald-800">
                      {terpilih.penyelesaian.catatan_buku_koperasi}
                    </p>
                  )}
                </div>
              )}

              {terpilih.status === "Ditolak" && terpilih.alasan_penolakan && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-950 space-y-1">
                  <p className="font-semibold">Alasan Penolakan Pengurus</p>
                  <p className="text-[11px]">{terpilih.alasan_penolakan}</p>
                </div>
              )}

              {/* Rujukan Pasal 30 ayat (1) huruf f UU 25/1992 */}
              <p className="text-[11px] text-slate-400 pt-2 border-t border-slate-100">
                Rujukan pencatatan Pengurus:{" "}
                {DASAR_HUKUM_PENGUNDURAN_DIRI.pasal_relevan[2].pasal} UU No. 25
                Tahun 1992. {DASAR_HUKUM_PENGUNDURAN_DIRI.disclaimer_bukan_nasihat_hukum}
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
