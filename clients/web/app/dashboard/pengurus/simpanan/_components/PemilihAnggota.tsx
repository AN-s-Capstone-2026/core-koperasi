"use client";

import { useEffect, useId, useRef, useState } from "react";

import { fetchDaftarAnggota } from "@/lib/anggota";
import type { AnggotaRingkas } from "@/types/anggota";

/**
 * Combobox pencarian anggota (T10).
 *
 * Pencarian dikirim ke server (endpoint daftar anggota) dengan jeda 300 ms,
 * bukan menyaring daftar yang sudah dimuat: koperasi bisa punya ribuan anggota
 * dan hanya 8 hasil teratas yang ditampilkan.
 *
 * Opsi menampilkan nama, nomor anggota, dan status keanggotaan. Tunggakan
 * sengaja **tidak** diambil per opsi — itu berarti satu permintaan S8 untuk
 * setiap baris hasil. Ringkasan tunggakan dimuat sekali setelah anggota
 * dipilih (lihat `CatatTransaksiPanel`).
 */

const JEDA_CARI_MS = 300;
const BATAS_HASIL = 8;

const PESAN_SESI_BERAKHIR = "Sesi berakhir. Silakan login ulang.";

/** Bagian identitas anggota yang dibutuhkan form (union S8 dan daftar anggota). */
export interface AnggotaPilihan {
  id_anggota: number;
  no_anggota: string;
  nama: string;
  status_keanggotaan: string;
  tanggal_masuk: string;
}

interface PemilihAnggotaProps {
  idKoperasi: number | null;
  nilai: AnggotaPilihan | null;
  onPilih: (anggota: AnggotaPilihan | null) => void;
  /** `id` untuk `<label>`; wajib agar label asosiatif tetap valid. */
  idLabel?: string;
  disabled?: boolean;
}

const kelasStatus = (status: string): string => {
  if (status === "Aktif") return "bg-emerald-500 text-white font-bold";
  if (status === "Keluar") return "bg-slate-200 text-slate-800 font-bold";
  return "bg-amber-400 text-amber-950 font-bold";
};

