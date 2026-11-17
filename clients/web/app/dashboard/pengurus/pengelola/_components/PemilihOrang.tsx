"use client";

import { useEffect, useState } from "react";

import type { OrangTerpilih } from "@/types/pengelola";

/** Satu baris hasil pencarian orang pada dialog. */
export interface Kandidat {
  kunci: string;
  nama: string;
  keterangan: string;
  /** `false` bila orang ini tidak boleh dipilih (mis. sudah anggota). */
  dapatDipilih: boolean;
  alasanNonaktif?: string;
  /** Ambil `id_individu` (bisa perlu satu request tambahan). */
  ambilIdIndividu: () => Promise<number | null>;
}

/**
 * Pencarian orang yang SUDAH terdaftar (sesuai flowchart: "pilih dari data
 * yang ada, data diri terisi otomatis"). Sumber pencarian dikirim oleh
 * pemanggil lewat `cari`; `cari` harus stabil (useCallback).
 */
export default function PemilihOrang({
  label,
  placeholder,
  cari,
  onPilih,
}: {
  label: string;
  placeholder: string;
  cari: (kata: string) => Promise<Kandidat[] | null>;
  onPilih: (orang: OrangTerpilih) => void;
}) {
  const [kata, setKata] = useState("");
  const [hasil, setHasil] = useState<Kandidat[]>([]);
  const [mencari, setMencari] = useState(false);
  const [memilih, setMemilih] = useState<string | null>(null);
  const [galat, setGalat] = useState<string | null>(null);

  useEffect(() => {
    let batal = false;

    const timer = setTimeout(async () => {
      const q = kata.trim();
      if (q.length < 2) {
        setHasil([]);
        setMencari(false);
        return;
      }

      setMencari(true);
      const data = await cari(q);
      if (batal) return;

      setMencari(false);
      if (data === null) {
        setGalat("Pencarian gagal. Coba lagi.");
        setHasil([]);
      } else {
        setGalat(null);
        setHasil(data);
      }
    }, 300);

    return () => {
      batal = true;
      clearTimeout(timer);
    };
  }, [kata, cari]);

  const pilih = async (k: Kandidat) => {
    setMemilih(k.kunci);
    setGalat(null);
    const id = await k.ambilIdIndividu();
    setMemilih(null);

    if (id === null) {
      setGalat("Data orang ini tidak dapat dimuat. Coba lagi.");
      return;
    }
    onPilih({ id_individu: id, nama: k.nama });
  };

  return (
    <div className="space-y-2">
      <label
        htmlFor="pemilih-orang"
        className="block text-[11px] font-medium uppercase tracking-wider text-slate-500"
      >
        {label}
      </label>
      <input
        id="pemilih-orang"
        type="search"
        value={kata}
        onChange={(e) => setKata(e.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:ring-2 focus:ring-slate-200"
      />

      {galat && <p className="text-[11px] text-red-700">{galat}</p>}
      {mencari && <p className="text-[11px] text-slate-500">Mencari...</p>}

      {!mencari && kata.trim().length >= 2 && hasil.length === 0 && !galat && (
        <p className="text-[11px] text-slate-500">
          Tidak ada hasil. Orang yang belum pernah terdaftar belum dapat
          ditambahkan dari sini.
        </p>
      )}

      {hasil.length > 0 && (
        <ul className="max-h-52 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
          {hasil.map((k) => (
            <li key={k.kunci}>
              <button
                type="button"
                disabled={!k.dapatDipilih || memilih !== null}
                onClick={() => void pilih(k)}
                className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium text-slate-900">
                    {k.nama}
                  </span>
                  <span className="block truncate text-[11px] text-slate-500">
                    {k.keterangan}
                  </span>
                </span>
                <span className="shrink-0 text-[11px] text-slate-500">
                  {memilih === k.kunci
                    ? "Memuat..."
                    : !k.dapatDipilih
                      ? (k.alasanNonaktif ?? "Tidak tersedia")
                      : "Pilih"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <p className="text-[11px] text-slate-400">
        Menambah orang baru dari nol belum tersedia: menunggu endpoint backend
        untuk membuat data individu dan akun.
      </p>
    </div>
  );
}
