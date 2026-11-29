"use client";

import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import {
  DASAR_HUKUM_PENGUNDURAN_DIRI,
  MOCK_KETENTUAN_PENGUNDURAN_DIRI,
  adaPengajuanBerjalan,
  batalkanPengajuanPengunduranDiri,
  buatRingkasanKeuanganMock,
  dapatMembatalkanPengajuan,
  fetchKonteksPengunduranDiri,
  formatBatasUkuran,
  formatLabelMime,
  simpanPengajuanLokal,
  submitPengajuanPengunduranDiri,
  validasiBerkasUnggahan,
  validasiFormPengunduranDiri,
} from "@/lib/pengunduran-diri";
import { formatRupiah } from "@/lib/tagihan-simpanan";
import type {
  BerkasPengunduranDiri,
  KetentuanPengunduranDiri,
  PengajuanPengunduranDiri,
  RingkasanKeuanganPengunduranDiri,
  StatusPengunduranDiri,
  SyaratDokumenPengunduranDiri,
  ValidasiPengunduranDiriErrors,
} from "@/types/pengunduran-diri";

export interface PengunduranDiriSectionProps {
  idUser?: number | null;
  idKoperasi: number;
  idAnggota: number;
  noAnggota: string;
  namaAnggota: string;
  nikMasked?: string | null;
  jenisAnggota: string;
  unitKerja: string;
  tanggalMasuk: string;
  statusKeanggotaan: string;
  jabatanAktif: string[];
}

function tanggalHariIniIso(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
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

function renderStatusPengajuanBadge(status: StatusPengunduranDiri) {
  switch (status) {
    case "Diajukan":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 border border-blue-700 px-3 py-1 text-xs font-bold text-white shadow-[0_2px_10px_-2px_rgba(37,99,235,0.5)]">
          <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
          Diajukan (Menunggu Tinjauan Pengurus)
        </span>
      );
    case "Ditinjau":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-600 border border-purple-700 px-3 py-1 text-xs font-bold text-white shadow-[0_2px_10px_-2px_rgba(147,51,234,0.5)]">
          <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
          Sedang Ditinjau Pengurus (Flow 26)
        </span>
      );
    case "Menunggu_Pelunasan":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 border border-amber-500 px-3 py-1 text-xs font-bold text-amber-950 shadow-[0_2px_10px_-2px_rgba(245,158,11,0.45)]">
          <span className="h-2 w-2 rounded-full bg-amber-950 animate-pulse" />
          Menunggu Pelunasan Kewajiban
        </span>
      );
    case "Disetujui":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 border border-emerald-600 px-3 py-1 text-xs font-bold text-white shadow-[0_2px_10px_-2px_rgba(16,185,129,0.55)]">
          <span className="h-2 w-2 rounded-full bg-white" />
          Disetujui & Keanggotaan Berakhir (Berhenti)
        </span>
      );
    case "Ditolak":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 border border-red-700 px-3 py-1 text-xs font-bold text-white shadow-[0_2px_10px_-2px_rgba(220,38,38,0.5)]">
          <span className="h-2 w-2 rounded-full bg-white" />
          Ditolak oleh Pengurus
        </span>
      );
    case "Dibatalkan":
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-200 border border-slate-300 px-3 py-1 text-xs font-bold text-slate-800">
          <span className="h-2 w-2 rounded-full bg-slate-600" />
          Dibatalkan oleh Anggota
        </span>
      );
  }
}

