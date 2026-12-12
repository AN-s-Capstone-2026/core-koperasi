"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  fetchKonfigurasiSimpanan,
  fetchNominalPeriode,
  keHasilDampak,
  keHasilKonfigurasi,
  keHasilNominalPeriode,
  keHasilNominalPeriodeList,
  keHasilSimpanKonfigurasi,
  pratinjauKonfigurasiSimpanan,
  simpanKonfigurasiSimpanan,
  simpanNominalPeriode,
  type HasilAksi,
} from "@/lib/simpanan";
import type { MetaPagination } from "@/types/anggota";
import type {
  DampakKonfigurasi,
  HasilSimpanKonfigurasi,
  KonfigurasiSimpananDetail,
  NominalPeriode,
  UbahKonfigurasiPayload,
  UbahNominalPeriodePayload,
} from "@/types/simpanan";

/**
 * Data konfigurasi nominal halaman `/pengurus/simpanan/pengaturan`.
 *
 * Menggabungkan S1 (konfigurasi + riwayat), S3 (override per periode), S2
 * (simpan), S4 (override satu periode), dan S13 (pratinjau dampak).
 *
 * Semua aksi mengembalikan `HasilAksi` sehingga komponen dapat menampilkan
 * pesan dari server apa adanya — termasuk `details` untuk
 * `NOMINAL_DI_BAWAH_TERBAYAR`.
 */

const ambilToken = (): string | null => localStorage.getItem("access_token");

const PESAN_SESI_BERAKHIR = "Sesi berakhir. Silakan login ulang.";

export interface UseKonfigurasi {
  konfigurasi: KonfigurasiSimpananDetail | null;
  /** Override eksplisit; periode lain memakai nilai riwayat konfigurasi. */
  nominalPeriode: NominalPeriode[];
  metaNominalPeriode: MetaPagination | null;
  loading: boolean;
  /** Pesan galat pemuatan awal (bukan galat aksi simpan). */
  error: string | null;
  /** Muat ulang dari aksi pengguna; menampilkan spinner. */
  reload: () => void;
  menyimpan: boolean;
  simpan: (
    payload: UbahKonfigurasiPayload,
  ) => Promise<HasilAksi<HasilSimpanKonfigurasi>>;
  memuatDampak: boolean;
  pratinjau: (
    payload: UbahKonfigurasiPayload,
  ) => Promise<HasilAksi<DampakKonfigurasi>>;
  menyimpanNominal: boolean;
  simpanNominal: (
    periode: string,
    payload: UbahNominalPeriodePayload,
  ) => Promise<HasilAksi<NominalPeriode>>;
}

