"use client";

import { useCallback, useEffect, useId, useState, type FormEvent } from "react";

import DialogPengurus from "../../anggota/_components/DialogPengurus";
import { AlertBox } from "../../_components/PengurusStates";
import { hariIni } from "../../_utils/format";
import PemilihOrang, { type Kandidat } from "./PemilihOrang";
import { fetchOpsiJenisAnggota, fetchOpsiUnitKerja } from "@/lib/anggota";
import { fetchDaftarPengelola, tambahAnggota } from "@/lib/pengelola";
import type { AnggotaDetail, OpsiJenisAnggota, OpsiUnitKerja } from "@/types/anggota";
import type { OrangTerpilih } from "@/types/pengelola";

const KELAS_INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none transition focus:ring-2 focus:ring-slate-200 disabled:cursor-not-allowed disabled:bg-slate-50";
const KELAS_LABEL =
  "block text-[11px] font-medium uppercase tracking-wider text-slate-500";

function pesanGalat(code: string, message: string): string {
  switch (code) {
    case "FORBIDDEN":
      return "Anda tidak berwenang menambah anggota.";
    case "UNAUTHORIZED":
      return "Sesi berakhir. Silakan login ulang.";
    case "NOT_FOUND":
      return "Penambahan anggota langsung dari pengelola belum tersedia di backend API saat ini. Calon anggota harus mengajukan melalui menu Pendaftaran Anggota terlebih dahulu.";
    case "NETWORK_ERROR":
      return "Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi.";
    default:
      return message;
  }
}

/**
 * "Tambah Anggota dari Pengelola" (Flow 6, jalur kanan). Data diri terisi
 * otomatis dari pengelola, jadi pengurus hanya menetapkan jenis anggota.
 * Peran Pengelola tidak berubah.
 */
export default function DialogJadikanAnggota({
  idKoperasi,
  orang,
  onTutup,
  onBerhasil,
}: {
  idKoperasi: number;
  orang: OrangTerpilih | null;
  onTutup: () => void;
  onBerhasil: (anggota: AnggotaDetail) => void;
}) {
  const idForm = useId();
  const [dipilih, setDipilih] = useState<OrangTerpilih | null>(orang);
  const [idJenis, setIdJenis] = useState("");
  const [idUnit, setIdUnit] = useState("");
  const [tanggal, setTanggal] = useState(hariIni());
  const [opsiJenis, setOpsiJenis] = useState<OpsiJenisAnggota[]>([]);
  const [opsiUnit, setOpsiUnit] = useState<OpsiUnitKerja[]>([]);
  const [galat, setGalat] = useState<string | null>(null);
  const [menyimpan, setMenyimpan] = useState(false);

  useEffect(() => {
    let batal = false;
    void (async () => {
      const token = localStorage.getItem("access_token");
      if (!token) return;
      const [jenis, unit] = await Promise.all([
        fetchOpsiJenisAnggota(token, idKoperasi),
        fetchOpsiUnitKerja(token, idKoperasi),
      ]);
      if (batal) return;
      if (jenis.success) setOpsiJenis(jenis.data ?? []);
      if (unit.success) setOpsiUnit(unit.data ?? []);
    })();
    return () => {
      batal = true;
    };
  }, [idKoperasi]);

  const cariPengelola = useCallback(
    async (kata: string): Promise<Kandidat[] | null> => {
      const token = localStorage.getItem("access_token");
      if (!token) return null;

      const hasil = await fetchDaftarPengelola(token, idKoperasi, {
        q: kata,
        limit: 8,
      });
      if (!hasil.success) return null;

      return hasil.data.map((p) => ({
        kunci: String(p.id_karyawan),
        nama: p.nama,
        keterangan: `NIP ${p.nip} · ${p.posisi_fungsional}`,
        dapatDipilih: p.id_anggota == null,
        alasanNonaktif: "Sudah anggota",
        ambilIdIndividu: async () => (p.id_individu > 0 ? p.id_individu : null),
      }));
    },
    [idKoperasi],
  );

  const simpan = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!dipilih) return;
    setGalat(null);

    if (idJenis === "") return setGalat("Jenis anggota wajib dipilih.");
    if (!tanggal) return setGalat("Tanggal masuk wajib diisi.");

    const token = localStorage.getItem("access_token");
    if (!token) return setGalat("Sesi berakhir. Silakan login ulang.");

    setMenyimpan(true);
    const hasil = await tambahAnggota(token, idKoperasi, {
      id_individu: dipilih.id_individu,
      id_jenis_anggota: Number(idJenis),
      id_unit_kerja: idUnit === "" ? null : Number(idUnit),
      tanggal_masuk: tanggal,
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
      judul="Tambah Anggota dari Pengelola"
      deskripsi={
        dipilih
          ? `Data diri ${dipilih.nama} terisi otomatis dari data pengelola.`
          : "Pilih pengelola yang akan dijadikan anggota."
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
              {menyimpan ? "Menyimpan..." : "Simpan Anggota"}
            </button>
          )}
        </>
      }
    >
      {!dipilih ? (
        <PemilihOrang
          label="Cari pengelola"
          placeholder="Nama atau NIP pengelola"
          cari={cariPengelola}
          onPilih={setDipilih}
        />
      ) : (
        <form id={idForm} onSubmit={simpan} className="space-y-4" noValidate>
          {galat && <AlertBox tone="error">{galat}</AlertBox>}

          <AlertBox tone="info">
            Peran Pengelola tetap berlaku. Orang ini akan memiliki keduanya.
          </AlertBox>

          <div>
            <label htmlFor={`${idForm}-jenis`} className={KELAS_LABEL}>
              Jenis anggota
            </label>
            <select
              id={`${idForm}-jenis`}
              value={idJenis}
              onChange={(e) => setIdJenis(e.target.value)}
              disabled={menyimpan}
              className={`${KELAS_INPUT} mt-1`}
            >
              <option value="">Pilih jenis anggota</option>
              {opsiJenis.map((j) => (
                <option key={j.id_jenis_anggota} value={j.id_jenis_anggota}>
                  {j.nama_jenis}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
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
            <div>
              <label htmlFor={`${idForm}-tgl`} className={KELAS_LABEL}>
                Tanggal masuk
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
          </div>

          {!orang && (
            <button
              type="button"
              onClick={() => setDipilih(null)}
              disabled={menyimpan}
              className="text-[11px] font-medium text-slate-500 hover:text-slate-800"
            >
              ← Pilih pengelola lain
            </button>
          )}
        </form>
      )}
    </DialogPengurus>
  );
}
