"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge, Card } from "@/components/ui";
import PengurusShell from "@/app/dashboard/pengurus/_components/PengurusShell";
import {
  FullPageSpinner,
  InlineSpinner,
} from "@/app/dashboard/pengurus/_components/PengurusStates";
import { usePengurusSession } from "@/app/dashboard/pengurus/_hooks/usePengurusSession";
import {
  fetchKonfigurasiPendaftaran,
  simpanKonfigurasiPendaftaran,
} from "@/lib/pendaftaran";
import {
  normalkanTipeFile,
  susunPayloadKonfigurasi,
  validasiKonfigurasi,
} from "@/lib/konfigurasi-pendaftaran.mjs";
import type {
  KonfigurasiPendaftaran,
  KonfigurasiStatus,
  SyaratBerkas,
} from "@/types/pendaftaran";

/** Baris syarat berkas di editor; `key` menjaga identitas React saat baris diubah. */
interface BarisSyarat extends SyaratBerkas {
  key: string;
}

let urutanBaris = 0;
function kunciBaru(): string {
  urutanBaris += 1;
  return `syarat-${urutanBaris}-${Date.now()}`;
}

function keBaris(syarat: SyaratBerkas): BarisSyarat {
  return { ...syarat, key: kunciBaru() };
}

/**
 * Konfigurasi pendaftaran anggota (docs/api 06-pengurus-endpoints.md #4/#5).
 *
 * Endpoint kontrak bersifat full replace: setiap elemen dengan `id_syarat`
 * memperbarui baris lama, tanpa `id_syarat` menambah baris, dan baris yang tidak
 * dikirim akan dihapus server. Karena itu editor ini selalu mengirim seluruh
 * daftar syarat apa adanya, bukan patch sebagian.
 */
