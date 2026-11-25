"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { fetchCurrentUser, logoutUser } from "@/lib/auth";
import { fetchMyPengurus } from "@/lib/pengurus";
import {
  berandaRoleUtama,
  memilikiRole,
  turunkanRoleDariUser,
} from "@/lib/roles";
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
  isLoggingOut: boolean;
  handleLogout: () => Promise<void>;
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
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    const token = localStorage.getItem("access_token");
    if (token) await logoutUser(token);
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

    fetchCurrentUser(token)
      .then(async (data) => {
        if (batal) return;

        const roles = turunkanRoleDariUser(data);
        if (!memilikiRole(roles, "Pengurus")) {
          router.replace(berandaRoleUtama(roles));
          return;
        }
        setUser(data as PengurusSessionUser);

        const result = await fetchMyPengurus(token);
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

        const daftar = result.data ?? [];
        setSemuaPengurus(daftar);

        // Pulihkan pilihan terakhir bila masih valid, jika tidak pakai yang pertama.
        const layak = kelompokkanKoperasi(daftar);
        const tersimpan = Number(localStorage.getItem(KOPERASI_KEY));
        const cocok = layak.some((k) => k.id_koperasi === tersimpan);
        setIdTerpilih(cocok ? tersimpan : (layak[0]?.id_koperasi ?? null));

        setLoading(false);
      })
      .catch((err) => {
        if (batal) return;
        console.error("Failed to initialize pengurus session", err);
        localStorage.removeItem("access_token");
        localStorage.removeItem("refresh_token");
        router.replace("/login");
      });

    return () => {
      batal = true;
    };
  }, [router]);

  const daftarKoperasi = useMemo(
    () => kelompokkanKoperasi(semuaPengurus),
    [semuaPengurus],
  );

  const koperasiAktif = useMemo(() => {
    const layak = entriLayak(semuaPengurus);
    return (
      layak.find((p) => p.id_koperasi === idTerpilih) ?? layak[0] ?? null
    );
  }, [semuaPengurus, idTerpilih]);

  return {
    user,
    koperasiAktif,
    daftarKoperasi,
    semuaPengurus,
    pilihKoperasi,
    loading,
    isLoggingOut,
    handleLogout,
  };
}
