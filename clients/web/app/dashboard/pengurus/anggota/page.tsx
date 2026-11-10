"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import PengurusShell from "../_components/PengurusShell";
import {
  AlertBox,
  BukanPengurusCard,
  FullPageSpinner,
  InlineSpinner,
  KeanggotaanBadge,
  PengurusBadge,
} from "../_components/PengurusStates";
import { usePengurusSession } from "../_hooks/usePengurusSession";
import DialogJadikanAnggota from "../pengelola/_components/DialogJadikanAnggota";
import { formatTanggal } from "../_utils/format";
import {
  fetchDaftarAnggota,
  fetchOpsiJenisAnggota,
  type FilterAnggota,
} from "@/lib/anggota";
import type {
  AnggotaRingkas,
  MetaPagination,
  OpsiJenisAnggota,
  StatusKeanggotaan,
} from "@/types/anggota";

const FILTER_STATUS: (StatusKeanggotaan | "Semua")[] = [
  "Semua",
  "Aktif",
  "Tidak Aktif",
  "Calon",
  "Keluar",
];

const UKURAN_HALAMAN = 20;

export default function DaftarAnggotaPage() {
  const session = usePengurusSession();
  const idKoperasi = session.koperasiAktif?.id_koperasi ?? null;

  const [data, setData] = useState<AnggotaRingkas[]>([]);
  const [meta, setMeta] = useState<MetaPagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [galat, setGalat] = useState<string | null>(null);

  /** Filter yang sedang aktif. `q` di-debounce sebelum dipakai. */
  const [cari, setCari] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<StatusKeanggotaan | "Semua">("Semua");
  const [idJenis, setIdJenis] = useState<number | undefined>(undefined);
  const [halaman, setHalaman] = useState(1);
  /** Naikkan nilainya untuk memicu muat ulang dari tombol. */
  const [reloadKey, setReloadKey] = useState(0);
  /** Dialog "Tambah Anggota dari Pengelola". */
  const [dialogTambah, setDialogTambah] = useState(false);

  const [opsiJenis, setOpsiJenis] = useState<OpsiJenisAnggota[]>([]);

  /* Debounce kotak pencarian 300 ms. */
  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(cari.trim());
      setHalaman(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [cari]);

  /* Opsi jenis anggota — sekali per koperasi. */
  useEffect(() => {
    if (session.loading || idKoperasi === null) return;

    let batal = false;

    void (async () => {
      const token = localStorage.getItem("access_token");
      if (!token) return;

      const jenis = await fetchOpsiJenisAnggota(token, idKoperasi);
      if (batal || !jenis.success) return;

      setOpsiJenis(jenis.data ?? []);
    })();

    return () => {
      batal = true;
    };
  }, [session.loading, idKoperasi]);

  /* Daftar anggota. */
  useEffect(() => {
    if (session.loading || idKoperasi === null) return;

    let batal = false;

    void (async () => {
      const token = localStorage.getItem("access_token");
      if (!token) return;

      const filter: FilterAnggota = {
        q,
        status,
        id_jenis_anggota: idJenis,
        page: halaman,
        limit: UKURAN_HALAMAN,
      };

      const hasil = await fetchDaftarAnggota(token, idKoperasi, filter);
      if (batal) return;

      setGalat(null);

      if (!hasil.success) {
        setGalat(hasil.error.message);
        setData([]);
        setMeta(null);
        setLoading(false);
        return;
      }

      setData(hasil.data ?? []);
      setMeta(hasil.meta ?? null);
      setLoading(false);
    })();

    return () => {
      batal = true;
    };
  }, [session.loading, idKoperasi, q, status, idJenis, halaman, reloadKey]);

  /** Muat ulang dari aksi pengguna (menampilkan spinner). */
  const muatUlang = () => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  };

  const gantiFilterStatus = (opsi: StatusKeanggotaan | "Semua") => {
    if (opsi === status) return;
    setLoading(true);
    setStatus(opsi);
    setHalaman(1);
  };

  const gantiFilterJenis = (nilai: string) => {
    setLoading(true);
    setIdJenis(nilai === "" ? undefined : Number(nilai));
    setHalaman(1);
  };

  const pindahHalaman = (tujuan: number) => {
    setLoading(true);
    setHalaman(tujuan);
  };

  /* ---------------- Render ---------------- */

  if (session.loading) {
    return <FullPageSpinner />;
  }

  if (!session.koperasiAktif || idKoperasi === null) {
    return (
      <PengurusShell
        session={session}
        activeId="anggota"
        title="Buku Anggota"
      >
        <BukanPengurusCard
          judul="Tidak Ada Koperasi yang Dikelola"
          deskripsi="Buku anggota hanya tersedia bagi pengurus dengan jabatan aktif pada suatu koperasi."
          tautanLabel="Kembali ke Ringkasan Pengurus"
          tautanHref="/dashboard/pengurus"
        />
      </PengurusShell>
    );
  }

  const total = meta?.total ?? data.length;
  const totalHalaman = meta ? Math.max(1, Math.ceil(meta.total / meta.limit)) : 1;
  const adaFilter = q !== "" || status !== "Semua" || idJenis !== undefined;

  return (
    <PengurusShell
      session={session}
      activeId="anggota"
      title="Buku Anggota"
      subtitle={session.koperasiAktif.koperasi.nama_koperasi}
      topbarBadge={`${total} anggota`}
    >
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setDialogTambah(true)}
          className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800"
        >
          Tambah Anggota
        </button>
      </div>

      {dialogTambah && (
        <DialogJadikanAnggota
          idKoperasi={idKoperasi}
          orang={null}
          onTutup={() => setDialogTambah(false)}
          onBerhasil={() => {
            setDialogTambah(false);
            setLoading(true);
            setReloadKey((k) => k + 1);
          }}
        />
      )}

      {/* Kontrol filter */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1 min-w-0">
            <label
              htmlFor="cari-anggota"
              className="block text-[11px] font-medium text-slate-600 mb-1"
            >
              Cari anggota
            </label>
            <input
              id="cari-anggota"
              type="search"
              value={cari}
              onChange={(e) => setCari(e.target.value)}
              placeholder="Nama, nomor anggota, atau NIK"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:ring-2 focus:ring-slate-200"
            />
          </div>

          <div className="sm:w-52">
            <label
              htmlFor="filter-jenis"
              className="block text-[11px] font-medium text-slate-600 mb-1"
            >
              Jenis anggota
            </label>
            <select
              id="filter-jenis"
              value={idJenis === undefined ? "" : String(idJenis)}
              onChange={(e) => gantiFilterJenis(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:ring-2 focus:ring-slate-200"
            >
              <option value="">Semua jenis</option>
              {opsiJenis.map((o) => (
                <option key={o.id_jenis_anggota} value={o.id_jenis_anggota}>
                  {o.nama_jenis}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={muatUlang}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
            >
              Muat ulang
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
          <span className="mr-1 text-[11px] font-medium uppercase tracking-wider text-slate-400">
            Status
          </span>
          {FILTER_STATUS.map((opsi) => {
            const aktif = status === opsi;
            return (
              <button
                key={opsi}
                type="button"
                onClick={() => gantiFilterStatus(opsi)}
                className={`rounded-lg border px-3 py-1.5 text-[11px] font-medium transition ${
                  aktif
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {opsi}
              </button>
            );
          })}
          {adaFilter && (
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setCari("");
                setStatus("Semua");
                setIdJenis(undefined);
                setHalaman(1);
              }}
              className="ml-auto rounded-lg px-2 py-1.5 text-[11px] font-medium text-slate-500 hover:text-slate-900"
            >
              Reset filter
            </button>
          )}
        </div>
      </section>

      {galat && <AlertBox tone="error">{galat}</AlertBox>}

      {loading ? (
        <InlineSpinner label="Memuat daftar anggota..." />
      ) : data.length === 0 ? (
        <section className="rounded-xl border border-slate-200 bg-white p-10 shadow-xs flex flex-col items-center text-center">
          <div className="h-12 w-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 text-lg">
            —
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-900">
            {adaFilter ? "Tidak Ada Anggota yang Cocok" : "Buku Anggota Masih Kosong"}
          </h2>
          <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-500">
            {adaFilter
              ? "Coba ubah kata kunci pencarian atau filter status/jenis anggota."
              : "Belum ada anggota terdaftar di koperasi ini. Anggota terbentuk otomatis saat pendaftaran disetujui."}
          </p>
          {adaFilter ? (
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setCari("");
                setStatus("Semua");
                setIdJenis(undefined);
                setHalaman(1);
              }}
              className="mt-6 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800 transition"
            >
              Reset filter
            </button>
          ) : (
            <Link
              href="/dashboard/pengurus/pendaftaran"
              className="mt-6 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800 transition"
            >
              Lihat Pendaftaran Masuk
            </Link>
          )}
        </section>
      ) : (
        <>
          <section className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Daftar Anggota
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Klik Detail untuk melihat data lengkap dan mengubah keanggotaan
                </p>
              </div>
              <span className="hidden sm:inline rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-mono text-slate-600">
                {total} entri
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/60">
                    {[
                      "No. Anggota",
                      "Nama",
                      "Jenis",
                      "Status",
                      "Tanggal Masuk",
                      "",
                    ].map((judul) => (
                      <th
                        key={judul}
                        className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap"
                      >
                        {judul}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.map((item) => (
                    <tr
                      key={item.id_anggota}
                      className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60 transition"
                    >
                      <td className="px-6 py-4 text-xs font-mono text-slate-600 whitespace-nowrap">
                        {item.no_anggota}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-xs font-medium text-slate-900">
                            {item.nama}
                          </p>
                          {item.status_pengurus === true && (
                            <PengurusBadge
                              jabatan={(item.jabatan_aktif ?? []).map(
                                (j) => j.nama_jabatan,
                              )}
                            />
                          )}
                        </div>
                        <p className="text-[11px] font-mono text-slate-500">
                          {item.nik ?? "—"}
                        </p>
                      </td>
                      <td className="px-6 py-4 text-xs text-slate-600 whitespace-nowrap">
                        {item.nama_jenis}
                      </td>
                      <td className="px-6 py-4">
                        <KeanggotaanBadge status={item.status_keanggotaan} />
                      </td>
                      <td className="px-6 py-4 text-xs text-slate-600 whitespace-nowrap">
                        {formatTanggal(item.tanggal_masuk)}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <Link
                            href={`/dashboard/pengurus/anggota/${item.id_anggota}`}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 transition"
                          >
                            Detail
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Pagination */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="text-[11px] text-slate-500">
              {meta
                ? `Menampilkan ${(meta.page - 1) * meta.limit + 1}–${Math.min(
                    meta.page * meta.limit,
                    meta.total,
                  )} dari ${meta.total} anggota`
                : `${data.length} anggota ditampilkan`}
            </p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => pindahHalaman(halaman - 1)}
                disabled={!meta || halaman <= 1}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Sebelumnya
              </button>
              <span className="text-[11px] font-mono text-slate-500">
                {meta ? `${meta.page} / ${totalHalaman}` : "—"}
              </span>
              <button
                type="button"
                onClick={() => pindahHalaman(halaman + 1)}
                disabled={!meta || halaman >= totalHalaman}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Berikutnya
              </button>
            </div>
          </div>
        </>
      )}
    </PengurusShell>
  );
}
