"use client";

import { useCallback, useEffect, useState } from "react";

import { fetchSimpananAnggota, keHasilSimpananAnggota } from "@/lib/simpanan";
import type { SimpananAnggota } from "@/types/simpanan";

/**
 * Data simpanan satu anggota (S8).
 *
 * Dipakai dialog detail tagihan: identitas anggota dan riwayat transaksi
 * (10 terbaru) berasal dari sini, bukan dari baris tabel S5.
 *
 * Hook sengaja **tidak** menyimpan data lintas anggota: `data` hanya
 * dikembalikan bila `kunciSelesai` cocok dengan koperasi + anggota yang
 * diminta, sehingga membuka anggota lain tidak pernah menampilkan riwayat
 * milik anggota sebelumnya.
 */

const PESAN_SESI_BERAKHIR = "Sesi berakhir. Silakan login ulang.";

export interface UseSimpananAnggota {
  data: SimpananAnggota | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

export function useSimpananAnggota(
  idKoperasi: number | null,
  idAnggota: number | null,
): UseSimpananAnggota {
  const [data, setData] = useState<SimpananAnggota | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [memuatUlang, setMemuatUlang] = useState(false);
  const [kunciSelesai, setKunciSelesai] = useState<string | null>(null);

  const kunci =
    idKoperasi !== null && idAnggota !== null
      ? `${idKoperasi}:${idAnggota}`
      : null;

  useEffect(() => {
    if (idKoperasi === null || idAnggota === null) return;

    const kunciPermintaan = `${idKoperasi}:${idAnggota}`;
    let batal = false;

    void (async () => {
      const token = localStorage.getItem("access_token");
      if (!token) {
        if (!batal) {
          setError(PESAN_SESI_BERAKHIR);
          setMemuatUlang(false);
          setKunciSelesai(kunciPermintaan);
        }
        return;
      }

      const hasil = keHasilSimpananAnggota(
        await fetchSimpananAnggota(token, idKoperasi, idAnggota),
      );

      if (batal) return;

      if (hasil.ok) {
        setData(hasil.data);
        setError(null);
      } else {
        setData(null);
        setError(hasil.message);
      }

      setMemuatUlang(false);
      setKunciSelesai(kunciPermintaan);
    })();

    return () => {
      batal = true;
    };
  }, [idKoperasi, idAnggota, reloadKey]);

  const reload = useCallback(() => {
    setMemuatUlang(true);
    setReloadKey((k) => k + 1);
  }, []);

  const siap = kunci !== null && kunciSelesai === kunci;

  return {
    data: siap ? data : null,
    loading: kunci !== null && (!siap || memuatUlang),
    error: siap ? error : null,
    reload,
  };
}
