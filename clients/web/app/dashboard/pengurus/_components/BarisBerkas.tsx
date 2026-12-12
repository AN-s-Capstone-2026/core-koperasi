"use client";

import { useEffect, useRef, useState } from "react";

import { fetchBerkasBlobUrl } from "@/lib/pendaftaran";
import { formatUkuran } from "../_utils/format";

/**
 * Satu baris berkas dengan tombol pratinjau.
 *
 * Dipakai bersama oleh halaman verifikasi pendaftaran dan detail anggota —
 * keduanya menerima bentuk berkas yang sama dari backend (`GET /berkas/:id`).
 */
export interface BerkasTampil {
  id_berkas: number;
  nama_syarat: string;
  nama_file: string;
  /** Ukuran dalam byte. */
  ukuran: number;
}

export default function BarisBerkas({ berkas }: { berkas: BerkasTampil }) {
  const [memuat, setMemuat] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  /** Semua blob URL yang pernah dibuat, dibersihkan saat unmount. */
  const urlDibuat = useRef<string[]>([]);

  useEffect(() => {
    const daftar = urlDibuat.current;
    return () => {
      for (const url of daftar) URL.revokeObjectURL(url);
    };
  }, []);

  const buka = async () => {
    const token = localStorage.getItem("access_token");
    if (!token) return;

    // Buka tab kosong lebih dulu agar tidak diblokir popup blocker setelah await.
    const tab = window.open("", "_blank");

    setGalat(null);
    setMemuat(true);

    const url = await fetchBerkasBlobUrl(token, berkas.id_berkas);
    setMemuat(false);

    if (!url) {
      tab?.close();
      setGalat("Berkas tidak dapat dibuka.");
      return;
    }

    urlDibuat.current.push(url);

    if (tab) {
      tab.location.href = url;
    } else {
      setGalat("Popup diblokir browser. Izinkan popup untuk melihat berkas.");
    }
  };

  return (
    <div className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50/40 px-4 py-3">
      <div className="min-w-0">
        <p className="truncate text-xs font-medium text-slate-900">
          {berkas.nama_syarat}
        </p>
        <p className="truncate text-[11px] text-slate-500">
          {berkas.nama_file} · {formatUkuran(berkas.ukuran)}
        </p>
        {galat && <p className="mt-1 text-[11px] text-red-600">{galat}</p>}
      </div>
      <button
        type="button"
        onClick={() => void buka()}
        disabled={memuat}
        className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
      >
        {memuat ? "Membuka..." : "Lihat Berkas"}
      </button>
    </div>
  );
}