export default function PemilihAnggota({
  idKoperasi,
  nilai,
  onPilih,
  idLabel,
  disabled = false,
}: PemilihAnggotaProps) {
  const idDaftar = useId();
  const idStatus = `${idDaftar}-status`;

  /** Teks yang sedang diketik; hanya dipakai saat pengguna aktif mencari. */
  const [teks, setTeks] = useState("");
  const [sedangKetik, setSedangKetik] = useState(false);
  const [terbuka, setTerbuka] = useState(false);
  const [hasil, setHasil] = useState<AnggotaRingkas[]>([]);
  const [memuat, setMemuat] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [sorot, setSorot] = useState(0);

  const kotakRef = useRef<HTMLDivElement>(null);

  /** Kueri yang sudah melewati debounce; kosong = tampilkan halaman pertama. */
  const [kueri, setKueri] = useState("");

  useEffect(() => {
    if (!sedangKetik) return;

    const id = setTimeout(() => setKueri(teks.trim()), JEDA_CARI_MS);
    return () => clearTimeout(id);
  }, [teks, sedangKetik]);

  useEffect(() => {
    if (!terbuka || idKoperasi === null) return;

    let batal = false;

    void (async () => {
      setMemuat(true);

      const token = localStorage.getItem("access_token");
      if (!token) {
        if (!batal) {
          setHasil([]);
          setGalat(PESAN_SESI_BERAKHIR);
          setMemuat(false);
        }
        return;
      }

      const respons = await fetchDaftarAnggota(token, idKoperasi, {
        q: kueri || undefined,
        status: "Semua",
        limit: BATAS_HASIL,
        page: 1,
      });

      if (batal) return;

      if (respons.success) {
        setHasil(respons.data ?? []);
        setGalat(null);
        setSorot(0);
      } else {
        setHasil([]);
        setGalat(respons.error.message);
      }
      setMemuat(false);
    })();

    return () => {
      batal = true;
    };
  }, [terbuka, idKoperasi, kueri]);

  /** Tutup daftar saat klik/fokus pindah ke luar komponen. */
  useEffect(() => {
    if (!terbuka) return;

    const tangani = (event: PointerEvent) => {
      if (!kotakRef.current?.contains(event.target as Node)) setTerbuka(false);
    };

    document.addEventListener("pointerdown", tangani);
    return () => document.removeEventListener("pointerdown", tangani);
  }, [terbuka]);

  const pilih = (anggota: AnggotaPilihan) => {
    onPilih(anggota);
    setTeks("");
    setSedangKetik(false);
    setTerbuka(false);
  };

  const kosongkan = () => {
    onPilih(null);
    setTeks("");
    setSedangKetik(false);
    setTerbuka(true);
  };

  const nilaiTampil = sedangKetik
    ? teks
    : nilai
      ? `${nilai.nama} · ${nilai.no_anggota}`
      : teks;

  return (
    <div ref={kotakRef} className="relative">
      <div className="flex gap-2">
        <input
          id={idLabel}
          type="text"
          role="combobox"
          aria-expanded={terbuka}
          aria-controls={idDaftar}
          aria-autocomplete="list"
          aria-activedescendant={
            terbuka && hasil.length > 0 ? `${idDaftar}-opsi-${sorot}` : undefined
          }
          aria-describedby={galat ? idStatus : undefined}
          autoComplete="off"
          disabled={disabled}
          value={nilaiTampil}
          placeholder="Cari nama atau nomor anggota…"
          onChange={(event) => {
            setTeks(event.target.value);
            setSedangKetik(true);
            setTerbuka(true);
          }}
          onFocus={() => {
            setTerbuka(true);
            setSedangKetik(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setTerbuka(true);
              setSorot((i) => Math.min(hasil.length - 1, i + 1));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setSorot((i) => Math.max(0, i - 1));
            } else if (event.key === "Enter" && terbuka && hasil.length > 0) {
              event.preventDefault();
              pilih(hasil[sorot] ?? hasil[0]);
            } else if (event.key === "Escape") {
              setTerbuka(false);
            }
          }}
          onBlur={() => {
            // Kembali menampilkan anggota terpilih bila pengguna tidak memilih
            // hasil baru (mis. menekan Tab).
            setSedangKetik(false);
            setTerbuka(false);
          }}
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none transition focus:ring-2 focus:ring-slate-200 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
        />

        {nilai && !disabled && (
          <button
            type="button"
            onClick={kosongkan}
            className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-500 transition hover:bg-slate-50 hover:text-slate-900"
            aria-label="Hapus pilihan anggota"
          >
            ×
          </button>
        )}
      </div>

      {terbuka && (
        <div className="absolute z-30 mt-1 w-full overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
          {memuat ? (
            <p className="px-3 py-3 text-[11px] text-slate-500" role="status">
              Mencari anggota…
            </p>
          ) : hasil.length === 0 ? (
            <p className="px-3 py-3 text-[11px] text-slate-500">
              {galat ?? "Tidak ada anggota yang cocok."}
            </p>
          ) : (
            <ul
              id={idDaftar}
              role="listbox"
              aria-label="Hasil pencarian anggota"
              className="max-h-64 overflow-y-auto py-1"
            >
              {hasil.map((anggota, indeks) => (
                <li
                  key={anggota.id_anggota}
                  id={`${idDaftar}-opsi-${indeks}`}
                  role="option"
                  aria-selected={indeks === sorot}
                  onMouseDown={(event) => {
                    // Cegah blur pada input sebelum nilai terpasang.
                    event.preventDefault();
                    pilih(anggota);
                  }}
                  onMouseEnter={() => setSorot(indeks)}
                  className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2 ${
                    indeks === sorot ? "bg-slate-100" : "bg-white"
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-medium text-slate-900">
                      {anggota.nama}
                    </span>
                    <span className="block font-mono text-[10px] text-slate-500">
                      {anggota.no_anggota}
                    </span>
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${kelasStatus(
                      anggota.status_keanggotaan,
                    )}`}
                  >
                    {anggota.status_keanggotaan}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {galat && !terbuka && (
        <p id={idStatus} className="mt-1 text-[11px] text-red-700">
          {galat}
        </p>
      )}
    </div>
  );
}
