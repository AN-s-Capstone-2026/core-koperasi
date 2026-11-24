"use client";

import { useEffect, useState, type FormEvent } from "react";

import { generateTagihan, keHasilGenerateTagihan } from "@/lib/simpanan";
import {
  bangunPayloadGenerateTagihan,
  ringkasanHasilGenerateTagihan,
  validasiGenerateTagihan,
  type PilihanJenisGenerate,
} from "@/lib/simpanan/generate";
import type { HasilGenerateTagihan } from "@/types/simpanan";

import { AlertBox } from "../../_components/PengurusStates";

interface GenerateTagihanDialogProps {
  idKoperasi: number;
  /** `ringkasan.periode_berjalan` (S6), atau fallback bulan berjalan. */
  bulanBerjalan: string;
  nominalBelumDiatur: boolean;
  onTutup: () => void;
  onSukses: (hasil: HasilGenerateTagihan) => void;
}

const KELAS_INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none transition focus:ring-2 focus:ring-slate-200 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500";

const LABEL_KELAS =
  "block text-[11px] font-medium uppercase tracking-wider text-slate-500";

/**
 * Dialog generator tagihan simpanan manual (S12: `POST /simpanan/tagihan/generate`).
 * Bersifat idempoten: baris tagihan yang sudah ada dilewati oleh server.
 */
export default function GenerateTagihanDialog({
  idKoperasi,
  bulanBerjalan,
  nominalBelumDiatur,
  onTutup,
  onSukses,
}: GenerateTagihanDialogProps) {
  const [sampai, setSampai] = useState(bulanBerjalan);
  const [jenis, setJenis] = useState<PilihanJenisGenerate>("");
  const [memproses, setMemproses] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [hasil, setHasil] = useState<HasilGenerateTagihan | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !memproses) {
        onTutup();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [memproses, onTutup]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (nominalBelumDiatur || memproses) return;

    const pesanValidasi = validasiGenerateTagihan({
      sampai,
      jenis,
      batasBulanBerjalan: bulanBerjalan,
    });
    if (pesanValidasi) {
      setGalat(pesanValidasi);
      return;
    }

    const token =
      typeof window !== "undefined"
        ? localStorage.getItem("access_token")
        : null;
    if (!token) {
      setGalat("Sesi login telah berakhir. Silakan masuk ulang.");
      return;
    }

    setMemproses(true);
    setGalat(null);
    setHasil(null);

    const payload = bangunPayloadGenerateTagihan(sampai, jenis);
    const res = keHasilGenerateTagihan(
      await generateTagihan(token, idKoperasi, payload),
    );
    setMemproses(false);

    if (!res.ok) {
      setGalat(res.message);
      return;
    }

    setHasil(res.data);
    onSukses(res.data);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 p-4 backdrop-blur-xs sm:items-center"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !memproses) {
          onTutup();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="judul-generate-tagihan"
        className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4">
          <div>
            <h2
              id="judul-generate-tagihan"
              className="text-sm font-semibold text-slate-900"
            >
              Generate Tagihan Manual
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Terbitkan tagihan pokok/wajib yang belum terbentuk hingga periode
              pilihan.
            </p>
          </div>
          <button
            type="button"
            disabled={memproses}
            onClick={onTutup}
            aria-label="Tutup dialog generate tagihan"
            className="rounded-lg border border-slate-200 px-2.5 py-1 text-sm leading-none text-slate-500 transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-40"
          >
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4 p-6">
          {nominalBelumDiatur ? (
            <AlertBox tone="info">
              Nominal simpanan pokok dan wajib masih Rp 0. Atur nominal pada tab{" "}
              <strong>Pengaturan</strong> terlebih dahulu sebelum membuat
              tagihan.
            </AlertBox>
          ) : (
            <AlertBox tone="info">
              Proses ini bersifat idempoten: tagihan yang sudah ada tidak akan
              dibuat ulang dan otomatis dihitung sebagai dilewati.
            </AlertBox>
          )}

          <div>
            <label htmlFor="generate-sampai-periode" className={LABEL_KELAS}>
              Sampai Periode
            </label>
            <input
              id="generate-sampai-periode"
              type="month"
              value={sampai}
              max={bulanBerjalan}
              disabled={memproses || nominalBelumDiatur}
              onChange={(event) => {
                setSampai(event.target.value);
                setGalat(null);
              }}
              className={`${KELAS_INPUT} mt-1.5`}
            />
            <p className="mt-1 text-[10px] text-slate-500">
              Maksimal sampai bulan berjalan server ({bulanBerjalan}).
            </p>
          </div>

          <div>
            <label htmlFor="generate-jenis-simpanan" className={LABEL_KELAS}>
              Jenis Simpanan
            </label>
            <select
              id="generate-jenis-simpanan"
              value={jenis}
              disabled={memproses || nominalBelumDiatur}
              onChange={(event) => {
                setJenis(event.target.value as PilihanJenisGenerate);
                setGalat(null);
              }}
              className={`${KELAS_INPUT} mt-1.5`}
            >
              <option value="">Semua (Pokok &amp; Wajib)</option>
              <option value="Wajib">Simpanan Wajib saja</option>
              <option value="Pokok">Simpanan Pokok saja</option>
            </select>
          </div>

          {galat && (
            <div role="alert">
              <AlertBox tone="error">{galat}</AlertBox>
            </div>
          )}

          {hasil && (
            <div role="status" aria-live="polite">
              <AlertBox tone="success">
                <p className="font-semibold">Generate Tagihan Selesai</p>
                <p className="mt-0.5">{ringkasanHasilGenerateTagihan(hasil)}</p>
              </AlertBox>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={memproses}
              onClick={onTutup}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
            >
              Tutup
            </button>
            <button
              type="submit"
              disabled={memproses || nominalBelumDiatur}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {memproses ? "Memproses…" : "Generate Sekarang"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
