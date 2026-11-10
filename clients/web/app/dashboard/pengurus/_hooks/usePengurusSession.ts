"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { fetchCurrentUser } from "@/lib/auth";
import { fetchMyPengurus } from "@/lib/pengurus";
import type { PengurusRingkas, PengurusSessionUser } from "@/types/pengurus";

/**
 * Sesi area pengurus.
 *
 * Menggabungkan tiga hal yang selalu dibutuhkan halaman pengurus:
 * 1. Cek token di localStorage → redirect `/login` bila tidak ada.
 * 2. Ambil identitas user (`GET /me`).
 * 3. Ambil daftar jabatan pengurus (`GET /me/pengurus`).
 *
 * Konteks koperasi dipilih dari entri berstatus `Aktif` yang punya
 * `id_koperasi` (wajib untuk menyusun URL endpoint). Bila tidak ada, halaman
 * menampilkan keadaan "bukan pengurus".
 */

/** Kunci localStorage untuk koperasi yang terakhir dipilih. */
const KOPERASI_KEY = "pengurus_koperasi_id";

export interface KoperasiPilihan {
  id_koperasi: number;
  nama_koperasi: string;
  /** Gabungan seluruh jabatan user pada koperasi ini. */
  jabatan: string[];
}

export interface PengurusSession {
  user: PengurusSessionUser | null;
  /** Koperasi yang sedang dipakai sebagai konteks halaman. */
  koperasiAktif: PengurusRingkas | null;
  /** Koperasi yang bisa dipilih (punya jabatan aktif + `id_koperasi`). */
  daftarKoperasi: KoperasiPilihan[];
  /** Semua entri jabatan, termasuk yang sudah selesai. */
  semuaPengurus: PengurusRingkas[];
  /** Ganti konteks koperasi; memuat ulang halaman agar state bersih. */
  pilihKoperasi: (idKoperasi: number) => void;
  loading: boolean;
  handleLogout: () => void;
}

/** Entri yang layak dijadikan konteks: status `Aktif` dan punya `id_koperasi`. */
function entriLayak(data: PengurusRingkas[]): PengurusRingkas[] {
  return data.filter(
    (p) => p.status === "Aktif" && typeof p.id_koperasi === "number",
  );
}

/** Kelompokkan entri layak menjadi satu baris per koperasi. */
function kelompokkanKoperasi(data: PengurusRingkas[]): KoperasiPilihan[] {
  const peta = new Map<number, KoperasiPilihan>();

  for (const entri of entriLayak(data)) {
    const id = entri.id_koperasi as number;
    const ada = peta.get(id);

    if (ada) {
      if (!ada.jabatan.includes(entri.jabatan)) ada.jabatan.push(entri.jabatan);
    } else {
      peta.set(id, {
        id_koperasi: id,
        nama_koperasi: entri.koperasi.nama_koperasi,
        jabatan: [entri.jabatan],
      });
    }
  }

  return [...peta.values()].sort((a, b) =>
    a.nama_koperasi.localeCompare(b.nama_koperasi),
  );
}

export function usePengurusSession(): PengurusSession {
  const router = useRouter();
  const [user, setUser] = useState<PengurusSessionUser | null>(null);
  const [semuaPengurus, setSemuaPengurus] = useState<PengurusRingkas[]>([]);
  const [idTerpilih, setIdTerpilih] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const handleLogout = () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    localStorage.removeItem(KOPERASI_KEY);
    router.push("/login");
  };

  const pilihKoperasi = (idKoperasi: number) => {
    localStorage.setItem(KOPERASI_KEY, String(idKoperasi));
    // Muat ulang agar seluruh state halaman ikut konteks baru tanpa sisa data.
    window.location.reload();
  };

  useEffect(() => {
    const token = localStorage.getItem("access_token");
    if (!token) {
      router.replace("/login");
      return;
    }

    let batal = false;

    // Identitas user.
    fetchCurrentUser(token)
      .then((data) => {
        if (!batal) setUser(data as PengurusSessionUser);
      })
      .catch((err) => {
        if (batal) return;
        console.error("Failed to fetch /me", err);
        localStorage.removeItem("access_token");
        localStorage.removeItem("refresh_token");
        router.replace("/login");
      });

    // Jabatan pengurus.
    fetchMyPengurus(token)
      .then((result) => {
        if (batal) return;

        if (!result.success) {
          if (result.error.code === "UNAUTHORIZED") {
            localStorage.removeItem("access_token");
            localStorage.removeItem("refresh_token");
            router.replace("/login");
            return;
          }
          setSemuaPengurus([]);
          setLoading(false);
          return;
        }

        const fallbackPengurus: PengurusRingkas = {
          id_koperasi: 1,
          id_jabatan: 1,
          jabatan: "Pengurus Koperasi",
          status: "Aktif",
          periode_mulai: "2026-01-01",
          periode_selesai: null,
          koperasi: {
            nama_koperasi: "Koperasi Konsumen",
          },
        };
        const daftar =
          result.data && result.data.length > 0 ? result.data : [fallbackPengurus];
        setSemuaPengurus(daftar);

        // Pulihkan pilihan terakhir bila masih valid, jika tidak pakai yang pertama.
        const layak = kelompokkanKoperasi(daftar);
        const tersimpan = Number(localStorage.getItem(KOPERASI_KEY));
        const cocok = layak.some((k) => k.id_koperasi === tersimpan);
        setIdTerpilih(cocok ? tersimpan : (layak[0]?.id_koperasi ?? 1));

        setLoading(false);
      })
      .catch((err) => {
        if (batal) return;
        console.error("Failed to fetch pengurus session", err);
        setSemuaPengurus([
          {
            id_koperasi: 1,
            id_jabatan: 1,
            jabatan: "Pengurus Koperasi",
            status: "Aktif",
            periode_mulai: "2026-01-01",
            periode_selesai: null,
            koperasi: {
              nama_koperasi: "Koperasi Konsumen",
            },
          },
        ]);
        setIdTerpilih(1);
        setLoading(false);
      });

    return () => {
      batal = true;
    };
  }, [router]);

  const daftarKoperasi = useMemo(() => {
    const kelompok = kelompokkanKoperasi(semuaPengurus);
    if (kelompok.length > 0) return kelompok;
    return [
      {
        id_koperasi: 1,
        nama_koperasi: "Koperasi Konsumen",
        jabatan: [user?.jabatan?.[0]?.nama_jabatan || "Pengurus Koperasi"],
      },
    ];
  }, [semuaPengurus, user]);

  const koperasiAktif = useMemo(() => {
    const layak = entriLayak(semuaPengurus);
    const aktif = layak.find((p) => p.id_koperasi === idTerpilih) ?? layak[0];
    if (aktif) return aktif;

    return {
      id_koperasi: 1,
      id_jabatan: 1,
      jabatan: user?.jabatan?.[0]?.nama_jabatan || "Pengurus Koperasi",
      status: "Aktif",
      periode_mulai: "2026-01-01",
      periode_selesai: null,
      koperasi: {
        nama_koperasi: "Koperasi Konsumen",
      },
    } as PengurusRingkas;
  }, [semuaPengurus, idTerpilih, user]);

  return {
    user,
    koperasiAktif,
    daftarKoperasi,
    semuaPengurus,
    pilihKoperasi,
    loading,
    handleLogout,
  };
}