export default function KonfigurasiPendaftaranPage() {
  const session = usePengurusSession();
  const idKoperasi = session.koperasiAktif?.id_koperasi ?? 0;

  const [status, setStatus] = useState<KonfigurasiStatus>("Open");
  const [syarat, setSyarat] = useState<BarisSyarat[]>([]);
  const [memuat, setMemuat] = useState(true);
  const [menyimpan, setMenyimpan] = useState(false);
  const [galatMuat, setGalatMuat] = useState<string | null>(null);
  const [galatSimpan, setGalatSimpan] = useState<string | null>(null);
  const [pesanSukses, setPesanSukses] = useState<string | null>(null);

  const muat = useCallback(async () => {
    if (!idKoperasi) return;
    const token = localStorage.getItem("access_token");
    if (!token) return;

    setMemuat(true);
    const hasil = await fetchKonfigurasiPendaftaran(token, idKoperasi);
    setMemuat(false);

    if (!hasil.success) {
      setGalatMuat(hasil.error.message);
      return;
    }
    setGalatMuat(null);
    setStatus(hasil.data.status);
    setSyarat(
      [...hasil.data.syarat_berkas]
        .sort((a, b) => a.urutan - b.urutan)
        .map(keBaris),
    );
  }, [idKoperasi]);

  // Muat dijalankan dari microtask, bukan langsung di badan effect, supaya
  // setState tidak terjadi pada render yang sama (menghindari cascading
  // render). Pola ini sama dengan `_hooks/usePemasok.ts`.
  useEffect(() => {
    let dibatalkan = false;
    if (session.loading || !idKoperasi) return;

    void (async () => {
      await Promise.resolve();
      if (dibatalkan) return;
      await muat();
    })();

    return () => {
      dibatalkan = true;
    };
  }, [muat, session.loading, idKoperasi]);

  function ubahBaris(key: string, ubah: Partial<BarisSyarat>) {
    setSyarat((baris) =>
      baris.map((item) => (item.key === key ? { ...item, ...ubah } : item)),
    );
  }

  function tambahBaris() {
    setSyarat((baris) => [
      ...baris,
      {
        key: kunciBaru(),
        nama_berkas: "",
        wajib: true,
        tipe_file: ["pdf"],
        max_size_kb: 2048,
        urutan: baris.length + 1,
      },
    ]);
  }

  function hapusBaris(key: string) {
    setSyarat((baris) => baris.filter((item) => item.key !== key));
  }

  function pindahBaris(key: string, arah: -1 | 1) {
    setSyarat((baris) => {
      const dari = baris.findIndex((item) => item.key === key);
      const ke = dari + arah;
      if (dari < 0 || ke < 0 || ke >= baris.length) return baris;
      const salinan = [...baris];
      const [dipindah] = salinan.splice(dari, 1);
      salinan.splice(ke, 0, dipindah);
      return salinan;
    });
  }

  /** Validasi klien mencegah 400 VALIDATION_ERROR dari server. */
  function validasi(): string | null {
    return validasiKonfigurasi({ status, syarat_berkas: syarat });
  }

  async function simpan() {
    const galat = validasi();
    if (galat) {
      setGalatSimpan(galat);
      setPesanSukses(null);
      return;
    }

    const token = localStorage.getItem("access_token");
    if (!token) {
      setGalatSimpan("Sesi tidak ditemukan. Silakan masuk kembali.");
      return;
    }

    // `urutan` dinomori ulang 1..n mengikuti posisi editor.
    const payload: KonfigurasiPendaftaran = susunPayloadKonfigurasi({
      status,
      syarat_berkas: syarat,
    });

    setMenyimpan(true);
    const hasil = await simpanKonfigurasiPendaftaran(token, idKoperasi, payload);
    setMenyimpan(false);

    if (!hasil.success) {
      setGalatSimpan(hasil.error.message);
      setPesanSukses(null);
      return;
    }
    setGalatSimpan(null);
    setPesanSukses("Konfigurasi pendaftaran tersimpan.");
    setStatus(hasil.data.status);
    setSyarat(
      [...hasil.data.syarat_berkas]
        .sort((a, b) => a.urutan - b.urutan)
        .map(keBaris),
    );
  }

  if (session.loading) return <FullPageSpinner label="Memuat sesi pengurus..." />;

  const konten = !idKoperasi ? (
    <Card className="p-6">
      <h2 className="text-base font-bold text-[#0B1120]">
        Koperasi aktif tidak tersedia
      </h2>
      <p className="mt-1.5 text-sm text-slate-600">
        Pilih koperasi dengan jabatan Pengurus aktif untuk mengatur konfigurasi
        pendaftaran.
      </p>
    </Card>
  ) : memuat ? (
    <Card className="p-6">
      <InlineSpinner label="Memuat konfigurasi pendaftaran..." />
    </Card>
  ) : galatMuat ? (
    <Card className="p-6">
      <div role="alert" className="space-y-3">
        <h2 className="text-base font-bold text-rose-800">
          Gagal memuat konfigurasi
        </h2>
        <p className="text-sm text-rose-700">{galatMuat}</p>
        <button
          type="button"
          onClick={() => void muat()}
          className="rounded-[10px] border border-rose-300 bg-white px-3.5 py-2 text-xs font-semibold text-rose-900 hover:bg-rose-50"
        >
          Coba lagi
        </button>
      </div>
    </Card>
  ) : (
    <div className="space-y-5">
      {galatSimpan && (
        <div
          role="alert"
          className="rounded-[14px] border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
        >
          {galatSimpan}
        </div>
      )}
      {pesanSukses && (
        <div
          role="status"
          className="rounded-[14px] border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800"
        >
          {pesanSukses}
        </div>
      )}

      <Card className="p-6">
        <h2 className="text-base font-bold text-[#0B1120]">
          Status pendaftaran
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Saat ditutup, calon anggota tidak dapat mengirim formulir pendaftaran
          baru.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {(["Open", "Closed"] as KonfigurasiStatus[]).map((opsi) => (
            <button
              key={opsi}
              type="button"
              onClick={() => setStatus(opsi)}
              aria-pressed={status === opsi}
              className={
                status === opsi
                  ? "inline-flex h-10 items-center rounded-[10px] bg-[#0B1120] px-4 text-xs font-semibold text-white"
                  : "inline-flex h-10 items-center rounded-[10px] border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              }
            >
              {opsi === "Open" ? "Dibuka" : "Ditutup"}
            </button>
          ))}
          <Badge variant={status === "Open" ? "success" : "neutral"}>
            {status}
          </Badge>
        </div>
      </Card>

      <Card className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#0B1120]">
              Syarat berkas
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Daftar ini menggantikan seluruh syarat sebelumnya saat disimpan.
            </p>
          </div>
          <button
            type="button"
            onClick={tambahBaris}
            className="inline-flex h-10 items-center rounded-[10px] border border-slate-200 bg-white px-4 text-xs font-semibold text-[#0B1120] hover:bg-slate-50"
          >
            Tambah syarat
          </button>
        </div>

        {syarat.length === 0 ? (
          <p className="mt-5 rounded-[14px] border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-500">
            Belum ada syarat berkas. Pendaftar dapat mengirim formulir tanpa
            unggahan.
          </p>
        ) : (
          <ul className="mt-5 space-y-4">
            {syarat.map((item, index) => (
              <li
                key={item.key}
                className="rounded-[16px] border border-slate-200/80 bg-white p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Syarat {index + 1}
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => pindahBaris(item.key, -1)}
                      disabled={index === 0}
                      aria-label={`Naikkan syarat ${index + 1}`}
                      className="rounded-[8px] border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 disabled:opacity-40"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => pindahBaris(item.key, 1)}
                      disabled={index === syarat.length - 1}
                      aria-label={`Turunkan syarat ${index + 1}`}
                      className="rounded-[8px] border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 disabled:opacity-40"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={() => hapusBaris(item.key)}
                      aria-label={`Hapus syarat ${index + 1}`}
                      className="rounded-[8px] border border-rose-200 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      Hapus
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Nama berkas
                    <input
                      type="text"
                      value={item.nama_berkas}
                      onChange={(e) =>
                        ubahBaris(item.key, { nama_berkas: e.target.value })
                      }
                      className="mt-1 w-full rounded-[10px] border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
                      placeholder="Kartu Tanda Penduduk"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-slate-700">
                    Tipe file (pisahkan dengan koma)
                    <input
                      type="text"
                      value={item.tipe_file.join(", ")}
                      onChange={(e) =>
                        ubahBaris(item.key, {
                          tipe_file: e.target.value.split(","),
                        })
                      }
                      // Saat fokus pindah, daftar ditampilkan dalam bentuk
                      // kanonik: trim, huruf kecil, tanpa titik di depan, tanpa
                      // duplikat. Ini yang benar-benar dikirim ke server.
                      onBlur={() =>
                        ubahBaris(item.key, {
                          tipe_file: normalkanTipeFile(item.tipe_file),
                        })
                      }
                      className="mt-1 w-full rounded-[10px] border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
                      placeholder="pdf, jpg"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-slate-700">
                    Ukuran maksimum (KB)
                    <input
                      type="number"
                      min={1}
                      value={item.max_size_kb}
                      onChange={(e) =>
                        ubahBaris(item.key, {
                          max_size_kb: Number(e.target.value),
                        })
                      }
                      className="mt-1 w-full rounded-[10px] border border-slate-200 px-3 py-2 text-sm font-normal text-slate-900"
                    />
                  </label>
                  <label className="mt-1 flex items-center gap-2 text-xs font-semibold text-slate-700 sm:mt-6">
                    <input
                      type="checkbox"
                      checked={item.wajib}
                      onChange={(e) =>
                        ubahBaris(item.key, { wajib: e.target.checked })
                      }
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    Wajib diunggah
                  </label>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={() => void simpan()}
            disabled={menyimpan}
            className="inline-flex h-10 items-center rounded-[10px] bg-[#0B1120] px-5 text-xs font-semibold text-white hover:bg-[#172038] disabled:opacity-60"
          >
            {menyimpan ? "Menyimpan..." : "Simpan konfigurasi"}
          </button>
        </div>
      </Card>
    </div>
  );

  return (
    <PengurusShell
      session={session}
      activeId="konfigurasi-pendaftaran"
      title="Konfigurasi Pendaftaran"
      subtitle="Atur status penerimaan anggota dan syarat berkas yang wajib diunggah calon anggota."
    >
      {konten}
    </PengurusShell>
  );
}
