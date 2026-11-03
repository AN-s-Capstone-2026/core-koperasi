"use client";

import { useCallback, useEffect, useState } from "react";

import {
  fetchMatriksTagihan,
  fetchRingkasanTagihan,
  fetchTagihan,
  keHasilMatriks,
  keHasilRingkasan,
  keHasilTagihanList,
} from "@/lib/simpanan";
import type { MetaPagination } from "@/types/anggota";
import type {
  FilterTagihan,
  JenisTagihan,
  MatriksTagihan,
  RingkasanTagihanPengurus,
  TagihanSimpanan,
} from "@/types/simpanan";

/**
 * Data halaman Tagihan (`/pengurus/simpanan`).
 *
 * Tiga sumber dimuat bersamaan karena ketiganya harus menampilkan angka yang
 * sama (Checkpoint 1):
 * - S5 daftar tagihan + `meta`
 * - S6 kartu ringkasan
 * - S7 matriks buku arisan (hanya bila `matriks` diisi)
 *
 * `opsi` boleh dibuat inline di komponen: hook menstabilkan dependensinya
 * dengan serialisasi, sehingga objek baru pada setiap render tidak memicu
 * permintaan berulang.
 */

const ambilToken = (): string | null => localStorage.getItem("access_token");

const PESAN_SESI_BERAKHIR = "Sesi berakhir. Silakan login ulang.";

export interface OpsiTagihan {
  /** Filter S5. `page`/`limit` dikelola pemanggil. */
  filter?: FilterTagihan;
  /** Periode acuan kartu ringkasan (S6); default bulan berjalan di server. */
  periodeRingkasan?: string;
  /**
   * Isi untuk memuat matriks S7; kosongkan bila halaman tidak butuh.
   * `tahun` boleh kosong agar server memakai tahun berjalan.
   */
  matriks?: {
    tahun?: number;
    jenis?: JenisTagihan;
    page?: number;
    limit?: number;
  };
}

export interface UseTagihan {
  tagihan: TagihanSimpanan[];
  meta: MetaPagination | null;
  ringkasan: RingkasanTagihanPengurus | null;
  matriks: MatriksTagihan | null;
  /** Pagination matriks (per anggota), `null` bila matriks tidak diminta. */
  metaMatriks: MetaPagination | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

/**
 * Bentuk `opsi` yang dibekukan menjadi kunci dependensi. Semua field wajib
 * ada agar hasil `JSON.parse` aman dipakai tanpa pemeriksaan tambahan.
 */
interface SnapshotOpsi {
  filter: FilterTagihan;
  periodeRingkasan?: string;
  matriks?: {
    tahun?: number;
    jenis?: JenisTagihan;
    page?: number;
    limit?: number;
  };
}

export function useTagihan(
  idKoperasi: number | null,
  opsi: OpsiTagihan = {},
): UseTagihan {
  const [tagihan, setTagihan] = useState<TagihanSimpanan[]>([]);
  const [meta, setMeta] = useState<MetaPagination | null>(null);
  const [ringkasan, setRingkasan] = useState<RingkasanTagihanPengurus | null>(
    null,
  );
  const [matriks, setMatriks] = useState<MatriksTagihan | null>(null);
  const [metaMatriks, setMetaMatriks] = useState<MetaPagination | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  /** Koperasi yang datanya sedang dipegang state di atas (lihat useKonfigurasi). */
  const [koperasiSelesai, setKoperasiSelesai] = useState<number | null>(null);
  /**
   * Kunci permintaan yang sudah selesai dimuat.
   *
   * Dipakai untuk menurunkan "sedang memuat" saat filter/halaman berubah:
   * selama `kunciSelesai !== kunci`, baris yang masih tampil adalah milik
   * permintaan sebelumnya. Menulis `setLoading(true)` di dalam effect ditolak
   * aturan `react-hooks/set-state-in-effect`, dan state turunan ini juga tidak
   * memicu render berantai.
   */
  const [kunciSelesai, setKunciSelesai] = useState<string | null>(null);

  /**
   * Kunci stabil: `undefined` dibuang oleh `JSON.stringify`, sehingga dua
   * pemanggilan dengan isi filter sama menghasilkan kunci yang sama walau
   * objeknya berbeda identitas.
   */
  const kunci = JSON.stringify({
    filter: opsi.filter ?? {},
    periodeRingkasan: opsi.periodeRingkasan,
    matriks: opsi.matriks,
  });

  useEffect(() => {
    if (idKoperasi === null) return;

    const snapshot = JSON.parse(kunci) as SnapshotOpsi;
    let batal = false;

    void (async () => {
      const token = ambilToken();
      if (!token) {
        if (!batal) {
          setError(PESAN_SESI_BERAKHIR);
          setLoading(false);
          setKoperasiSelesai(idKoperasi);
          setKunciSelesai(kunci);
        }
        return;
      }

      const [hasilTagihan, hasilRingkasan, hasilMatriks] = await Promise.all([
        fetchTagihan(token, idKoperasi, snapshot.filter),
        fetchRingkasanTagihan(token, idKoperasi, snapshot.periodeRingkasan),
        snapshot.matriks
          ? fetchMatriksTagihan(token, idKoperasi, snapshot.matriks)
          : Promise.resolve(null),
      ]);

      if (batal) return;

      const tagihanTerbaca = keHasilTagihanList(hasilTagihan);
      const ringkasanTerbaca = keHasilRingkasan(hasilRingkasan);
      const matriksTerbaca = hasilMatriks ? keHasilMatriks(hasilMatriks) : null;

      setTagihan(tagihanTerbaca.ok ? tagihanTerbaca.data.data : []);
      setMeta(tagihanTerbaca.ok ? (tagihanTerbaca.data.meta ?? null) : null);
      setRingkasan(ringkasanTerbaca.ok ? ringkasanTerbaca.data : null);
      setMatriks(matriksTerbaca?.ok ? matriksTerbaca.data.matriks : null);
      setMetaMatriks(matriksTerbaca?.ok ? matriksTerbaca.data.meta : null);

      // Tampilkan galat pertama yang berguna; bagian lain tetap dirender.
      const galat =
        (tagihanTerbaca.ok ? null : tagihanTerbaca.message) ??
        (ringkasanTerbaca.ok ? null : ringkasanTerbaca.message) ??
        (matriksTerbaca && !matriksTerbaca.ok ? matriksTerbaca.message : null);

      setError(galat);
      setLoading(false);
      setKoperasiSelesai(idKoperasi);
      setKunciSelesai(kunci);
    })();

    return () => {
      batal = true;
    };
  }, [idKoperasi, kunci, reloadKey]);

  const reload = useCallback(() => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  }, []);

  const siap = idKoperasi !== null && koperasiSelesai === idKoperasi;

  return {
    tagihan: siap ? tagihan : [],
    meta: siap ? meta : null,
    ringkasan: siap ? ringkasan : null,
    matriks: siap ? matriks : null,
    metaMatriks: siap ? metaMatriks : null,
    loading:
      idKoperasi === null ? false : !siap || loading || kunciSelesai !== kunci,
    error: siap ? error : null,
    reload,
  };
}
