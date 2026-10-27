"use client";

import { useEffect, useState } from "react";

import PengurusShell from "../../_components/PengurusShell";
import {
  AlertBox,
  BukanPengurusCard,
  FullPageSpinner,
  InlineSpinner,
} from "../../_components/PengurusStates";
import { usePengurusSession } from "../../_hooks/usePengurusSession";
import {
  fetchKonfigurasiPendaftaran,
  simpanKonfigurasiPendaftaran,
} from "@/lib/pendaftaran";
import type {
  KonfigurasiStatus,
  SyaratBerkas,
} from "@/types/pendaftaran";

/** Ekstensi yang boleh dipilih di UI. */
const PILIHAN_TIPE_FILE = [
  "pdf",
  "jpg",
  "jpeg",
  "png",
  "doc",
  "docx",
] as const;

/** Batas ukuran yang disediakan sebagai preset (dalam KB). */
const PRESET_UKURAN = [512, 1024, 2048, 5120] as const;

/** Baris syarat berkas baru dengan nilai default yang masuk akal. */
function syaratBaru(urutan: number): SyaratBerkas {
  return {
    nama_berkas: "",
    wajib: true,
    tipe_file: ["pdf"],
    max_size_kb: 2048,
    urutan,
  };
}

interface ErrorBaris {
  nama?: string;
  tipe?: string;
  ukuran?: string;
}

