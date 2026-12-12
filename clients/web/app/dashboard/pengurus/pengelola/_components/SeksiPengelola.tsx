"use client";

import { useEffect, useState } from "react";

import { InlineSpinner } from "../../_components/PengurusStates";
import { formatTanggal } from "../../_utils/format";
import DialogJadikanPengelola from "./DialogJadikanPengelola";
import { fetchDaftarPengelola } from "@/lib/pengelola";
import type { PengelolaRingkas } from "@/types/pengelola";

/**
 * Seksi "Peran Pengelola" pada detail anggota (Flow 7, jalur "sudah
 * terdaftar"). Gagal tertutup: bila status pengelola tidak dapat dimuat,
 * tombol tidak ditampilkan.
 */
export default function SeksiPengelola({
  idKoperasi,
  idIndividu,
  nama,
  bolehUbah,
}: {
  idKoperasi: number;
  idIndividu: number;
  nama: string;
  bolehUbah: boolean;
}) {
  const [pengelola, setPengelola] = useState<PengelolaRingkas | null>(null);
  const [status, setStatus] = useState<"memuat" | "siap" | "gagal">("memuat");
  const [dialog, setDialog] = useState(false);

  useEffect(() => {
    let batal = false;

    void (async () => {
      const token = localStorage.getItem("access_token");
      if (!token) return;

      const hasil = await fetchDaftarPengelola(token, idKoperasi, {
        id_individu: idIndividu,
      });
      if (batal) return;

      if (!hasil.success) {
        setStatus("gagal");
        return;
      }
      setPengelola(hasil.data.find((p) => p.id_individu === idIndividu) ?? null);
      setStatus("siap");
    })();

    return () => {
      batal = true;
    };
  }, [idKoperasi, idIndividu]);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
      <div className="border-b border-slate-100 pb-4">
        <h2 className="text-sm font-semibold text-slate-900">Peran Pengelola</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Satu orang dapat sekaligus menjadi anggota dan pengelola.
        </p>
      </div>

      {status === "memuat" && <InlineSpinner label="Memeriksa data pengelola..." />}

      {status === "gagal" && (
        <p className="text-xs text-slate-500">
          Status pengelola tidak dapat dimuat saat ini.
        </p>
      )}

      {status === "siap" && pengelola && (
        <dl className="grid gap-3 text-xs sm:grid-cols-2">
          <div>
            <dt className="text-slate-500">NIP</dt>
            <dd className="font-medium text-slate-900">{pengelola.nip}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Posisi fungsional</dt>
            <dd className="font-medium text-slate-900">
              {pengelola.posisi_fungsional}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Unit kerja</dt>
            <dd className="font-medium text-slate-900">
              {pengelola.nama_unit ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Masuk kerja</dt>
            <dd className="font-medium text-slate-900">
              {formatTanggal(pengelola.tanggal_masuk_kerja)} · {pengelola.status}
            </dd>
          </div>
        </dl>
      )}

      {status === "siap" && !pengelola && (
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            {nama} belum terdaftar sebagai pengelola.
          </p>
          {bolehUbah && (
            <button
              type="button"
              onClick={() => setDialog(true)}
              className="shrink-0 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              Jadikan Pengelola
            </button>
          )}
        </div>
      )}

      {dialog && (
        <DialogJadikanPengelola
          idKoperasi={idKoperasi}
          orang={{ id_individu: idIndividu, nama }}
          onTutup={() => setDialog(false)}
          onBerhasil={(baru) => {
            setPengelola(baru);
            setDialog(false);
          }}
        />
      )}
    </section>
  );
}
