"use client";

import { useEffect, useMemo, useState } from "react";
import { fetchBerkasDokumenRat, fetchRatSemuaVersi } from "@/lib/rat";
import { kelompokkanVersiDokumen } from "@/lib/rat-helpers.mjs";
import type { DokumenRat, JenisDokumenRat, Rat } from "@/types/rat";

const JENIS: JenisDokumenRat[] = ["LPJ", "Rencana Anggaran", "LHP"];

/**
 * Panel dokumen RAT: menampilkan versi terbaru tiap jenis dan — untuk
 * pengurus/pengawas — seluruh riwayat versi lewat R2 `?semua_versi=true`.
 * Isi dokumen dibaca melalui R6 (`GET .../rat/:idRat/dokumen/:idDokumen`)
 * memakai token sesi.
 */
export default function RatDocuments({
  rat,
  idKoperasi,
  tampilkanSemuaVersi = false,
}: {
  rat: Rat;
  idKoperasi: number;
  /** Anggota tetap melihat versi terbaru saja; pengurus/pengawas melihat riwayat. */
  tampilkanSemuaVersi?: boolean;
}) {
  const [dibaca, setDibaca] = useState<DokumenRat | null>(null);
  const [urlBerkas, setUrlBerkas] = useState<string | null>(null);
  const [memuat, setMemuat] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [versiLengkap, setVersiLengkap] = useState<DokumenRat[] | null>(null);
  const [galatVersi, setGalatVersi] = useState<string | null>(null);

  // Muat riwayat versi hanya bila pemanggil berhak; anggota tidak memanggil
  // endpoint ini sama sekali supaya tidak bergantung pada izin tambahan.
  useEffect(() => {
    if (!tampilkanSemuaVersi) return;

    const token =
      typeof window !== "undefined"
        ? (localStorage.getItem("access_token") ?? "")
        : "";
    if (!token) return;

    let aktif = true;
    void (async () => {
      const hasil = await fetchRatSemuaVersi(token, idKoperasi, rat.id_rat);
      if (!aktif) return;
      if (hasil.success) {
        setVersiLengkap(hasil.data.dokumen);
        setGalatVersi(null);
      } else {
        setGalatVersi(hasil.error.message);
      }
    })();

    return () => {
      aktif = false;
    };
  }, [tampilkanSemuaVersi, idKoperasi, rat.id_rat]);

  // Daftar acuan: riwayat lengkap bila tersedia, jika tidak pakai payload list.
  const dokumenAcuan = versiLengkap ?? rat.dokumen;
  const perJenis = useMemo(
    () =>
      kelompokkanVersiDokumen(dokumenAcuan) as Map<
        JenisDokumenRat,
        DokumenRat[]
      >,
    [dokumenAcuan],
  );

  // Status dialog diatur oleh aksi pengguna, bukan oleh effect, supaya tidak
  // ada render berantai saat pratinjau dibuka/ditutup.
  function bukaDokumen(dokumen: DokumenRat) {
    setDibaca(dokumen);
    setMemuat(true);
    setGalat(null);
    setUrlBerkas(null);
  }

  function tutupDokumen() {
    setDibaca(null);
    setMemuat(false);
    setGalat(null);
    setUrlBerkas(null);
  }

  useEffect(() => {
    if (!dibaca) return;

    let aktif = true;

    const token =
      typeof window !== "undefined"
        ? (localStorage.getItem("access_token") ?? "")
        : "";

    void (async () => {
      if (!token) {
        if (aktif) {
          setMemuat(false);
          setGalat("Sesi tidak ditemukan. Silakan masuk kembali.");
        }
        return;
      }

      const url = await fetchBerkasDokumenRat(
        token,
        idKoperasi,
        rat.id_rat,
        dibaca.id_dokumen,
      );
      if (!aktif) {
        if (url) URL.revokeObjectURL(url);
        return;
      }
      setMemuat(false);
      if (!url) {
        setGalat("Dokumen tidak dapat diambil. Coba lagi atau hubungi pengurus.");
        return;
      }
      setUrlBerkas(url);
    })();

    return () => {
      aktif = false;
    };
  }, [dibaca, idKoperasi, rat.id_rat]);

  // Blob URL harus dilepas agar memori tidak menumpuk saat dialog ditutup.
  useEffect(() => {
    if (!urlBerkas) return;
    return () => URL.revokeObjectURL(urlBerkas);
  }, [urlBerkas]);

  return (
    <section aria-labelledby="dokumen-rat" className="space-y-3">
      <div>
        <h2 id="dokumen-rat" className="text-base font-bold text-slate-900">
          Dokumen RAT
        </h2>
        <p className="text-xs text-slate-500">
          {tampilkanSemuaVersi
            ? "Seluruh versi yang tersimpan. Versi terbaru ditandai."
            : "Versi terbaru yang tersedia untuk dibaca anggota."}
        </p>
        {galatVersi && (
          <p role="alert" className="mt-1 text-xs text-rose-700">
            Riwayat versi tidak dapat dimuat: {galatVersi}
          </p>
        )}
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {JENIS.map((jenis) => {
          const versi = perJenis.get(jenis) ?? [];
          const dokumen = versi[0] ?? null;
          return (
            <article
              key={jenis}
              className="flex flex-col justify-between rounded-[18px] border border-slate-200/80 bg-white p-5 shadow-[0_12px_28px_-22px_rgba(15,23,42,0.16)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{jenis}</h3>
                  {dokumen ? (
                    <>
                      <p className="mt-2 break-all text-xs font-medium text-slate-600">
                        {dokumen.nama_file}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Versi {dokumen.versi} ·{" "}
                        {new Date(dokumen.diunggah_pada).toLocaleDateString(
                          "id-ID",
                        )}
                      </p>
                    </>
                  ) : (
                    <p className="mt-2 text-xs text-slate-500">
                      Belum tersedia
                    </p>
                  )}
                </div>
                <span
                  className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${
                    dokumen ? "bg-emerald-500" : "bg-slate-300"
                  }`}
                  aria-hidden="true"
                />
              </div>
              {dokumen && (
                <button
                  type="button"
                  onClick={() => bukaDokumen(dokumen)}
                  className="mt-4 w-full rounded-[10px] border border-slate-200 bg-[#F4F7FF]/70 px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100"
                >
                  Baca dokumen
                </button>
              )}
              {tampilkanSemuaVersi && versi.length > 1 && (
                <div className="mt-4 border-t border-slate-100 pt-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Riwayat versi
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {versi.map((lama, index) => (
                      <li
                        key={lama.id_dokumen}
                        className="flex items-center justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => bukaDokumen(lama)}
                          className="min-w-0 flex-1 truncate text-left text-[11px] font-medium text-slate-700 underline-offset-2 hover:underline"
                          title={lama.nama_file}
                        >
                          v{lama.versi}
                          {index === 0 ? " (terbaru)" : ""} ·{" "}
                          {new Date(lama.diunggah_pada).toLocaleDateString(
                            "id-ID",
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </article>
          );
        })}
      </div>

      {dibaca && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pratinjau-dokumen"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-lg rounded-[22px] border border-slate-200/80 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Pratinjau dokumen
                </p>
                <h2
                  id="pratinjau-dokumen"
                  className="mt-1 text-lg font-bold text-slate-900"
                >
                  {dibaca.jenis}
                </h2>
              </div>
              <button
                type="button"
                onClick={tutupDokumen}
                className="rounded-[10px] border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                Tutup
              </button>
            </div>
            <div className="mt-5 rounded-[16px] border border-dashed border-slate-300 bg-[#F4F7FF]/60 p-8 text-center">
              <p className="break-all text-sm font-semibold text-slate-900">
                {dibaca.nama_file}
              </p>
              {memuat ? (
                <p className="mt-2 text-xs text-slate-500">Memuat dokumen…</p>
              ) : galat ? (
                <p role="alert" className="mt-2 text-xs text-rose-700">
                  {galat}
                </p>
              ) : (
                <a
                  href={urlBerkas ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex items-center rounded-[10px] bg-[#0B1120] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#172038]"
                >
                  Buka PDF versi {dibaca.versi}
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