export default function PengunduranDiriSection({
  idUser,
  idKoperasi,
  idAnggota,
  noAnggota,
  namaAnggota,
  nikMasked,
  jenisAnggota,
  unitKerja,
  tanggalMasuk,
  statusKeanggotaan,
  jabatanAktif,
}: PengunduranDiriSectionProps) {
  const [loading, setLoading] = useState(true);
  const [ketentuan, setKetentuan] = useState<KetentuanPengunduranDiri>(
    MOCK_KETENTUAN_PENGUNDURAN_DIRI,
  );
  const [ringkasanKeuangan, setRingkasanKeuangan] =
    useState<RingkasanKeuanganPengunduranDiri>(() =>
      buatRingkasanKeuanganMock(jabatanAktif),
    );
  const [pengajuan, setPengajuan] = useState<PengajuanPengunduranDiri | null>(
    null,
  );

  // State bukaan form ketika belum ada pengajuan berjalan ("Klik Ajukan Pengunduran Diri")
  const [formTerbuka, setFormTerbuka] = useState(false);
  const [tampilkanDasarHukum, setTampilkanDasarHukum] = useState(false);

  // State input form surat permohonan & dokumen
  const [tanggalPengajuan] = useState<string>(() => tanggalHariIniIso());
  const [alasan, setAlasan] = useState("");
  const [pernyataanDisetujui, setPernyataanDisetujui] = useState(false);
  const [dokumenTerunggah, setDokumenTerunggah] = useState<
    Record<string, BerkasPengunduranDiri | null>
  >({});

  // Error per field & feedback aksi
  const [errors, setErrors] = useState<ValidasiPengunduranDiriErrors>({
    dokumen: {},
  });
  const [pesanSukses, setPesanSukses] = useState<string | null>(null);
  const [pesanErrorUmum, setPesanErrorUmum] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [konfirmasiBatal, setKonfirmasiBatal] = useState(false);
  const [canceling, setCanceling] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const token =
      typeof window !== "undefined"
        ? window.localStorage.getItem("access_token")
        : null;

    setLoading(true);
    fetchKonteksPengunduranDiri({
      accessToken: token,
      idUser,
      idKoperasi,
      idAnggota,
      noAnggota,
      jabatanAktif,
    })
      .then((konteks) => {
        if (!isMounted) return;
        setKetentuan(konteks.ketentuan);
        setRingkasanKeuangan(konteks.ringkasan_keuangan);
        setPengajuan(konteks.pengajuan_terkini);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [idUser, idKoperasi, idAnggota, noAnggota, jabatanAktif]);

  const sedangBerjalan = adaPengajuanBerjalan(pengajuan);
  const bisaDibatalkan = dapatMembatalkanPengajuan(pengajuan);

  const handlePilihBerkas = (
    syarat: SyaratDokumenPengunduranDiri,
    e: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const pesanGalat = validasiBerkasUnggahan(file, syarat);
    if (pesanGalat) {
      setErrors((prev) => ({
        ...prev,
        dokumen: {
          ...prev.dokumen,
          [syarat.kode]: pesanGalat,
        },
      }));
      e.target.value = "";
      return;
    }

    const berkasBaru: BerkasPengunduranDiri = {
      kode_dokumen: syarat.kode,
      nama_syarat: syarat.label,
      nama_file: file.name,
      ukuran_byte: file.size,
      mime_type: file.type,
      diunggah_pada: new Date().toISOString(),
    };

    setDokumenTerunggah((prev) => ({
      ...prev,
      [syarat.kode]: berkasBaru,
    }));

    setErrors((prev) => {
      const salinanDok = { ...prev.dokumen };
      delete salinanDok[syarat.kode];
      return {
        ...prev,
        dokumen: salinanDok,
      };
    });
  };

  const handleHapusBerkas = (kode: string) => {
    setDokumenTerunggah((prev) => ({
      ...prev,
      [kode]: null,
    }));
  };

  const handleSubmitForm = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPesanErrorUmum(null);
    setPesanSukses(null);

    const input = {
      no_anggota: noAnggota,
      nama_anggota: namaAnggota,
      tanggal_pengajuan: tanggalPengajuan,
      alasan,
      pernyataan_disetujui: pernyataanDisetujui,
      dokumen_terunggah: dokumenTerunggah,
    };

    const hasilValidasi = validasiFormPengunduranDiri(input, ketentuan);
    setErrors(hasilValidasi.errors);

    if (!hasilValidasi.valid) {
      setPesanErrorUmum(
        "Terdapat data atau dokumen wajib yang belum lengkap/valid. Silakan periksa pesan kesalahan pada masing-masing kolom.",
      );
      return;
    }

    setSubmitting(true);
    const token =
      typeof window !== "undefined"
        ? window.localStorage.getItem("access_token")
        : null;

    const res = await submitPengajuanPengunduranDiri({
      accessToken: token,
      idUser,
      idAnggota,
      input,
      ketentuan,
    });

    setSubmitting(false);

    if (!res.success) {
      setPesanErrorUmum(res.error.message);
      return;
    }

    setPengajuan(res.data);
    setFormTerbuka(false);
    setPesanSukses(
      "Pengajuan pengunduran diri berhasil dikirim dengan status 'Diajukan'. Notifikasi pengajuan telah diteruskan kepada Pengurus Koperasi.",
    );
  };

  const handleBatalkanPengajuan = async () => {
    if (!pengajuan) return;
    setCanceling(true);
    setPesanErrorUmum(null);
    setPesanSukses(null);

    const token =
      typeof window !== "undefined"
        ? window.localStorage.getItem("access_token")
        : null;

    const res = await batalkanPengajuanPengunduranDiri({
      accessToken: token,
      idUser,
      pengajuan,
    });

    setCanceling(false);
    setKonfirmasiBatal(false);

    if (!res.success) {
      setPesanErrorUmum(res.error.message);
      return;
    }

    setPengajuan(res.data);
    setPesanSukses(
      "Pengajuan pengunduran diri Anda telah dibatalkan (Status: Dibatalkan). Status keanggotaan Anda tetap Aktif.",
    );
  };

  const handleMulaiPengajuanBaru = () => {
    setPesanSukses(null);
    setPesanErrorUmum(null);
    setErrors({ dokumen: {} });
    setAlasan("");
    setPernyataanDisetujui(false);
    setDokumenTerunggah({});
    setFormTerbuka(true);
  };

  // Helper khusus developer untuk mensimulasikan perubahan status Flow 26 pada mode mock
  const handleSimulasiStatusDev = (statusTarget: StatusPengunduranDiri | "RESET") => {
    setPesanSukses(null);
    setPesanErrorUmum(null);
    if (statusTarget === "RESET") {
      simpanPengajuanLokal(null, idUser, noAnggota);
      setPengajuan(null);
      setFormTerbuka(false);
      return;
    }

    const base: PengajuanPengunduranDiri = pengajuan ?? {
      id_pengajuan: `RESIGN-${tanggalPengajuan.replace(/-/g, "")}-${String(
        idAnggota || 1,
      ).padStart(4, "0")}`,
      id_anggota: idAnggota,
      no_anggota: noAnggota,
      nama_anggota: namaAnggota,
      tanggal_pengajuan: tanggalPengajuan,
      alasan:
        alasan.trim() ||
        "Pindah domisili keluar daerah (contoh data mock simulasi alur).",
      status: "Diajukan",
      pernyataan_disetujui: true,
      dokumen: ketentuan.dokumen_wajib.map((s) => ({
        kode_dokumen: s.kode,
        nama_syarat: s.label,
        nama_file: `contoh_${s.kode}.pdf`,
        ukuran_byte: 245 * 1024,
        mime_type: "application/pdf",
        diunggah_pada: new Date().toISOString(),
      })),
      diperbarui_pada: new Date().toISOString(),
      is_mock: true,
    };

    const terbarui: PengajuanPengunduranDiri = {
      ...base,
      status: statusTarget,
      is_mock: true,
      diperbarui_pada: new Date().toISOString(),
      pemberitahuan_kewajiban:
        statusTarget === "Menunggu_Pelunasan"
          ? `Contoh data mock (Flow 26): Pengurus mengirim pemberitahuan bahwa masih terdapat kewajiban/tunggakan simpanan wajib sebesar ${formatRupiah(
              ringkasanKeuangan.total_seluruh_kewajiban || 400000,
            )} yang harus dilunasi sebelum perhitungan settlement.`
          : null,
      alasan_penolakan:
        statusTarget === "Ditolak"
          ? "Contoh data mock (Flow 26): Dokumen bukti kepemilikan simpanan tidak terbaca jelas dan kewajiban tertunggak belum diselesaikan."
          : null,
      penyelesaian:
        statusTarget === "Disetujui"
          ? {
              no_berita_acara: "BA-SETTLE/2026/XI/001 (contoh data mock)",
              tanggal_penyelesaian: tanggalPengajuan,
              total_hak_simpanan: ringkasanKeuangan.total_simpanan_tercatat,
              total_potongan_kewajiban:
                ringkasanKeuangan.total_seluruh_kewajiban,
              nominal_pencairan_bersih: ringkasanKeuangan.estimasi_hak_bersih,
              metode_pencairan: "Transfer",
              no_bukti_pencairan: "KW-CAIR/2026/XI/001 (contoh data mock)",
              tanggal_keluar_resmi: tanggalPengajuan,
            }
          : null,
    };

    simpanPengajuanLokal(terbarui, idUser, noAnggota);
    setPengajuan(terbarui);
    setFormTerbuka(false);
  };

  return (
    <section
      id="pengunduran-diri-koperasi"
      className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-5"
    >
      {/* Header Section */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2">
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
              Layanan Keanggotaan
            </span>
            {(ketentuan.is_mock || ringkasanKeuangan.is_mock) && (
              <span className="rounded-full bg-amber-400 border border-amber-500 px-2.5 py-0.5 text-[11px] font-bold text-amber-950">
                Contoh data mock
              </span>
            )}
          </div>
          <h3 className="text-base font-semibold text-slate-900">
            Pengunduran Diri / Keluar dari Koperasi
          </h3>
          <p className="text-xs text-slate-500 max-w-2xl leading-relaxed">
            Sesuai prinsip kesukarelaan keanggotaan koperasi (UU No. 25 Tahun
            1992), anggota berhak mengajukan pengunduran diri dengan memenuhi
            ketentuan administrasi serta penyelesaian kewajiban yang diatur
            dalam Anggaran Dasar / Anggaran Rumah Tangga (AD/ART) koperasi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setTampilkanDasarHukum((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            <span>⚖</span>
            <span>
              {tampilkanDasarHukum
                ? "Sembunyikan Dasar Hukum"
                : "Lihat Dasar Hukum & AD/ART"}
            </span>
          </button>

          {!sedangBerjalan && !formTerbuka && (
            <button
              type="button"
              onClick={handleMulaiPengajuanBaru}
              disabled={loading || statusKeanggotaan === "Keluar"}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 transition cursor-pointer"
            >
              Ajukan Pengunduran Diri
            </button>
          )}
        </div>
      </div>

      {/* Panel Rujukan Dasar Hukum & Ketentuan AD/ART */}
      {tampilkanDasarHukum && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 sm:p-5 space-y-4 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-200/80 pb-3">
            <div>
              <h4 className="font-semibold text-slate-900">
                Rujukan Dasar Hukum Perkoperasian
              </h4>
              <p className="text-[11px] text-slate-600 mt-0.5">
                {DASAR_HUKUM_PENGUNDURAN_DIRI.undang_undang}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {DASAR_HUKUM_PENGUNDURAN_DIRI.pasal_relevan.map((butir) => (
              <div
                key={butir.pasal}
                className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-1.5"
              >
                <p className="font-semibold text-slate-900">{butir.pasal}</p>
                <p className="text-[11px] text-slate-700 italic leading-relaxed">
                  &ldquo;{butir.kutipan_pokok}&rdquo;
                </p>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  {butir.penjelasan_atau_makna}
                </p>
              </div>
            ))}
          </div>

          {/* Ketentuan Prosedur dari Server (`ketentuan`) */}
          <div className="rounded-lg border border-amber-200/90 bg-amber-50/70 p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-amber-950">
                Ketentuan Prosedur AD/ART Koperasi (dari objek{" "}
                <code className="font-mono text-[11px]">ketentuan</code> server)
              </p>
              {ketentuan.is_mock && (
                <span className="rounded-md bg-amber-200/70 px-2 py-0.5 text-[10px] font-semibold text-amber-950">
                  Contoh data mock
                </span>
              )}
            </div>
            <p className="text-[11px] text-amber-900">
              <span className="font-medium">Sumber:</span>{" "}
              {ketentuan.sumber_ketentuan}
            </p>
            <ul className="list-disc pl-4 space-y-1 text-[11px] text-amber-900">
              <li>{ketentuan.catatan_masa_pemberitahuan}</li>
              <li>{ketentuan.catatan_penyelesaian_kewajiban}</li>
              <li>{ketentuan.catatan_pencairan_simpanan}</li>
            </ul>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-3 text-[11px] text-slate-600 space-y-1.5">
            <p className="leading-relaxed">
              <span className="font-semibold text-slate-800">
                Catatan Status Regulasi:
              </span>{" "}
              {DASAR_HUKUM_PENGUNDURAN_DIRI.catatan_status_perubahan_uu}
            </p>
            <p className="text-slate-500 italic">
              {DASAR_HUKUM_PENGUNDURAN_DIRI.disclaimer_bukan_nasihat_hukum}
            </p>
          </div>
        </div>
      )}

      {/* Notifikasi Sukses / Error */}
      {pesanSukses && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900 flex items-start justify-between gap-3"
        >
          <div className="space-y-0.5">
            <p className="font-semibold">Pembaruan Status Pengajuan</p>
            <p className="text-emerald-800 leading-relaxed">{pesanSukses}</p>
          </div>
          <button
            type="button"
            onClick={() => setPesanSukses(null)}
            className="text-emerald-700 hover:text-emerald-950 font-semibold cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {pesanErrorUmum && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900 flex items-start justify-between gap-3"
        >
          <div className="space-y-0.5">
            <p className="font-semibold">Periksa Kembali Pengajuan Anda</p>
            <p className="text-rose-800 leading-relaxed">{pesanErrorUmum}</p>
          </div>
          <button
            type="button"
            onClick={() => setPesanErrorUmum(null)}
            className="text-rose-700 hover:text-rose-950 font-semibold cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* =====================================================================
       * CABANG 1 FLOWCHART: "Ada pengajuan pengunduran diri yang sedang berjalan? -> YA -> Tampil status pengajuan"
       * (Juga menampilkan riwayat pengajuan terakhir apabila baru saja Dibatalkan / Ditolak)
       * ===================================================================== */}
      {pengajuan && !formTerbuka && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/80 pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-mono font-semibold text-slate-500">
                  No. Pengajuan: {pengajuan.id_pengajuan}
                </span>
                {pengajuan.is_mock && (
                  <span className="rounded-full bg-amber-400 border border-amber-500 px-2.5 py-0.5 text-[10px] font-bold text-amber-950">
                    Contoh data mock
                  </span>
                )}
              </div>
              <h4 className="text-sm font-semibold text-slate-900 mt-1">
                Status Pengajuan Pengunduran Diri Anda
              </h4>
            </div>
            <div>{renderStatusPengajuanBadge(pengajuan.status)}</div>
          </div>

          {/* Alur Tahapan (Flowchart Anggota -> Flow 26 Pengurus) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div
              className={`rounded-lg border p-3 ${
                pengajuan.status === "Diajukan"
                  ? "border-blue-300 bg-blue-50/70 text-blue-950"
                  : pengajuan.status === "Dibatalkan"
                  ? "border-slate-200 bg-slate-100 text-slate-600"
                  : "border-emerald-200 bg-emerald-50/60 text-emerald-950"
              }`}
            >
              <p className="font-semibold">1. Permohonan Diajukan</p>
              <p className="text-[11px] mt-0.5 opacity-85">
                Surat permohonan & dokumen wajib terkirim. Notifikasi masuk ke
                Pengurus.
              </p>
            </div>
            <div
              className={`rounded-lg border p-3 ${
                pengajuan.status === "Ditinjau" ||
                pengajuan.status === "Menunggu_Pelunasan"
                  ? "border-purple-300 bg-purple-50/70 text-purple-950"
                  : pengajuan.status === "Disetujui"
                  ? "border-emerald-200 bg-emerald-50/60 text-emerald-950"
                  : "border-slate-200 bg-white text-slate-500"
              }`}
            >
              <p className="font-semibold">
                2. Pemeriksaan Keuangan & Jabatan (Flow 26)
              </p>
              <p className="text-[11px] mt-0.5 opacity-85">
                Pengurus memeriksa berkas, tunggakan simpanan/kewajiban, dan
                pengakhiran jabatan aktif.
              </p>
            </div>
            <div
              className={`rounded-lg border p-3 ${
                pengajuan.status === "Disetujui"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-950"
                  : pengajuan.status === "Ditolak"
                  ? "border-rose-300 bg-rose-50 text-rose-950"
                  : "border-slate-200 bg-white text-slate-500"
              }`}
            >
              <p className="font-semibold">
                3. Penyelesaian (Settlement) & Buku Anggota
              </p>
              <p className="text-[11px] mt-0.5 opacity-85">
                Pencairan simpanan bersih, pencatatan status Berhenti di Buku
                Daftar Anggota.
              </p>
            </div>
          </div>

          {/* Pemberitahuan Kewajiban dari Pengurus (Flow 26) */}
          {pengajuan.pemberitahuan_kewajiban && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 space-y-1">
              <p className="font-semibold">
                Pemberitahuan Penyelesaian Kewajiban dari Pengurus
              </p>
              <p className="text-[11px] leading-relaxed">
                {pengajuan.pemberitahuan_kewajiban}
              </p>
            </div>
          )}

          {/* Alasan Penolakan dari Pengurus (Flow 26) */}
          {pengajuan.status === "Ditolak" && pengajuan.alasan_penolakan && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 p-4 text-xs text-rose-950 space-y-1">
              <p className="font-semibold">Alasan Penolakan Pengurus</p>
              <p className="text-[11px] leading-relaxed">
                {pengajuan.alasan_penolakan}
              </p>
            </div>
          )}

          {/* Berita Acara Penyelesaian / Settlement (Flow 26) */}
          {pengajuan.status === "Disetujui" && pengajuan.penyelesaian && (
            <div className="rounded-lg border border-emerald-300 bg-emerald-50/80 p-4 text-xs text-emerald-950 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200 pb-2">
                <p className="font-semibold">
                  Berita Acara Penyelesaian (Settlement) & Pencairan Simpanan
                </p>
                <span className="font-mono text-[11px]">
                  {pengajuan.penyelesaian.no_berita_acara}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <p className="text-[11px] text-emerald-800">
                    Total Hak Simpanan
                  </p>
                  <p className="font-semibold">
                    {formatRupiah(pengajuan.penyelesaian.total_hak_simpanan)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-emerald-800">
                    Potongan Kewajiban
                  </p>
                  <p className="font-semibold">
                    {formatRupiah(
                      pengajuan.penyelesaian.total_potongan_kewajiban,
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-emerald-800">
                    Nominal Pencairan Bersih (
                    {pengajuan.penyelesaian.metode_pencairan})
                  </p>
                  <p className="font-bold text-sm">
                    {formatRupiah(
                      pengajuan.penyelesaian.nominal_pencairan_bersih,
                    )}
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-emerald-800">
                No. Bukti Pencairan:{" "}
                <span className="font-mono font-semibold">
                  {pengajuan.penyelesaian.no_bukti_pencairan}
                </span>{" "}
                • Tanggal Keluar Resmi:{" "}
                <span className="font-semibold">
                  {formatTanggalIndo(
                    pengajuan.penyelesaian.tanggal_keluar_resmi,
                  )}
                </span>
              </p>
            </div>
          )}

          {/* Ringkasan Surat Permohonan & Dokumen Terunggah */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2">
              <p className="font-semibold text-slate-900">
                Rincian Surat Permohonan
              </p>
              <dl className="space-y-1.5 text-[11px]">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Nama & Nomor Anggota</dt>
                  <dd className="font-medium text-slate-900 text-right">
                    {pengajuan.nama_anggota} ({pengajuan.no_anggota})
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Tanggal Pengajuan</dt>
                  <dd className="font-medium text-slate-900">
                    {formatTanggalIndo(pengajuan.tanggal_pengajuan)}
                  </dd>
                </div>
                <div className="pt-1 border-t border-slate-100">
                  <dt className="text-slate-500 mb-0.5">
                    Alasan Pengunduran Diri:
                  </dt>
                  <dd className="text-slate-800 bg-slate-50 p-2.5 rounded border border-slate-200/70 leading-relaxed">
                    {pengajuan.alasan}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2">
              <p className="font-semibold text-slate-900">
                Dokumen Wajib yang Diunggah ({pengajuan.dokumen.length})
              </p>
              <ul className="space-y-2 text-[11px]">
                {pengajuan.dokumen.map((dok) => (
                  <li
                    key={dok.kode_dokumen}
                    className="flex items-center justify-between gap-2 rounded border border-slate-200/80 bg-slate-50/70 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 truncate">
                        {dok.nama_syarat}
                      </p>
                      <p className="text-[10px] text-slate-500 truncate">
                        {dok.nama_file} ({formatBatasUkuran(dok.ukuran_byte)})
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-emerald-500 border border-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                      Terlampir
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Diamond Flowchart: "Anggota membatalkan sebelum diproses?" */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-200/80">
            <p className="text-[11px] text-slate-500">
              {bisaDibatalkan
                ? "Selama status masih 'Diajukan' (belum ditinjau Pengurus), Anda masih dapat membatalkan permohonan ini."
                : pengajuan.status === "Dibatalkan" ||
                  pengajuan.status === "Ditolak"
                ? "Pengajuan ini sudah tidak aktif. Anda dapat mengajukan permohonan baru apabila diperlukan."
                : "Pengajuan sedang atau telah diproses oleh Pengurus sehingga tidak dapat dibatalkan sendiri dari dashboard."}
            </p>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {bisaDibatalkan && !konfirmasiBatal && (
                <button
                  type="button"
                  onClick={() => setKonfirmasiBatal(true)}
                  className="inline-flex items-center rounded-lg border border-red-700 bg-red-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-700 transition cursor-pointer"
                >
                  Batalkan Pengajuan Sebelum Diproses
                </button>
              )}

              {bisaDibatalkan && konfirmasiBatal && (
                <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5">
                  <span className="text-[11px] font-medium text-rose-900">
                    Yakin batalkan pengajuan?
                  </span>
                  <button
                    type="button"
                    disabled={canceling}
                    onClick={handleBatalkanPengajuan}
                    className="rounded bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                  >
                    {canceling ? "Membatalkan..." : "Ya, Batalkan"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setKonfirmasiBatal(false)}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Tidak
                  </button>
                </div>
              )}

              {!sedangBerjalan && (
                <button
                  type="button"
                  onClick={handleMulaiPengajuanBaru}
                  className="inline-flex items-center rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition cursor-pointer"
                >
                  Buat Pengajuan Baru
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
       * CABANG 2 FLOWCHART: "Ada pengajuan pengunduran diri yang sedang berjalan? -> TIDAK"
       * 1. Tampil ringkasan: simpanan saya, tunggakan, kewajiban lain
       * 2. Form surat permohonan: identitas & nomor anggota otomatis, isi alasan, tanggal otomatis
       * 3. Sistem ambil daftar dokumen wajib -> Anggota unggah dokumen -> Validasi per field
       * 4. Centang pernyataan -> Submit (status Diajukan)
       * ===================================================================== */}
      {!sedangBerjalan && formTerbuka && (
        <form
          onSubmit={handleSubmitForm}
          noValidate
          className="space-y-6 pt-2"
        >
          {/* LANGKAH 1: Tampil Ringkasan Simpanan, Tunggakan, dan Kewajiban Lain */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/80 pb-3">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Tahap 1 • Ringkasan Catatan Keuangan Anggota
                </span>
                <h4 className="text-sm font-semibold text-slate-900 mt-0.5">
                  Simpanan Saya, Tunggakan, dan Kewajiban Lain
                </h4>
              </div>
              {ringkasanKeuangan.is_mock && (
                <span className="self-start sm:self-auto rounded-full bg-amber-400 border border-amber-500 px-2.5 py-0.5 text-[11px] font-bold text-amber-950">
                  Contoh data mock
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-1">
                <p className="text-[11px] text-slate-500">
                  Simpanan Pokok & Wajib Terbayar
                </p>
                <p className="text-sm font-semibold text-slate-900">
                  {formatRupiah(
                    ringkasanKeuangan.simpanan_pokok_terbayar +
                      ringkasanKeuangan.simpanan_wajib_terbayar,
                  )}
                </p>
                <p className="text-[10px] text-slate-400">
                  Pokok:{" "}
                  {formatRupiah(ringkasanKeuangan.simpanan_pokok_terbayar)} •
                  Wajib:{" "}
                  {formatRupiah(ringkasanKeuangan.simpanan_wajib_terbayar)}
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-1">
                <p className="text-[11px] text-slate-500">
                  Saldo Simpanan Sukarela
                </p>
                <p className="text-sm font-semibold text-emerald-700">
                  {formatRupiah(ringkasanKeuangan.saldo_simpanan_sukarela)}
                </p>
                <p className="text-[10px] text-slate-400">
                  Total Simpanan:{" "}
                  {formatRupiah(ringkasanKeuangan.total_simpanan_tercatat)}
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-1">
                <p className="text-[11px] text-slate-500">
                  Tunggakan & Kewajiban Lain
                </p>
                <p
                  className={`text-sm font-semibold ${
                    ringkasanKeuangan.total_seluruh_kewajiban > 0
                      ? "text-amber-800"
                      : "text-slate-900"
                  }`}
                >
                  {formatRupiah(ringkasanKeuangan.total_seluruh_kewajiban)}
                </p>
                <p className="text-[10px] text-slate-400">
                  Tunggakan SW:{" "}
                  {formatRupiah(ringkasanKeuangan.total_tunggakan_simpanan)} •
                  Lainnya:{" "}
                  {formatRupiah(ringkasanKeuangan.total_kewajiban_lain)}
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-1">
                <p className="text-[11px] text-slate-500">
                  Estimasi Hak Simpanan Bersih
                </p>
                <p className="text-sm font-bold text-slate-900">
                  {formatRupiah(ringkasanKeuangan.estimasi_hak_bersih)}
                </p>
                <p className="text-[10px] text-slate-400">
                  Sebelum perhitungan SHU pada Berita Acara Pengurus
                </p>
              </div>
            </div>

            {ringkasanKeuangan.rincian_kewajiban.length > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50/80 p-3.5 text-xs space-y-2">
                <p className="font-semibold text-amber-950">
                  Catatan Kewajiban Belum Lunas ({ringkasanKeuangan.rincian_kewajiban.length}{" "}
                  item)
                </p>
                <p className="text-[11px] text-amber-900 leading-relaxed">
                  Sesuai alur pemeriksaan Pengurus (Flow 26), Anda tetap dapat
                  mengirim pengajuan sekarang, namun Pengurus akan meminta
                  pelunasan atau memperhitungkan kewajiban berikut sebelum
                  pencairan simpanan disetujui:
                </p>
                <ul className="space-y-1 text-[11px] text-amber-950">
                  {ringkasanKeuangan.rincian_kewajiban.map((item) => (
                    <li
                      key={item.id_kewajiban}
                      className="flex items-center justify-between gap-2 rounded bg-white/80 px-2.5 py-1.5 border border-amber-200/70"
                    >
                      <span>
                        {item.deskripsi}{" "}
                        <span className="text-[10px] text-amber-700">
                          ({item.status})
                        </span>
                      </span>
                      <span className="font-semibold">
                        {formatRupiah(item.nominal_sisa)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {ringkasanKeuangan.jabatan_aktif.length > 0 && (
              <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-3.5 text-xs text-blue-950 space-y-1">
                <p className="font-semibold">
                  Informasi Jabatan Aktif:{" "}
                  {ringkasanKeuangan.jabatan_aktif.join(", ")}
                </p>
                <p className="text-[11px] text-blue-800 leading-relaxed">
                  Anda tercatat masih memegang jabatan aktif di koperasi. Pada
                  tahap peninjauan Pengurus (Flow 26), jabatan aktif akan
                  diakhiri terlebih dahulu sebelum pengunduran diri disahkan.
                </p>
              </div>
            )}
          </div>

          {/* LANGKAH 2: Form Surat Permohonan (Identitas & Nomor Anggota Otomatis, Isi Alasan, Tanggal Otomatis) */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Tahap 2 • Formulir Surat Permohonan
              </span>
              <h4 className="text-sm font-semibold text-slate-900 mt-0.5">
                Identitas Anggota (Terisi Otomatis) & Alasan Pengunduran Diri
              </h4>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <label className="block text-[11px] text-slate-500">
                  Nama Lengkap Anggota (Otomatis)
                </label>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {namaAnggota}
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <label className="block text-[11px] text-slate-500">
                  Nomor Anggota (Otomatis)
                </label>
                <p className="font-mono font-semibold text-slate-900 mt-0.5">
                  {noAnggota}
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <label className="block text-[11px] text-slate-500">
                  Tanggal Pengajuan (Otomatis)
                </label>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {formatTanggalIndo(tanggalPengajuan)} ({tanggalPengajuan})
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <label className="block text-[11px] text-slate-500">
                  NIK Terdaftar
                </label>
                <p className="font-mono font-medium text-slate-800 mt-0.5">
                  {nikMasked || "Terdaftar di profil individu"}
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <label className="block text-[11px] text-slate-500">
                  Jenis Keanggotaan & Unit Kerja
                </label>
                <p className="font-medium text-slate-800 mt-0.5">
                  {jenisAnggota} • {unitKerja}
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <label className="block text-[11px] text-slate-500">
                  Tanggal Bergabung
                </label>
                <p className="font-medium text-slate-800 mt-0.5">
                  {tanggalMasuk}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="alasan-pengunduran-diri"
                className="block text-xs font-semibold text-slate-900"
              >
                Alasan Pengunduran Diri <span className="text-rose-600">*</span>
              </label>
              <textarea
                id="alasan-pengunduran-diri"
                rows={3}
                value={alasan}
                onChange={(e) => {
                  setAlasan(e.target.value);
                  if (errors.alasan) {
                    setErrors((prev) => ({ ...prev, alasan: undefined }));
                  }
                }}
                placeholder="Tuliskan alasan pengunduran diri Anda secara jelas untuk keperluan pencatatan surat permohonan dan Buku Daftar Anggota..."
                aria-invalid={Boolean(errors.alasan)}
                className={`w-full rounded-lg border px-3.5 py-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 ${
                  errors.alasan
                    ? "border-rose-400 bg-rose-50/40 focus:ring-rose-500"
                    : "border-slate-300 bg-white focus:ring-slate-900"
                }`}
              />
              {errors.alasan && (
                <p
                  role="alert"
                  className="text-[11px] font-medium text-rose-600"
                >
                  ⚠ {errors.alasan}
                </p>
              )}
            </div>
          </div>

          {/* LANGKAH 3: Unggah Dokumen Wajib (dengan Validasi Error Per Field) */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Tahap 3 • Unggah Dokumen Persyaratan Wajib
                </span>
                <h4 className="text-sm font-semibold text-slate-900 mt-0.5">
                  Daftar Dokumen Wajib Pengunduran Diri
                </h4>
              </div>
              {ketentuan.is_mock && (
                <span className="self-start sm:self-auto rounded-full bg-amber-400 border border-amber-500 px-2.5 py-0.5 text-[11px] font-bold text-amber-950">
                  Syarat dari contoh data mock
                </span>
              )}
            </div>

            <div className="space-y-3">
              {ketentuan.dokumen_wajib.map((syarat) => {
                const berkas = dokumenTerunggah[syarat.kode];
                const pesanErrorField = errors.dokumen[syarat.kode];

                return (
                  <div
                    key={syarat.kode}
                    className={`rounded-xl border p-4 transition ${
                      pesanErrorField
                        ? "border-rose-300 bg-rose-50/40"
                        : berkas
                        ? "border-emerald-200 bg-emerald-50/30"
                        : "border-slate-200 bg-slate-50/50"
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-semibold text-slate-900">
                            {syarat.label}
                            {syarat.wajib && (
                              <span className="text-rose-600 ml-1">*</span>
                            )}
                          </p>
                          {berkas ? (
                            <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white">
                              ✓ Siap Diunggah
                            </span>
                          ) : (
                            <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-medium text-slate-700">
                              Wajib
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {syarat.deskripsi}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          Format: {formatLabelMime(syarat.format_diterima)} •
                          Maks. {formatBatasUkuran(syarat.maks_ukuran_byte)}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <label className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition cursor-pointer">
                          <span>
                            {berkas ? "Ganti Berkas" : "Pilih Berkas"}
                          </span>
                          <input
                            type="file"
                            accept={syarat.format_diterima.join(",")}
                            onChange={(e) => handlePilihBerkas(syarat, e)}
                            className="sr-only"
                          />
                        </label>
                        {berkas && (
                          <button
                            type="button"
                            onClick={() => handleHapusBerkas(syarat.kode)}
                            className="rounded-lg border border-red-700 bg-red-600 px-2.5 py-2 text-xs font-bold text-white hover:bg-red-700 transition cursor-pointer"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    </div>

                    {berkas && (
                      <div className="mt-2.5 flex items-center justify-between rounded-lg bg-white border border-emerald-200/80 px-3 py-2 text-[11px] text-slate-700">
                        <span className="font-medium truncate">
                          📄 {berkas.nama_file}
                        </span>
                        <span className="text-slate-400 shrink-0 ml-2">
                          {formatBatasUkuran(berkas.ukuran_byte)}
                        </span>
                      </div>
                    )}

                    {pesanErrorField && (
                      <p
                        role="alert"
                        className="mt-2 text-[11px] font-medium text-rose-600"
                      >
                        ⚠ {pesanErrorField}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* LANGKAH 4: Centang Pernyataan & Submit */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 space-y-4">
            <div className="space-y-1.5">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pernyataanDisetujui}
                  onChange={(e) => {
                    setPernyataanDisetujui(e.target.checked);
                    if (errors.pernyataan_disetujui) {
                      setErrors((prev) => ({
                        ...prev,
                        pernyataan_disetujui: undefined,
                      }));
                    }
                  }}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                />
                <span className="text-xs text-slate-800 leading-relaxed">
                  <span className="font-semibold">
                    Pernyataan Kesediaan Anggota:
                  </span>{" "}
                  Saya mengajukan pengunduran diri secara sukarela, bersedia
                  melunasi seluruh kewajiban/tunggakan yang masih tercatat di
                  koperasi, dan menerima hasil perhitungan penyelesaian
                  (settlement) serta pencairan hak simpanan sesuai ketentuan
                  Anggaran Dasar dan Anggaran Rumah Tangga (AD/ART) koperasi.
                </span>
              </label>

              {errors.pernyataan_disetujui && (
                <p
                  role="alert"
                  className="text-[11px] font-medium text-rose-600 pl-7"
                >
                  ⚠ {errors.pernyataan_disetujui}
                </p>
              )}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-3 pt-2 border-t border-slate-200/80">
              <button
                type="button"
                onClick={() => setFormTerbuka(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-rose-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 transition cursor-pointer"
              >
                {submitting
                  ? "Mengirim Pengajuan..."
                  : "Submit Pengajuan Pengunduran Diri"}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Panel Alat Bantu Simulasi Developer (Hanya untuk menguji seluruh cabang Flowchart saat mode mock) */}
      {(ketentuan.is_mock || pengajuan?.is_mock) && (
        <details className="rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-3 text-[11px] text-slate-600">
          <summary className="font-semibold text-slate-700 cursor-pointer select-none">
            🛠 Alat Uji Simulasi Alur Flowchart (Contoh Data Mock — Khusus
            Developer)
          </summary>
          <div className="mt-2.5 space-y-2">
            <p className="text-slate-500">
              Gunakan tombol di bawah untuk menguji tampilan berbagai status
              pada Flowchart Anggota & Flow 26 Pengurus:
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => handleSimulasiStatusDev("Diajukan")}
                className="rounded border border-blue-700 bg-blue-600 px-2.5 py-1 font-bold text-white hover:bg-blue-700 cursor-pointer"
              >
                Status: Diajukan (Bisa Dibatalkan)
              </button>
              <button
                type="button"
                onClick={() => handleSimulasiStatusDev("Ditinjau")}
                className="rounded border border-purple-700 bg-purple-600 px-2.5 py-1 font-bold text-white hover:bg-purple-700 cursor-pointer"
              >
                Status: Ditinjau Pengurus
              </button>
              <button
                type="button"
                onClick={() => handleSimulasiStatusDev("Menunggu_Pelunasan")}
                className="rounded border border-amber-500 bg-amber-400 px-2.5 py-1 font-bold text-amber-950 hover:bg-amber-500 cursor-pointer"
              >
                Status: Ada Kewajiban Belum Lunas
              </button>
              <button
                type="button"
                onClick={() => handleSimulasiStatusDev("Disetujui")}
                className="rounded border border-emerald-600 bg-emerald-500 px-2.5 py-1 font-bold text-white hover:bg-emerald-600 cursor-pointer"
              >
                Status: Disetujui & Settlement Cair
              </button>
              <button
                type="button"
                onClick={() => handleSimulasiStatusDev("Ditolak")}
                className="rounded border border-red-700 bg-red-600 px-2.5 py-1 font-bold text-white hover:bg-red-700 cursor-pointer"
              >
                Status: Ditolak Pengurus
              </button>
              <button
                type="button"
                onClick={() => handleSimulasiStatusDev("RESET")}
                className="rounded border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Reset (Belum Ada Pengajuan)
              </button>
            </div>
          </div>
        </details>
      )}
    </section>
  );
}
