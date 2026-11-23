"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  buatIdempotencyKey,
  catatTransaksi,
  fetchDetailTransaksi,
  fetchRiwayatTransaksi,
  keHasilCatatTransaksi,
  keHasilDetailTransaksi,
  keHasilTransaksiList,
  type HasilAksi,
} from "@/lib/simpanan";
import type { MetaPagination } from "@/types/anggota";
import type {
  CatatTransaksiPayload,
  FilterTransaksi,
  HasilCatatTransaksi,
  TransaksiSimpanan,
} from "@/types/simpanan";

/**
 * Data transaksi simpanan: riwayat (S10), detail/bukti (S11), dan pencatatan
 * setoran (S9).
 *
 * `catat` sengaja **tidak** menyembunyikan `Idempotency-Key`: pemanggil boleh
 * mengirim `kunci` yang sama saat mencoba ulang form yang sama, sehingga server
 * mengembalikan transaksi yang sudah tercatat alih-alih membuat baris ganda.
 * Bila `kunci` tidak diberikan, hook membuat kunci baru — pakai hanya untuk
 * percobaan pertama.
 *
 * Penarikan simpanan sukarela ditunda (Q4), jadi payload yang diterima hanya
 * bentuk setoran: `Pokok`/`Wajib` dengan alokasi, atau `Sukarela` dengan
 * `nominal`.
 */

const ambilToken = (): string | null => localStorage.getItem("access_token");

const PESAN_SESI_BERAKHIR = "Sesi berakhir. Silakan login ulang.";

export interface OpsiTransaksi {
  /** Filter S10. `page`/`limit` dikelola pemanggil. */
  filter?: FilterTransaksi;
  /** Nonaktifkan pemuatan riwayat S10 saat izin `simpanan.view` tidak tersedia. */
  enabled?: boolean;
}

export interface UseTransaksi {
  transaksi: TransaksiSimpanan[];
  meta: MetaPagination | null;
  loading: boolean;
  /** Pesan galat pemuatan riwayat (bukan galat aksi). */
  error: string | null;
  /** Muat ulang dari aksi pengguna; menampilkan spinner. */
  reload: () => void;
  mencatat: boolean;
  /**
   * Catat setoran (S9). Kirim `kunci` yang sama untuk percobaan ulang.
   */
  catat: (
    payload: CatatTransaksiPayload,
    kunci?: string,
  ) => Promise<HasilAksi<HasilCatatTransaksi>>;
  memuatDetail: boolean;
  /** Ambil satu transaksi + alokasi (S11) untuk dialog bukti. */
  ambilDetail: (idTransaksi: number) => Promise<HasilAksi<TransaksiSimpanan>>;
}

/**
 * Bentuk `opsi` yang dibekukan menjadi kunci dependensi. Semua field wajib
 * ada agar hasil `JSON.parse` aman dipakai tanpa pemeriksaan tambahan.
 */
interface SnapshotOpsi {
  filter: FilterTransaksi;
}

