"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

import BarisBerkas from "../../_components/BarisBerkas";
import PengurusShell from "../../_components/PengurusShell";
import {
  AlertBox,
  BukanPengurusCard,
  FullPageSpinner,
  InlineSpinner,
  StatusBadge,
} from "../../_components/PengurusStates";
import { SYARAT_PENDAFTARAN } from "../../_config/pendaftaran";
import type { KunciSyarat } from "../../_config/pendaftaran";
import { formatTanggal, formatWaktu } from "../../_utils/format";
import { usePengurusSession } from "../../_hooks/usePengurusSession";
import {
  fetchDetailPendaftaran,
  setujuiPendaftaran,
  tolakPendaftaran,
} from "@/lib/pendaftaran";
import type { PendaftaranDetail } from "@/types/pendaftaran";

/**
 * Nilai satu syarat pendaftaran, ditampilkan **tanpa sensor**.
 *
 * Syarat bersifat statis (`_config/pendaftaran.ts`); pemetaan ini hanya
 * menyesuaikan bentuk `PendaftaranDetail` dengan label yang tampil.
 */
function nilaiSyarat(detail: PendaftaranDetail, kunci: KunciSyarat): string {
  switch (kunci) {
    case "nama":
      return detail.nama_pendaftar || "—";
    case "nik":
      return detail.nik ?? "—";
    case "ttl": {
      const tempat = detail.tempat_lahir?.trim();
      const tanggal = detail.tanggal_lahir
        ? formatTanggal(detail.tanggal_lahir)
        : null;
      return [tempat, tanggal].filter(Boolean).join(", ") || "—";
    }
    case "jenis_kelamin":
      if (detail.jenis_kelamin === "L") return "Laki-laki";
      if (detail.jenis_kelamin === "P") return "Perempuan";
      return "—";
    case "alamat":
      return detail.alamat ?? "—";
    case "telepon":
      return detail.no_telepon ?? "—";
  }
}