export default function PengaturanPendaftaranPage() {
  const session = usePengurusSession();
  const idKoperasi = session.koperasiAktif?.id_koperasi ?? null;

  const [loading, setLoading] = useState(true);
  const [memuatGagal, setMemuatGagal] = useState<string | null>(null);
  /** Naikkan nilainya untuk memicu muat ulang dari tombol. */
  const [reloadKey, setReloadKey] = useState(0);

  const [status, setStatus] = useState<KonfigurasiStatus>("Closed");
  const [syarat, setSyarat] = useState<SyaratBerkas[]>([]);

  const [menyimpan, setMenyimpan] = useState(false);
  const [pesanSukses, setPesanSukses] = useState<string | null>(null);
  const [pesanError, setPesanError] = useState<string | null>(null);
  const [errorBaris, setErrorBaris] = useState<Record<number, ErrorBaris>>({});

  useEffect(() => {
    if (session.loading || idKoperasi === null) return;

    let batal = false;

    void (async () => {
      const token = localStorage.getItem("access_token");
      if (!token) return;

      const result = await fetchKonfigurasiPendaftaran(token, idKoperasi);
      if (batal) return;

      setMemuatGagal(null);

      if (!result.success) {
        setMemuatGagal(
          result.error.code === "UNAUTHORIZED"
            ? "Sesi Anda berakhir. Silakan login ulang."
            : result.error.message,
        );
        setLoading(false);
        return;
      }

      setStatus(result.data.status);
      setSyarat(
        [...(result.data.syarat_berkas ?? [])].sort(
          (a, b) => a.urutan - b.urutan,
        ),
      );
      setLoading(false);
    })();

    return () => {
      batal = true;
    };
  }, [session.loading, idKoperasi, reloadKey]);

  /** Muat ulang dari aksi pengguna (menampilkan spinner). */
  const muatUlang = () => {
    setLoading(true);
    setPesanSukses(null);
    setPesanError(null);
    setErrorBaris({});
    setReloadKey((k) => k + 1);
  };

  /* ---------------- Operasi daftar berkas ---------------- */

  const tambahBaris = () => {
    setSyarat((prev) => [...prev, syaratBaru(prev.length + 1)]);
    setPesanSukses(null);
  };

  const hapusBaris = (idx: number) => {
    setSyarat((prev) =>
      prev
        .filter((_, i) => i !== idx)
        .map((item, i) => ({ ...item, urutan: i + 1 })),
    );
    setErrorBaris({});
    setPesanSukses(null);
  };

  const geserBaris = (idx: number, arah: -1 | 1) => {
    setSyarat((prev) => {
      const target = idx + arah;
      if (target < 0 || target >= prev.length) return prev;
      const salinan = [...prev];
      [salinan[idx], salinan[target]] = [salinan[target], salinan[idx]];
      return salinan.map((item, i) => ({ ...item, urutan: i + 1 }));
    });
    setPesanSukses(null);
  };

  const ubahBaris = (idx: number, patch: Partial<SyaratBerkas>) => {
    setSyarat((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    );
    setPesanSukses(null);
  };

  const toggleTipe = (idx: number, tipe: string) => {
    setSyarat((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const sudahAda = item.tipe_file.includes(tipe);
        const tipeBaru = sudahAda
          ? item.tipe_file.filter((t) => t !== tipe)
          : [...item.tipe_file, tipe];
        return { ...item, tipe_file: tipeBaru };
      }),
    );
    setPesanSukses(null);
  };

  /* ---------------- Validasi & simpan ---------------- */

  const validasi = (): boolean => {
    const error: Record<number, ErrorBaris> = {};

    syarat.forEach((item, idx) => {
      const e: ErrorBaris = {};
      if (!item.nama_berkas.trim()) {
        e.nama = "Nama berkas wajib diisi.";
      }
      if (item.tipe_file.length === 0) {
        e.tipe = "Pilih minimal satu tipe file.";
      }
      if (!Number.isFinite(item.max_size_kb) || item.max_size_kb < 1) {
        e.ukuran = "Ukuran maksimal harus lebih dari 0 KB.";
      }
      if (Object.keys(e).length > 0) error[idx] = e;
    });

    setErrorBaris(error);
    return Object.keys(error).length === 0;
  };

  const handleSimpan = async () => {
    setPesanError(null);
    setPesanSukses(null);

    if (!validasi()) {
      setPesanError("Periksa kembali berkas yang ditandai merah.");
      return;
    }

    const token = localStorage.getItem("access_token");
    if (!token || idKoperasi === null) {
      setPesanError("Sesi Anda berakhir. Silakan login ulang.");
      return;
    }

    setMenyimpan(true);

    const payload = {
      status,
      syarat_berkas: syarat.map((item, i) => ({
        ...(item.id_syarat ? { id_syarat: item.id_syarat } : {}),
        nama_berkas: item.nama_berkas.trim(),
        wajib: item.wajib,
        tipe_file: item.tipe_file,
        max_size_kb: item.max_size_kb,
        urutan: i + 1,
      })),
    };

    const result = await simpanKonfigurasiPendaftaran(
      token,
      idKoperasi,
      payload,
    );

    if (!result.success) {
      setPesanError(result.error.message);
      setMenyimpan(false);
      return;
    }

    setStatus(result.data.status);
    setSyarat(
      [...(result.data.syarat_berkas ?? [])].sort(
        (a, b) => a.urutan - b.urutan,
      ),
    );
    setPesanSukses("Pengaturan pendaftaran berhasil disimpan.");
    setMenyimpan(false);
  };

  /* ---------------- Render ---------------- */

  if (session.loading) {
    return <FullPageSpinner />;
  }

  if (!session.koperasiAktif || idKoperasi === null) {
    return (
      <PengurusShell
        session={session}
        activeId="pengaturan"
        title="Pengaturan Pendaftaran"
      >
        <BukanPengurusCard
          judul="Tidak Ada Koperasi yang Dikelola"
          deskripsi="Pengaturan pendaftaran hanya tersedia bagi pengurus dengan jabatan aktif pada suatu koperasi."
          tautanLabel="Kembali ke Ringkasan Pengurus"
          tautanHref="/dashboard/pengurus"
        />
      </PengurusShell>
    );
  }

  return (
    <PengurusShell
      session={session}
      activeId="pengaturan"
      title="Pengaturan Pendaftaran"
      subtitle={session.koperasiAktif.koperasi.nama_koperasi}
      topbarBadge={status === "Open" ? "Pendaftaran Dibuka" : "Pendaftaran Ditutup"}
    >
      {loading ? (
        <InlineSpinner label="Memuat konfigurasi pendaftaran..." />
      ) : memuatGagal ? (
        <AlertBox tone="error">
          <p className="font-medium">Gagal memuat konfigurasi</p>
          <p className="mt-1">{memuatGagal}</p>
          <button
            type="button"
            onClick={muatUlang}
            className="mt-3 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-[11px] font-medium text-red-700 hover:bg-red-50"
          >
            Coba lagi
          </button>
        </AlertBox>
      ) : (
        <>
          {pesanError && <AlertBox tone="error">{pesanError}</AlertBox>}
          {pesanSukses && <AlertBox tone="success">{pesanSukses}</AlertBox>}

          {/* Status pendaftaran */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-sm font-semibold text-slate-900">
                Status Pendaftaran
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Menentukan apakah calon anggota dapat mengirim formulir
                pendaftaran ke koperasi ini.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {(["Open", "Closed"] as KonfigurasiStatus[]).map((nilai) => {
                const aktif = status === nilai;
                return (
                  <button
                    key={nilai}
                    type="button"
                    onClick={() => {
                      setStatus(nilai);
                      setPesanSukses(null);
                    }}
                    className={`rounded-lg border px-4 py-2.5 text-xs font-medium transition ${
                      aktif
                        ? nilai === "Open"
                          ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                          : "border-slate-300 bg-slate-900 text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {nilai === "Open" ? "Dibuka (Open)" : "Ditutup (Closed)"}
                  </button>
                );
              })}
            </div>

            <p className="text-[11px] text-slate-400">
              {status === "Open"
                ? "Calon anggota dapat melihat tombol daftar pada profil koperasi."
                : "Formulir pendaftaran disembunyikan dari calon anggota."}
            </p>
          </section>

          {/* Syarat berkas */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="border-b border-slate-100 pb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Berkas yang Dibutuhkan
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Daftar berkas yang harus diunggah calon anggota, sesuai urutan
                  tampil.
                </p>
              </div>
              <button
                type="button"
                onClick={tambahBaris}
                className="shrink-0 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 transition"
              >
                + Tambah Berkas
              </button>
            </div>

            {syarat.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/50 p-8 text-center">
                <p className="text-xs font-semibold text-slate-700">
                  Belum Ada Berkas
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Pendaftaran dapat dikirim tanpa berkas. Tambahkan bila koperasi
                  mensyaratkan dokumen tertentu.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {syarat.map((item, idx) => {
                  const err = errorBaris[idx] ?? {};
                  return (
                    <div
                      key={idx}
                      className={`rounded-lg border p-4 space-y-3 ${
                        Object.keys(err).length > 0
                          ? "border-red-200 bg-red-50/30"
                          : "border-slate-200 bg-slate-50/40"
                      }`}
                    >
                      {/* Baris atas: urutan + nama + hapus */}
                      <div className="flex items-start gap-3">
                        <div className="flex flex-col items-center gap-1 pt-1">
                          <button
                            type="button"
                            onClick={() => geserBaris(idx, -1)}
                            disabled={idx === 0}
                            aria-label="Naikkan urutan"
                            className="rounded border border-slate-200 bg-white px-1.5 text-[10px] text-slate-500 disabled:opacity-30 hover:bg-slate-100"
                          >
                            ▲
                          </button>
                          <span className="text-[10px] font-mono text-slate-400">
                            {idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => geserBaris(idx, 1)}
                            disabled={idx === syarat.length - 1}
                            aria-label="Turunkan urutan"
                            className="rounded border border-slate-200 bg-white px-1.5 text-[10px] text-slate-500 disabled:opacity-30 hover:bg-slate-100"
                          >
                            ▼
                          </button>
                        </div>

                        <div className="flex-1 min-w-0 space-y-3">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">
                              Nama Berkas <span className="text-red-500">*</span>
                            </label>
                            <input
                              type="text"
                              value={item.nama_berkas}
                              onChange={(e) =>
                                ubahBaris(idx, { nama_berkas: e.target.value })
                              }
                              placeholder="mis. Kartu Tanda Penduduk"
                              className={`w-full rounded-lg border bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:ring-2 ${
                                err.nama
                                  ? "border-red-300 focus:ring-red-100"
                                  : "border-slate-200 focus:ring-slate-200"
                              }`}
                            />
                            {err.nama && (
                              <p className="mt-1 text-[11px] text-red-600">
                                {err.nama}
                              </p>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {/* Wajib / opsional */}
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                Sifat
                              </label>
                              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                                {[
                                  { nilai: true, label: "Wajib" },
                                  { nilai: false, label: "Opsional" },
                                ].map((opsi) => (
                                  <button
                                    key={String(opsi.nilai)}
                                    type="button"
                                    onClick={() =>
                                      ubahBaris(idx, { wajib: opsi.nilai })
                                    }
                                    className={`rounded-md px-3 py-1.5 text-[11px] font-medium transition ${
                                      item.wajib === opsi.nilai
                                        ? "bg-slate-900 text-white"
                                        : "text-slate-600 hover:bg-slate-100"
                                    }`}
                                  >
                                    {opsi.label}
                                  </button>
                                ))}
                              </div>
                            </div>

                            {/* Ukuran maksimal */}
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                Ukuran Maksimal (KB){" "}
                                <span className="text-red-500">*</span>
                              </label>
                              <div className="flex items-center gap-2">
                                <input
                                  type="number"
                                  min={1}
                                  value={item.max_size_kb}
                                  onChange={(e) =>
                                    ubahBaris(idx, {
                                      max_size_kb: Number(e.target.value),
                                    })
                                  }
                                  className={`w-24 rounded-lg border bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:ring-2 ${
                                    err.ukuran
                                      ? "border-red-300 focus:ring-red-100"
                                      : "border-slate-200 focus:ring-slate-200"
                                  }`}
                                />
                                <div className="flex flex-wrap gap-1">
                                  {PRESET_UKURAN.map((kb) => (
                                    <button
                                      key={kb}
                                      type="button"
                                      onClick={() =>
                                        ubahBaris(idx, { max_size_kb: kb })
                                      }
                                      className={`rounded border px-1.5 py-0.5 text-[10px] ${
                                        item.max_size_kb === kb
                                          ? "border-slate-900 bg-slate-900 text-white"
                                          : "border-slate-200 bg-white text-slate-500 hover:bg-slate-100"
                                      }`}
                                    >
                                      {kb >= 1024 ? `${kb / 1024} MB` : `${kb} KB`}
                                    </button>
                                  ))}
                                </div>
                              </div>
                              {err.ukuran && (
                                <p className="mt-1 text-[11px] text-red-600">
                                  {err.ukuran}
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Tipe file */}
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">
                              Tipe File Diizinkan{" "}
                              <span className="text-red-500">*</span>
                            </label>
                            <div className="flex flex-wrap gap-1.5">
                              {PILIHAN_TIPE_FILE.map((tipe) => {
                                const dipilih = item.tipe_file.includes(tipe);
                                return (
                                  <button
                                    key={tipe}
                                    type="button"
                                    onClick={() => toggleTipe(idx, tipe)}
                                    className={`rounded-md border px-2 py-1 text-[10px] font-mono uppercase transition ${
                                      dipilih
                                        ? "border-slate-900 bg-slate-900 text-white"
                                        : "border-slate-200 bg-white text-slate-500 hover:bg-slate-100"
                                    }`}
                                  >
                                    {tipe}
                                  </button>
                                );
                              })}
                            </div>
                            {err.tipe && (
                              <p className="mt-1 text-[11px] text-red-600">
                                {err.tipe}
                              </p>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => hapusBaris(idx)}
                          className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-red-600 hover:bg-red-50"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Aksi simpan */}
          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={muatUlang}
              disabled={menyimpan}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Batalkan Perubahan
            </button>
            <button
              type="button"
              onClick={() => void handleSimpan()}
              disabled={menyimpan}
              className="rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 transition"
            >
              {menyimpan ? "Menyimpan..." : "Simpan Pengaturan"}
            </button>
          </div>
        </>
      )}
    </PengurusShell>
  );
}
