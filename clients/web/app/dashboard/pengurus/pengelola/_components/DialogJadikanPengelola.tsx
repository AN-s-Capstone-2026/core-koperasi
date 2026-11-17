"use client";

import { useCallback, useEffect, useId, useState, type FormEvent } from "react";

import DialogPengurus from "../../anggota/_components/DialogPengurus";
import { AlertBox } from "../../_components/PengurusStates";
import { hariIni } from "../../_utils/format";
import PemilihOrang, { type Kandidat } from "./PemilihOrang";
import { fetchDaftarAnggota, fetchDetailAnggota, fetchOpsiUnitKerja } from "@/lib/anggota";
import { tambahPengelola } from "@/lib/pengelola";
import type { OpsiUnitKerja } from "@/types/anggota";
import {
  POSISI_FUNGSIONAL,
  type OrangTerpilih,
  type PengelolaRingkas,
} from "@/types/pengelola";

const KELAS_INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none transition focus:ring-2 focus:ring-slate-200 disabled:cursor-not-allowed disabled:bg-slate-50";
const KELAS_LABEL =
  "block text-[11px] font-medium uppercase tracking-wider text-slate-500";

function pesanGalat(code: string, message: string): string {
  switch (code) {
    case "FORBIDDEN":
      return "Anda tidak berwenang menambah pengelola.";
    case "UNAUTHORIZED":
      return "Sesi berakhir. Silakan login ulang.";
    case "NETWORK_ERROR":
      return "Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi.";
    default:
      return message;
  }
}

/**
 * "Jadikan Pengelola" (Flow 7). Bila `orang` sudah diberikan (dari detail
 * anggota) langsung ke form kepegawaian; bila tidak, pengurus memilih dulu
 * dari anggota yang sudah terdaftar.
 */
export default function DialogJadikanPengelola({
  idKoperasi,
  orang,
  onTutup,
  onBerhasil,
}: {
  idKoperasi: number;
  orang: OrangTerpilih | null;
  onTutup: () => void;
  onBerhasil: (pengelola: PengelolaRingkas) => void;
}) {
  const idForm = useId();
  const [dipilih, setDipilih] = useState<OrangTerpilih | null>(orang);
  const [nip, setNip] = useState("");
  const [posisi, setPosisi] = useState<string>(POSISI_FUNGSIONAL[0]);
  const [idUnit, setIdUnit] = useState("");
  const [tanggal, setTanggal] = useState(hariIni());
  const [opsiUnit, setOpsiUnit] = useState<OpsiUnitKerja[]>([]);
  const [galat, setGalat] = useState<string | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);

  useEffect(() => {
    let batal = false;
    void (async () => {
      const token = localStorage.getItem("access_token");
      if (!token) return;
      const unit = await fetchOpsiUnitKerja(token, idKoperasi);
      if (!batal && unit.success) setOpsiUnit(unit.data ?? []);
    })();
    return () => {
      batal = true;
    };
  }, [idKoperasi]);

  const cariAnggota = useCallback(
    async (kata: string): Promise<Kandidat[] | null> => {
      const token = localStorage.getItem("access_token");
      if (!token) return null;

      const hasil = await fetchDaftarAnggota(token, idKoperasi, {
        q: kata,
        limit: 8,
      });
      if (!hasil.success) return null;

      return hasil.data.map((a) => ({
        kunci: String(a.id_anggota),
        nama: a.nama,
        keterangan: `${a.no_anggota} · ${a.status_keanggotaan}`,
        dapatDipilih: true,
        ambilIdIndividu: async () => {
          const detail = await fetchDetailAnggota(token, idKoperasi, a.id_anggota);
          return detail.success ? detail.data.id_individu : null;
        },
      }));
    },
    [idKoperasi],
  );

  const simpan = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!dipilih) return;
    setGalat(null);

    if (!nip.trim()) return setGalat("NIP wajib diisi.");
    if (!tanggal) return setGalat("Tanggal masuk kerja wajib diisi.");

    const token = localStorage.getItem("access_token");
    if (!token) return setGalat("Sesi berakhir. Silakan login ulang.");

    setMenyimpan(true);
    const hasil = await tambahPengelola(token, idKoperasi, {
      id_individu: dipilih.id_individu,
      nip: nip.trim(),
      posisi_fungsional: posisi,
      id_unit_kerja: idUnit === "" ? null : Number(idUnit),
      tanggal_masuk_kerja: tanggal,
    });
    setMenyimpan(false);

    if (!hasil.success) {
      setGalat(pesanGalat(hasil.error.code, hasil.error.message));
      return;
    }
    onBerhasil(hasil.data);
  };

  return (
    <DialogPengurus
      judul="Jadikan Pengelola"
      deskripsi={
        dipilih
          ? `Data kepegawaian untuk ${dipilih.nama}. Statusnya sebagai anggota tidak berubah.`
          : "Pilih orang yang sudah terdaftar sebagai anggota."
      }
      onTutup={onTutup}
      terkunci={menyimpan}
      footer={
        <>
          <button
            type="button"
            onClick={onTutup}
            disabled={menyimpan}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            Batal
          </button>
          {dipilih && (
            <button
              type="submit"
              form={idForm}
              disabled={menyimpan}
              className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {menyimpan ? "Menyimpan..." : "Simpan Pengelola"}
            </button>
          )}
        </>
      }
    >
      {!dipilih ? (
        <PemilihOrang
          label="Cari anggota"
          placeholder="Nama, nomor anggota, atau NIK"
          cari={cariAnggota}
          onPilih={setDipilih}
        />
      ) : (
        <form id={idForm} onSubmit={simpan} className="space-y-4" noValidate>
          {galat && <AlertBox tone="error">{galat}</AlertBox>}

          <div>
            <label htmlFor={`${idForm}-nip`} className={KELAS_LABEL}>
              NIP
            </label>
            <input
              id={`${idForm}-nip`}
              value={nip}
              onChange={(e) => setNip(e.target.value)}
              disabled={menyimpan}
              className={`${KELAS_INPUT} mt-1`}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={`${idForm}-posisi`} className={KELAS_LABEL}>
                Posisi fungsional
              </label>
              <select
                id={`${idForm}-posisi`}
                value={posisi}
                onChange={(e) => setPosisi(e.target.value)}
                disabled={menyimpan}
                className={`${KELAS_INPUT} mt-1`}
              >
                {POSISI_FUNGSIONAL.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={`${idForm}-unit`} className={KELAS_LABEL}>
                Unit kerja
              </label>
              <select
                id={`${idForm}-unit`}
                value={idUnit}
                onChange={(e) => setIdUnit(e.target.value)}
                disabled={menyimpan}
                className={`${KELAS_INPUT} mt-1`}
              >
                <option value="">Tanpa unit</option>
                {opsiUnit.map((u) => (
                  <option key={u.id_unit_kerja} value={u.id_unit_kerja}>
                    {u.nama_unit}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor={`${idForm}-tgl`} className={KELAS_LABEL}>
              Tanggal masuk kerja
            </label>
            <input
              id={`${idForm}-tgl`}
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              disabled={menyimpan}
              className={`${KELAS_INPUT} mt-1`}
            />
          </div>

          {!orang && (
            <button
              type="button"
              onClick={() => setDipilih(null)}
              disabled={menyimpan}
              className="text-[11px] font-medium text-slate-500 hover:text-slate-800"
            >
              ← Pilih orang lain
            </button>
          )}
        </form>
      )}
    </DialogPengurus>
  );
}
