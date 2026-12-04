"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import PengurusShell from "../_components/PengurusShell";
import {
  AlertBox,
  BukanPengurusCard,
  FullPageSpinner,
  InlineSpinner,
} from "../_components/PengurusStates";
import { usePengurusSession } from "../_hooks/usePengurusSession";
import { formatTanggal } from "../_utils/format";
import DialogJadikanAnggota from "./_components/DialogJadikanAnggota";
import DialogJadikanPengelola from "./_components/DialogJadikanPengelola";
import { fetchDaftarPengelola } from "@/lib/pengelola";
import type { MetaPagination } from "@/types/anggota";
import type { OrangTerpilih, PengelolaRingkas } from "@/types/pengelola";

const UKURAN_HALAMAN = 20;

export default function DaftarPengelolaPage() {
  const session = usePengurusSession();
  const idKoperasi = session.koperasiAktif?.id_koperasi ?? null;

  const [data, setData] = useState<PengelolaRingkas[]>([]);
  const [meta, setMeta] = useState<MetaPagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [galat, setGalat] = useState<string | null>(null);
  const [notif, setNotif] = useState<string | null>(null);

  const [cari, setCari] = useState("");
  const [q, setQ] = useState("");
  const [halaman, setHalaman] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);

  const [dialogTambah, setDialogTambah] = useState(false);
  const [jadikanAnggota, setJadikanAnggota] = useState<OrangTerpilih | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(cari.trim());
      setHalaman(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [cari]);

  useEffect(() => {
    if (session.loading || idKoperasi === null) return;
    let batal = false;

    void (async () => {
      const token = localStorage.getItem("access_token");
      if (!token) return;

      const hasil = await fetchDaftarPengelola(token, idKoperasi, {
        q,
        page: halaman,
        limit: UKURAN_HALAMAN,
      });
      if (batal) return;

      if (!hasil.success) {
        setGalat(hasil.error.message);
        setData([]);
        setMeta(null);
      } else {
        setGalat(null);
        setData(hasil.data);
        setMeta(hasil.meta ?? null);
      }
      setLoading(false);
    })();

    return () => {
      batal = true;
    };
  }, [session.loading, idKoperasi, q, halaman, reloadKey]);

  const muatUlang = () => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  };

  if (session.loading) return <FullPageSpinner />;

  if (!session.koperasiAktif || idKoperasi === null) {
    return (
      <PengurusShell session={session} activeId="pengelola" title="Pengelola">
        <BukanPengurusCard
          judul="Tidak Ada Koperasi yang Dikelola"
          deskripsi="Daftar pengelola hanya tersedia bagi pengurus dengan jabatan aktif pada suatu koperasi."
          tautanLabel="Kembali ke Ringkasan Pengurus"
          tautanHref="/dashboard/pengurus"
        />
      </PengurusShell>
    );
  }

  const total = meta?.total ?? data.length;
  const totalHalaman = meta ? Math.max(1, Math.ceil(meta.total / meta.limit)) : 1;

  return (
    <PengurusShell
      session={session}
      activeId="pengelola"
      title="Pengelola"
      subtitle={session.koperasiAktif.koperasi.nama_koperasi}
      topbarBadge={`${total} pengelola`}
    >
      {notif && <AlertBox tone="success">{notif}</AlertBox>}

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1 min-w-0">
            <label
              htmlFor="cari-pengelola"
              className="block text-[11px] font-medium text-slate-600 mb-1"
            >
              Cari pengelola
            </label>
            <input
              id="cari-pengelola"
              type="search"
              value={cari}
              onChange={(e) => setCari(e.target.value)}
              placeholder="Nama atau NIP"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:ring-2 focus:ring-slate-200"
            />
          </div>
          <button
            type="button"
            onClick={() => setDialogTambah(true)}
            className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800"
          >
            Tambah Pengelola
          </button>
        </div>
      </section>

      {loading ? (
        <InlineSpinner label="Memuat daftar pengelola..." />
      ) : galat ? (
        <AlertBox tone="error">
          <p className="font-medium">Gagal memuat daftar pengelola</p>
          <p className="mt-1">{galat}</p>
          <button
            type="button"
            onClick={muatUlang}
            className="mt-3 rounded-lg border border-red-700 bg-red-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-red-700"
          >
            Coba lagi
          </button>
        </AlertBox>
      ) : data.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
          {q ? "Tidak ada pengelola yang cocok dengan pencarian." : "Belum ada pengelola."}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-100 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Nama</th>
                <th className="px-4 py-3 font-medium">NIP</th>
                <th className="px-4 py-3 font-medium">Posisi</th>
                <th className="px-4 py-3 font-medium">Unit</th>
                <th className="px-4 py-3 font-medium">Masuk kerja</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Anggota</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.map((p) => (
                <tr key={p.id_karyawan}>
                  <td className="px-4 py-3 font-medium text-slate-900">{p.nama}</td>
                  <td className="px-4 py-3 text-slate-600">{p.nip}</td>
                  <td className="px-4 py-3 text-slate-600">{p.posisi_fungsional}</td>
                  <td className="px-4 py-3 text-slate-600">{p.nama_unit ?? "—"}</td>
                  <td className="px-4 py-3 text-slate-600">
                    {formatTanggal(p.tanggal_masuk_kerja)}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{p.status}</td>
                  <td className="px-4 py-3 text-right">
                    {typeof p.id_anggota === "number" ? (
                      <Link
                        href={`/dashboard/pengurus/anggota/${p.id_anggota}`}
                        className="font-medium text-slate-700 hover:underline"
                      >
                        Lihat anggota
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setJadikanAnggota({ id_individu: p.id_individu, nama: p.nama })
                        }
                        disabled={p.id_individu <= 0}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        Jadikan Anggota
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalHalaman > 1 && (
        <div className="flex items-center justify-between text-[11px] text-slate-500">
          <span>
            Halaman {halaman} dari {totalHalaman}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={halaman <= 1}
              onClick={() => {
                setLoading(true);
                setHalaman(halaman - 1);
              }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={halaman >= totalHalaman}
              onClick={() => {
                setLoading(true);
                setHalaman(halaman + 1);
              }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Berikutnya
            </button>
          </div>
        </div>
      )}

      {dialogTambah && (
        <DialogJadikanPengelola
          idKoperasi={idKoperasi}
          orang={null}
          onTutup={() => setDialogTambah(false)}
          onBerhasil={(p) => {
            setDialogTambah(false);
            setNotif(`${p.nama} berhasil ditambahkan sebagai pengelola.`);
            muatUlang();
          }}
        />
      )}

      {jadikanAnggota && (
        <DialogJadikanAnggota
          idKoperasi={idKoperasi}
          orang={jadikanAnggota}
          onTutup={() => setJadikanAnggota(null)}
          onBerhasil={(a) => {
            setJadikanAnggota(null);
            setNotif(`${a.individu.nama_depan} berhasil ditambahkan sebagai anggota (${a.no_anggota}).`);
            muatUlang();
          }}
        />
      )}
    </PengurusShell>
  );
}