export function useKonfigurasi(
  idKoperasi: number | null,
): UseKonfigurasi {
  const [konfigurasi, setKonfigurasi] =
    useState<KonfigurasiSimpananDetail | null>(null);
  const [nominalPeriode, setNominalPeriode] = useState<NominalPeriode[]>([]);
  const [metaNominalPeriode, setMetaNominalPeriode] =
    useState<MetaPagination | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  /**
   * Koperasi yang datanya sedang dipegang state di atas.
   *
   * Dipakai untuk menurunkan "belum siap" alih-alih mereset state di dalam
   * effect (yang memicu render berantai) — sekaligus mencegah angka milik
   * koperasi sebelumnya tampil sesaat setelah koperasi aktif berganti.
   */
  const [koperasiSelesai, setKoperasiSelesai] = useState<number | null>(null);

  const [menyimpan, setMenyimpan] = useState(false);
  const [memuatDampak, setMemuatDampak] = useState(false);
  const [menyimpanNominal, setMenyimpanNominal] = useState(false);

  /** Penjaga agar aksi yang selesai setelah komponen dilepas tidak menulis state. */
  const terpasang = useRef(true);

  useEffect(() => {
    terpasang.current = true;
    return () => {
      terpasang.current = false;
    };
  }, []);

  useEffect(() => {
    if (idKoperasi === null) return;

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

      const [hasilKonfigurasi, hasilNominal] = await Promise.all([
        fetchKonfigurasiSimpanan(token, idKoperasi),
        fetchNominalPeriode(token, idKoperasi, { limit: 100 }),
      ]);

      if (batal) return;

      const konfigurasiTerbaca = keHasilKonfigurasi(hasilKonfigurasi);
      const nominalTerbaca = keHasilNominalPeriodeList(hasilNominal);

      setError(
        konfigurasiTerbaca.ok
          ? null
          : konfigurasiTerbaca.message,
      );
      setKonfigurasi(konfigurasiTerbaca.ok ? konfigurasiTerbaca.data : null);
      setNominalPeriode(nominalTerbaca.ok ? nominalTerbaca.data.data : []);
      setMetaNominalPeriode(
        nominalTerbaca.ok ? (nominalTerbaca.data.meta ?? null) : null,
      );
      setLoading(false);
      setKoperasiSelesai(idKoperasi);
    })();

    return () => {
      batal = true;
    };
  }, [idKoperasi, reloadKey]);

  /** Muat ulang dari aksi pengguna. */
  const reload = useCallback(() => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  }, []);

  /** Segarkan data setelah mutasi, tanpa mengedipkan spinner penuh. */
  const segarkan = useCallback(() => {
    setReloadKey((k) => k + 1);
  }, []);

  const simpan = useCallback(
    async (
      payload: UbahKonfigurasiPayload,
    ): Promise<HasilAksi<HasilSimpanKonfigurasi>> => {
      if (idKoperasi === null) {
        return { ok: false, code: "KOPERASI_TIDAK_AKTIF", message: "Belum ada koperasi aktif." };
      }

      const token = ambilToken();
      if (!token) {
        return { ok: false, code: "UNAUTHORIZED", message: PESAN_SESI_BERAKHIR };
      }

      setMenyimpan(true);
      const hasil = keHasilSimpanKonfigurasi(
        await simpanKonfigurasiSimpanan(token, idKoperasi, payload),
      );

      if (terpasang.current) {
        setMenyimpan(false);

        if (hasil.ok) {
          // Respons S2 sudah memuat snapshot + riwayat terbaru.
          setKonfigurasi(hasil.data);
          setError(null);
          segarkan();
        }
      }

      return hasil;
    },
    [idKoperasi, segarkan],
  );

  const pratinjau = useCallback(
    async (
      payload: UbahKonfigurasiPayload,
    ): Promise<HasilAksi<DampakKonfigurasi>> => {
      if (idKoperasi === null) {
        return { ok: false, code: "KOPERASI_TIDAK_AKTIF", message: "Belum ada koperasi aktif." };
      }

      const token = ambilToken();
      if (!token) {
        return { ok: false, code: "UNAUTHORIZED", message: PESAN_SESI_BERAKHIR };
      }

      setMemuatDampak(true);
      const hasil = keHasilDampak(
        await pratinjauKonfigurasiSimpanan(token, idKoperasi, payload),
      );

      if (terpasang.current) setMemuatDampak(false);

      return hasil;
    },
    [idKoperasi],
  );

  const simpanNominal = useCallback(
    async (
      periode: string,
      payload: UbahNominalPeriodePayload,
    ): Promise<HasilAksi<NominalPeriode>> => {
      if (idKoperasi === null) {
        return { ok: false, code: "KOPERASI_TIDAK_AKTIF", message: "Belum ada koperasi aktif." };
      }

      const token = ambilToken();
      if (!token) {
        return { ok: false, code: "UNAUTHORIZED", message: PESAN_SESI_BERAKHIR };
      }

      setMenyimpanNominal(true);
      const hasil = keHasilNominalPeriode(
        await simpanNominalPeriode(token, idKoperasi, periode, payload),
      );

      if (terpasang.current) {
        setMenyimpanNominal(false);
        if (hasil.ok) segarkan();
      }

      return hasil;
    },
    [idKoperasi, segarkan],
  );

  const siap = idKoperasi !== null && koperasiSelesai === idKoperasi;

  return {
    konfigurasi: siap ? konfigurasi : null,
    nominalPeriode: siap ? nominalPeriode : [],
    metaNominalPeriode: siap ? metaNominalPeriode : null,
    loading: idKoperasi === null ? false : !siap || loading,
    error: siap ? error : null,
    reload,
    menyimpan,
    simpan,
    memuatDampak,
    pratinjau,
    menyimpanNominal,
    simpanNominal,
  };
}
