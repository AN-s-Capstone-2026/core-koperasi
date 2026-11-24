"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { fetchCurrentUser, logoutUser } from "@/lib/auth";
import { fetchMeAnggota, fetchProfilKoperasi } from "@/lib/koperasi";
import {
  adalahAkunAnggota,
  adalahAkunPengurus,
  adalahJabatanPengawas,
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
    if (token) {
      await logoutUser(token);
    }
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    localStorage.removeItem(KOPERASI_KEY);
    router.replace("/login");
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

    void (async () => {
      try {
        const data = await fetchCurrentUser(token);
        if (batal) return;

        // Otorisasi area pengurus: hanya akun Pengurus aktif yang boleh masuk.
        if (!adalahAkunPengurus(data)) {
          const meAnggota =
            data.is_anggota === true ? null : await fetchMeAnggota(token);
          if (batal) return;

          router.replace(
            adalahAkunAnggota(data, meAnggota)
              ? "/dashboard/anggota"
              : "/dashboard",
          );
          return;
        }

        const koperasi = await fetchProfilKoperasi();
        if (batal) return;

        const idKop = koperasi?.id_koperasi ?? data.id_koperasi ?? 1;
        const namaKop = koperasi?.nama_koperasi ?? "Koperasi";
        const jabatanPengurus = (data.jabatan ?? []).filter(
          (j) =>
            (!j.status || j.status === "Aktif") &&
            !adalahJabatanPengawas(j.nama_jabatan),
        );

        const daftar: PengurusRingkas[] =
          jabatanPengurus.length > 0
            ? jabatanPengurus.map((j) => ({
                id_koperasi: idKop,
                id_jabatan: j.id_jabatan,
                jabatan: j.nama_jabatan,
                status: (j.status || "Aktif") as PengurusRingkas["status"],
                periode_mulai: j.periode_mulai,
                periode_selesai: j.periode_selesai ?? null,
                koperasi: { nama_koperasi: namaKop },
              }))
            : [
                {
                  id_koperasi: idKop,
                  id_jabatan: 1,
                  jabatan: "Pengurus Koperasi",
                  status: "Aktif",
                  periode_mulai: "2026-01-01",
                  periode_selesai: null,
                  koperasi: { nama_koperasi: namaKop },
                },
              ];

        setUser(data as PengurusSessionUser);
        setSemuaPengurus(daftar);

        const layak = kelompokkanKoperasi(daftar);
        const tersimpan = Number(localStorage.getItem(KOPERASI_KEY));
        const cocok = layak.some((k) => k.id_koperasi === tersimpan);
        setIdTerpilih(cocok ? tersimpan : (layak[0]?.id_koperasi ?? idKop));

        setLoading(false);
      } catch (err) {
        if (batal) return;
        console.error("Failed to fetch pengurus session", err);
        localStorage.removeItem("access_token");
        localStorage.removeItem("refresh_token");
        router.replace("/login");
      }
    })();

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
    return layak.find((p) => p.id_koperasi === idTerpilih) ?? layak[0] ?? null;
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