export default function DetailPendaftaranPage() {
  const params = useParams<{ id: string }>();
  const idPendaftaran = Number(params?.id);

  const session = usePengurusSession();
  const idKoperasi = session.koperasiAktif?.id_koperasi ?? null;

  const [detail, setDetail] = useState<PendaftaranDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [galat, setGalat] = useState<string | null>(null);
  /** Naikkan nilainya untuk memicu muat ulang dari tombol. */
  const [reloadKey, setReloadKey] = useState(0);

  const [memproses, setMemproses] = useState(false);
  const [pesanError, setPesanError] = useState<string | null>(null);
  const [pesanSukses, setPesanSukses] = useState<string | null>(null);

  const [dialogTolak, setDialogTolak] = useState(false);
  const [alasan, setAlasan] = useState("");
  const [errorAlasan, setErrorAlasan] = useState<string | null>(null);

  useEffect(() => {
    if (session.loading || idKoperasi === null) return;

    let batal = false;

    void (async () => {
      const token = localStorage.getItem("access_token");
      if (!token || !Number.isFinite(idPendaftaran)) return;

      const result = await fetchDetailPendaftaran(
        token,
        idKoperasi,
        idPendaftaran,
      );
      if (batal) return;

      setGalat(null);

      if (!result.success) {
        setGalat(result.error.message);
        setDetail(null);
        setLoading(false);
        return;
      }

      const data = result.data;
      // Jaga-jaga bila backend membalas `success: true` tanpa `data`.
      if (!data) {
        setGalat("Data pendaftaran tidak ditemukan.");
        setDetail(null);
        setLoading(false);
        return;
      }

      setDetail(data);
      setLoading(false);
    })();

    return () => {
      batal = true;
    };
  }, [session.loading, idKoperasi, idPendaftaran, reloadKey]);

  /** Muat ulang dari aksi pengguna (menampilkan spinner). */
  const muatUlang = () => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  };

  const handleSetujui = async () => {
    const token = localStorage.getItem("access_token");
    if (!token || idKoperasi === null) return;

    setPesanError(null);
    setPesanSukses(null);
    setMemproses(true);

    const result = await setujuiPendaftaran(token, idKoperasi, idPendaftaran);

    if (!result.success) {
      setPesanError(result.error.message);
      setMemproses(false);
      return;
    }

    setPesanSukses(
      "Pendaftaran disetujui. Data anggota baru telah dibuat dan notifikasi dikirim ke pendaftar.",
    );
    setDetail((prev) =>
      prev
        ? {
            ...prev,
            status: "Disetujui",
            tanggal_verifikasi: new Date().toISOString(),
          }
        : prev,
    );
    setMemproses(false);
  };

  const handleTolak = async () => {
    if (!alasan.trim()) {
      setErrorAlasan("Alasan penolakan wajib diisi.");
      return;
    }

    const token = localStorage.getItem("access_token");
    if (!token || idKoperasi === null) return;

    setPesanError(null);
    setPesanSukses(null);
    setErrorAlasan(null);
    setMemproses(true);

    const result = await tolakPendaftaran(
      token,
      idKoperasi,
      idPendaftaran,
      alasan.trim(),
    );

    if (!result.success) {
      setPesanError(result.error.message);
      setMemproses(false);
      return;
    }

    setPesanSukses(
      "Pendaftaran ditolak. Notifikasi berisi alasan telah dikirim ke pendaftar.",
    );
    setDetail((prev) =>
      prev
        ? {
            ...prev,
            status: "Ditolak",
            catatan: alasan.trim(),
            tanggal_verifikasi: new Date().toISOString(),
          }
        : prev,
    );
    setDialogTolak(false);
    setAlasan("");
    setMemproses(false);
  };

  /* ---------------- Render ---------------- */

  if (session.loading) {
    return <FullPageSpinner />;
  }

  if (!session.koperasiAktif || idKoperasi === null) {
    return (
      <PengurusShell
        session={session}
        activeId="verifikasi"
        title="Detail Pendaftaran"
      >
        <BukanPengurusCard
          judul="Tidak Ada Koperasi yang Dikelola"
          deskripsi="Verifikasi pendaftaran hanya tersedia bagi pengurus dengan jabatan aktif pada suatu koperasi."
          tautanLabel="Kembali ke Ringkasan Pengurus"
          tautanHref="/dashboard/pengurus"
        />
      </PengurusShell>
    );
  }

  const sudahDiputuskan =
    detail?.status === "Disetujui" || detail?.status === "Ditolak";

  return (
    <PengurusShell
      session={session}
      activeId="verifikasi"
      title="Detail Pendaftaran"
      subtitle={session.koperasiAktif.koperasi.nama_koperasi}
      topbarBadge={detail ? detail.status : undefined}
    >
      <Link
        href="/dashboard/pengurus/pendaftaran"
        className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 hover:text-slate-800"
      >
        ← Kembali ke daftar formulir
      </Link>

      {loading ? (
        <InlineSpinner label="Memuat detail pendaftaran..." />
      ) : galat ? (
        <AlertBox tone="error">
          <p className="font-medium">Gagal memuat detail</p>
          <p className="mt-1">{galat}</p>
          <button
            type="button"
            onClick={muatUlang}
            className="mt-3 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-[11px] font-medium text-red-700 hover:bg-red-50"
          >
            Coba lagi
          </button>
        </AlertBox>
      ) : !detail ? (
        <AlertBox tone="info">Data pendaftaran tidak ditemukan.</AlertBox>
      ) : (
        <>
          {pesanError && <AlertBox tone="error">{pesanError}</AlertBox>}
          {pesanSukses && <AlertBox tone="success">{pesanSukses}</AlertBox>}

          {/* Identitas pendaftar + persyaratan statis */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Pendaftar
                </p>
                <h2 className="mt-1 text-base font-semibold text-slate-900">
                  {detail.nama_pendaftar}
                </h2>
                <p className="text-xs text-slate-500">{detail.email ?? "—"}</p>
              </div>
              <StatusBadge status={detail.status} />
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Persyaratan Pendaftaran
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Daftar syarat bersifat statis dan ditetapkan sistem. Nilai
                ditampilkan tanpa disensor agar dapat diverifikasi.
              </p>

              <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {SYARAT_PENDAFTARAN.map((syarat) => (
                  <div key={syarat.kunci}>
                    <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                      {syarat.label}
                    </dt>
                    <dd
                      className={`mt-1 text-sm text-slate-800 ${
                        syarat.kunci === "nik" || syarat.kunci === "telepon"
                          ? "font-mono"
                          : ""
                      }`}
                    >
                      {nilaiSyarat(detail, syarat.kunci)}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 pt-4 text-[11px] text-slate-500">
              <span>Dikirim pada {formatWaktu(detail.tanggal_ajuan)}</span>
              {detail.tanggal_verifikasi && (
                <span>
                  Diverifikasi pada {formatWaktu(detail.tanggal_verifikasi)}
                </span>
              )}
            </div>
          </section>

          {/* Catatan penolakan */}
          {detail.status === "Ditolak" && detail.catatan && (
            <AlertBox tone="error">
              <p className="font-medium">Alasan Penolakan</p>
              <p className="mt-1">{detail.catatan}</p>
            </AlertBox>
          )}

          {/* Berkas */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-sm font-semibold text-slate-900">
                Berkas Pendaftaran
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {detail.berkas.length > 0
                  ? `${detail.berkas.length} berkas terunggah`
                  : "Pendaftar tidak mengunggah berkas"}
              </p>
            </div>

            {detail.berkas.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/50 p-8 text-center">
                <p className="text-xs text-slate-500">
                  Tidak ada berkas untuk ditinjau.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {detail.berkas.map((b) => (
                  <BarisBerkas key={b.id_berkas} berkas={b} />
                ))}
              </div>
            )}
          </section>

          {/* Keputusan */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-sm font-semibold text-slate-900">Keputusan</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {sudahDiputuskan
                  ? "Formulir ini sudah diputuskan dan tidak dapat diubah lagi."
                  : "Setujui untuk membuat data anggota baru, atau tolak dengan alasan."}
              </p>
            </div>

            {sudahDiputuskan ? (
              <p className="text-xs text-slate-600">
                Status akhir:{" "}
                <span className="font-semibold text-slate-900">
                  {detail.status}
                </span>
              </p>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => void handleSetujui()}
                  disabled={memproses}
                  className="rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50 transition"
                >
                  {memproses ? "Memproses..." : "Setujui Pendaftaran"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDialogTolak(true);
                    setErrorAlasan(null);
                    setPesanError(null);
                  }}
                  disabled={memproses}
                  className="rounded-lg border border-red-300 bg-white px-4 py-2.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 transition"
                >
                  Tolak Pendaftaran
                </button>
              </div>
            )}
          </section>

          {/* Dialog tolak */}
          {dialogTolak && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
              <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-lg space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Tolak Pendaftaran
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Alasan akan dikirim ke pendaftar melalui notifikasi dan
                    ditampilkan pada formulir ini.
                  </p>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Alasan Penolakan <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    value={alasan}
                    onChange={(e) => {
                      setAlasan(e.target.value);
                      setErrorAlasan(null);
                    }}
                    rows={4}
                    placeholder="mis. Berkas KTP tidak terbaca"
                    className={`w-full rounded-lg border bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:ring-2 ${
                      errorAlasan
                        ? "border-red-300 focus:ring-red-100"
                        : "border-slate-200 focus:ring-slate-200"
                    }`}
                  />
                  {errorAlasan && (
                    <p className="mt-1 text-[11px] text-red-600">
                      {errorAlasan}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setDialogTolak(false);
                      setAlasan("");
                      setErrorAlasan(null);
                    }}
                    disabled={memproses}
                    className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleTolak()}
                    disabled={memproses}
                    className="rounded-lg bg-red-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    {memproses ? "Memproses..." : "Tolak Pendaftaran"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </PengurusShell>
  );
}