export function useTransaksi(
  idKoperasi: number | null,
  opsi: OpsiTransaksi = {},
): UseTransaksi {
  const [transaksi, setTransaksi] = useState<TransaksiSimpanan[]>([]);
  const [meta, setMeta] = useState<MetaPagination | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  /** Koperasi yang datanya sedang dipegang state di atas (lihat useKonfigurasi). */
  const [koperasiSelesai, setKoperasiSelesai] = useState<number | null>(null);

  const [mencatat, setMencatat] = useState(false);
  const [memuatDetail, setMemuatDetail] = useState(false);

  /**
   * Penjaga agar aksi yang selesai setelah komponen dilepas tidak menulis
   * state. Pemuatan data memakai flag `batal` per effect; aksi butuh ref karena
   * tidak punya cleanup sendiri.
   */
  const terpasang = useRef(true);

  useEffect(() => {
    terpasang.current = true;
    return () => {
      terpasang.current = false;
    };
  }, []);

  /**
   * Kunci stabil: `undefined` dibuang oleh `JSON.stringify`, sehingga objek
   * filter baru dengan isi sama tidak memicu permintaan berulang.
   */
  const kunciFilter = JSON.stringify({ filter: opsi.filter ?? {} });

  const aktif = opsi.enabled !== false;

  useEffect(() => {
    if (idKoperasi === null || !aktif) return;

    const snapshot = JSON.parse(kunciFilter) as SnapshotOpsi;
    let batal = false;

    void (async () => {
      const token = ambilToken();
      if (!token) {
        if (!batal) {
          setError(PESAN_SESI_BERAKHIR);
          setLoading(false);
          setKoperasiSelesai(idKoperasi);
        }
        return;
      }

      const hasil = await fetchRiwayatTransaksi(
        token,
        idKoperasi,
        snapshot.filter,
      );

      if (batal) return;

      const terbaca = keHasilTransaksiList(hasil);

      setTransaksi(terbaca.ok ? terbaca.data.data : []);
      setMeta(terbaca.ok ? (terbaca.data.meta ?? null) : null);
      setError(terbaca.ok ? null : terbaca.message);
      setLoading(false);
      setKoperasiSelesai(idKoperasi);
    })();

    return () => {
      batal = true;
    };
  }, [idKoperasi, aktif, kunciFilter, reloadKey]);

  /** Muat ulang dari aksi pengguna. */
  const reload = useCallback(() => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  }, []);

  /**
   * Segarkan riwayat setelah mutasi, tanpa mengedipkan spinner penuh.
   *
   * `setReloadKey` bersifat stabil, jadi aman dipakai sebagai dependensi
   * `useCallback` tanpa memicu pembuatan ulang callback.
   */
  const segarkan = useCallback(() => {
    setReloadKey((k) => k + 1);
  }, []);

  const catat = useCallback(
    async (
      payload: CatatTransaksiPayload,
      kunci?: string,
    ): Promise<HasilAksi<HasilCatatTransaksi>> => {
      if (idKoperasi === null) {
        return {
          ok: false,
          code: "KOPERASI_TIDAK_AKTIF",
          message: "Belum ada koperasi aktif.",
        };
      }

      const token = ambilToken();
      if (!token) {
        return { ok: false, code: "UNAUTHORIZED", message: PESAN_SESI_BERAKHIR };
      }

      setMencatat(true);
      const hasil = keHasilCatatTransaksi(
        await catatTransaksi(
          token,
          idKoperasi,
          payload,
          kunci ?? buatIdempotencyKey(),
        ),
      );

      if (terpasang.current) {
        setMencatat(false);

        if (hasil.ok) {
          setError(null);
          segarkan();
        }
      }

      return hasil;
    },
    [idKoperasi, segarkan],
  );

  const ambilDetail = useCallback(
    async (idTransaksi: number): Promise<HasilAksi<TransaksiSimpanan>> => {
      if (idKoperasi === null) {
        return {
          ok: false,
          code: "KOPERASI_TIDAK_AKTIF",
          message: "Belum ada koperasi aktif.",
        };
      }

      const token = ambilToken();
      if (!token) {
        return { ok: false, code: "UNAUTHORIZED", message: PESAN_SESI_BERAKHIR };
      }

      setMemuatDetail(true);
      const hasil = keHasilDetailTransaksi(
        await fetchDetailTransaksi(token, idKoperasi, idTransaksi),
      );

      if (terpasang.current) setMemuatDetail(false);

      return hasil;
    },
    [idKoperasi],
  );

  const siap = aktif && idKoperasi !== null && koperasiSelesai === idKoperasi;

  return {
    transaksi: siap ? transaksi : [],
    meta: siap ? meta : null,
    loading: !aktif || idKoperasi === null ? false : !siap || loading,
    error: siap ? error : null,
    reload,
    mencatat,
    catat,
    memuatDetail,
    ambilDetail,
  };
}
