"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  formatNominalRingkas,
  labelPeriode,
} from "@/lib/simpanan";
import {
  LABEL_ALASAN,
  kelompokkanPerTahun,
  pilihSemuaTunggakan,
  totalTerpilih,
  type BulanPilihan,
} from "@/lib/simpanan/periode";
import { formatRupiah } from "@/lib/tagihan-simpanan";
import type { StatusTagihan } from "@/types/simpanan";

/**
 * Pemilih periode simpanan wajib (T11) dengan interaksi hold & drag (T12).
 *
 * Semua interaksi punya jalur keyboard yang setara:
 * - `Space`/`Enter` menyalakan atau mematikan satu bulan,
 * - `Shift+klik` dan `Shift+Arrow` memilih rentang dari jangkar terakhir,
 * - `Arrow` memindahkan fokus satu sel, `Home`/`End` ke ujung tahun.
 *
 * Pointer drag hanya menulis state saat tombol dilepas (`pointerup`), sehingga
 * `Esc` di tengah drag membatalkan tanpa mengubah pilihan. Pratinjau rentang
 * digambar dari state drag tanpa menyentuh `terpilih`.
 *
 * Sel yang tidak bisa dipilih tetap fokusable agar alasannya terbaca pembaca
 * layar: `aria-disabled` + `title` + `aria-label` memuat alasan lengkap.
 */

const NAMA_BULAN_SINGKAT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

const TITIK_STATUS: Record<StatusTagihan, string> = {
  "Jatuh Tempo": "bg-red-500",
  "Dibayar Sebagian": "bg-blue-500",
  "Belum Dibayar": "bg-amber-500",
  Lunas: "bg-emerald-500",
};

type ModeRentang = "pilih" | "hapus";

interface PemilihPeriodeProps {
  bulan: BulanPilihan[];
  terpilih: Record<string, number>;
  modeSesuaikan: boolean;
  onUbahTerpilih: (terpilih: Record<string, number>) => void;
  onUbahMode: (aktif: boolean) => void;
  disabled?: boolean;
}

/** Nominal awal saat sebuah bulan dipilih: sisa penuh, atau nominal periodenya. */
const nominalAwal = (bulan: BulanPilihan): number =>
  bulan.sisa > 0 ? bulan.sisa : bulan.nominal;

/** Terapkan rentang inklusif tanpa menyentuh bulan yang tidak dapat dipilih. */
function terapkanRentang(
  terpilih: Record<string, number>,
  bulan: readonly BulanPilihan[],
  dari: string,
  sampai: string,
  mode: ModeRentang,
): Record<string, number> {
  const peta = new Map(bulan.map((item) => [item.periode, item]));
  const awal = dari <= sampai ? dari : sampai;
  const akhir = dari <= sampai ? sampai : dari;

  const hasil = { ...terpilih };

  for (const item of bulan) {
    if (item.periode < awal || item.periode > akhir) continue;
    if (!item.dapatDipilih) continue;
    // Jaga-jaga bila daftar tidak urut: lewati periode di luar peta.
    if (!peta.has(item.periode)) continue;
    if (mode === "hapus") delete hasil[item.periode];
    else if (hasil[item.periode] === undefined) {
      hasil[item.periode] = nominalAwal(item);
    }
  }

  return hasil;
}

export default function PemilihPeriode({
  bulan,
  terpilih,
  modeSesuaikan,
  onUbahTerpilih,
  onUbahMode,
  disabled = false,
}: PemilihPeriodeProps) {
  const [detailTerbuka, setDetailTerbuka] = useState(false);
  const [fokus, setFokus] = useState<string | null>(null);
  const [drag, setDrag] = useState<{
    anchor: string;
    akhir: string;
    mode: ModeRentang;
  } | null>(null);
  /** Jangkar untuk `Shift+klik` dan `Shift+Arrow`. */
  const jangkarRef = useRef<string | null>(null);

  const selRef = useRef(new Map<string, HTMLDivElement>());

  const grup = useMemo(() => kelompokkanPerTahun(bulan), [bulan]);

  const petaTampil = useMemo(() => {
    if (!drag) return terpilih;
    return terapkanRentang(
      terpilih,
      bulan,
      drag.anchor,
      drag.akhir,
      drag.mode,
    );
  }, [drag, terpilih, bulan]);

  const total = totalTerpilih(petaTampil);
  const jumlah = Object.keys(petaTampil).length;

  /** Periode pertama yang dapat dipilih, untuk titik masuk Tab. */
  const awalFokusable = useMemo(
    () => bulan.find((item) => item.dapatDipilih)?.periode ?? bulan[0]?.periode,
    [bulan],
  );

  const fokusPeriode = fokus ?? awalFokusable ?? null;

  const fokusKe = useCallback((periode: string) => {
    setFokus(periode);
    selRef.current.get(periode)?.focus();
  }, []);

  const toggle = useCallback(
    (item: BulanPilihan) => {
      if (disabled || !item.dapatDipilih) return;

      const hasil = { ...terpilih };
      if (hasil[item.periode] === undefined) {
        hasil[item.periode] = nominalAwal(item);
      } else {
        delete hasil[item.periode];
      }

      jangkarRef.current = item.periode;
      onUbahTerpilih(hasil);
    },
    [disabled, onUbahTerpilih, terpilih],
  );

  const perluas = useCallback(
    (item: BulanPilihan, mode: ModeRentang) => {
      const jangkar = jangkarRef.current ?? item.periode;
      onUbahTerpilih(terapkanRentang(terpilih, bulan, jangkar, item.periode, mode));
      jangkarRef.current = jangkar;
    },
    [bulan, onUbahTerpilih, terpilih],
  );

  /** Commit drag saat tombol pointer dilepas; `Esc` membatalkan. */
  useEffect(() => {
    if (!drag) return;

    const selesai = () => {
      onUbahTerpilih(
        terapkanRentang(terpilih, bulan, drag.anchor, drag.akhir, drag.mode),
      );
      jangkarRef.current = drag.anchor;
      setDrag(null);
    };

    const batalkan = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrag(null);
    };

    window.addEventListener("pointerup", selesai);
    window.addEventListener("pointercancel", selesai);
    window.addEventListener("keydown", batalkan);

    return () => {
      window.removeEventListener("pointerup", selesai);
      window.removeEventListener("pointercancel", selesai);
      window.removeEventListener("keydown", batalkan);
    };
  }, [drag, terpilih, bulan, onUbahTerpilih]);

  /** Pindah fokus di dalam grid; `Shift` sekaligus memperluas pilihan. */
  const pindah = (item: BulanPilihan, langkah: number, perluasRentang: boolean) => {
    const indeks = bulan.findIndex((baris) => baris.periode === item.periode);
    const tujuan = bulan[Math.min(bulan.length - 1, Math.max(0, indeks + langkah))];
    if (!tujuan) return;

    if (perluasRentang && tujuan.dapatDipilih) {
      perluas(tujuan, "pilih");
    }

    fokusKe(tujuan.periode);
  };

  if (bulan.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-slate-200 px-3 py-6 text-center text-xs text-slate-500">
        Belum ada periode yang dapat dipilih untuk anggota ini.
      </p>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div>
          <h3 className="text-xs font-semibold text-slate-900">Periode tagihan</h3>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Klik satu bulan, tahan lalu geser untuk rentang. Bisa juga{" "}
            <kbd className="rounded border border-slate-200 px-1 font-sans">
              Shift
            </kbd>
            +klik atau{" "}
            <kbd className="rounded border border-slate-200 px-1 font-sans">
              Shift
            </kbd>
            +panah.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setDetailTerbuka((nilai) => !nilai)}
            aria-expanded={detailTerbuka}
            className="rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-slate-800"
          >
            {detailTerbuka ? "Tutup alokasi" : "Ubah alokasi"}
          </button>
          {detailTerbuka && <>
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              onUbahTerpilih(pilihSemuaTunggakan(bulan));
              jangkarRef.current = null;
            }}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Pilih semua tunggakan
          </button>
          <button
            type="button"
            disabled={disabled || jumlah === 0}
            onClick={() => {
              onUbahTerpilih({});
              jangkarRef.current = null;
            }}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Kosongkan
          </button>
          </>}
        </div>
      </div>

      {!detailTerbuka && (
        <div className="flex items-center justify-between gap-4 px-4 py-4">
          <div><p className="text-[11px] text-slate-500">Alokasi saat ini</p><p className="mt-1 text-xs font-medium text-slate-900">{jumlah > 0 ? `${jumlah} bulan, diprioritaskan dari tagihan tertua` : "Belum ada periode dipilih"}</p></div>
          <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-900">{formatRupiah(total)}</span>
        </div>
      )}

      {detailTerbuka && <>
      <div className="overflow-x-auto">
        <div
          role="grid"
          aria-label="Periode simpanan wajib"
          aria-readonly={disabled}
          className="min-w-[820px] select-none px-4 pt-3"
        >
          <div role="row" className="grid grid-cols-[64px_repeat(12,minmax(56px,1fr))] gap-1">
            <div role="columnheader" className="pb-1 text-[10px] font-medium text-slate-400">
              Tahun
            </div>
            {NAMA_BULAN_SINGKAT.map((nama) => (
              <div
                key={nama}
                role="columnheader"
                className="pb-1 text-center text-[10px] font-medium uppercase tracking-wide text-slate-400"
              >
                {nama}
              </div>
            ))}
          </div>

          {grup.map(({ tahun, bulan: daftar }) => (
            <div
              key={tahun}
              role="row"
              className="grid grid-cols-[64px_repeat(12,minmax(56px,1fr))] gap-1 pb-1"
            >
              <div
                role="rowheader"
                className="flex items-center font-mono text-[11px] font-medium text-slate-600"
              >
                {tahun}
              </div>

              {daftar.map((item) => {
                const dipilih = petaTampil[item.periode] !== undefined;
                const pratinjau =
                  drag !== null &&
                  item.periode >= (drag.anchor <= drag.akhir ? drag.anchor : drag.akhir) &&
                  item.periode <= (drag.anchor <= drag.akhir ? drag.akhir : drag.anchor);
                const nilai = petaTampil[item.periode];

                const keterangan = item.dapatDipilih
                  ? `${labelPeriode(item.periode)} · ${
                      item.sudahAdaTagihan
                        ? `sisa ${formatRupiah(item.sisa)}`
                        : `nominal ${formatRupiah(item.nominal)} (belum ditagihkan)`
                    }`
                  : `${labelPeriode(item.periode)} · ${
                      item.alasan ? LABEL_ALASAN[item.alasan] : "tidak dapat dipilih"
                    }`;

                const kelas = !item.dapatDipilih
                  ? item.alasan === "lunas"
                    ? "border-emerald-200 bg-emerald-50/70 text-emerald-700"
                    : "border-dashed border-slate-200 bg-slate-50/70 text-slate-400"
                  : dipilih
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50";

                return (
                  <div
                    key={item.periode}
                    ref={(node) => {
                      if (node) selRef.current.set(item.periode, node);
                      else selRef.current.delete(item.periode);
                    }}
                    role="gridcell"
                    aria-selected={dipilih}
                    aria-disabled={!item.dapatDipilih}
                    aria-label={keterangan}
                    tabIndex={fokusPeriode === item.periode ? 0 : -1}
                    title={keterangan}
                    onFocus={() => {
                      setFokus(item.periode);
                      if (!drag) jangkarRef.current = item.periode;
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "ArrowRight") {
                        event.preventDefault();
                        pindah(item, 1, event.shiftKey);
                      } else if (event.key === "ArrowLeft") {
                        event.preventDefault();
                        pindah(item, -1, event.shiftKey);
                      } else if (event.key === "ArrowDown") {
                        event.preventDefault();
                        pindah(item, 12, event.shiftKey);
                      } else if (event.key === "ArrowUp") {
                        event.preventDefault();
                        pindah(item, -12, event.shiftKey);
                      } else if (event.key === "Home") {
                        event.preventDefault();
                        pindah(item, -((bulan.indexOf(item) % 12) || 0), event.shiftKey);
                      } else if (event.key === "End") {
                        event.preventDefault();
                        pindah(item, 11 - (bulan.indexOf(item) % 12), event.shiftKey);
                      } else if (event.key === " " || event.key === "Enter") {
                        event.preventDefault();
                        toggle(item);
                      }
                    }}
                    onPointerDown={(event) => {
                      if (disabled || !item.dapatDipilih || event.button !== 0) return;
                      if ((event.target as HTMLElement).closest("input")) return;

                      // Cegah seleksi teks saat menggeser; fokus dipasang manual
                      // agar cincin fokus tetap terlihat dan Shift+Arrow bekerja.
                      event.preventDefault();
                      fokusKe(item.periode);

                      const mode: ModeRentang = dipilih ? "hapus" : "pilih";
                      const jangkar = event.shiftKey
                        ? (jangkarRef.current ?? item.periode)
                        : item.periode;

                      jangkarRef.current = jangkar;
                      setDrag({ anchor: jangkar, akhir: item.periode, mode });
                    }}
                    onPointerEnter={() => {
                      if (!drag || !item.dapatDipilih) return;
                      setDrag((sebelum) =>
                        sebelum ? { ...sebelum, akhir: item.periode } : sebelum,
                      );
                    }}
                    onClick={(event) => {
                      // Klik pointer sudah ditangani `pointerdown`+`pointerup`
                      // (satu sel = rentang satu bulan). Jalur ini hanya untuk
                      // aktivasi keyboard, yang menghasilkan `detail === 0`.
                      if (event.detail !== 0) return;
                      if ((event.target as HTMLElement).closest("input")) return;
                      if (event.shiftKey) {
                        perluas(item, dipilih ? "hapus" : "pilih");
                      } else {
                        toggle(item);
                      }
                    }}
                    className={`flex h-11 cursor-pointer flex-col items-center justify-center rounded-md border px-1 text-[10px] font-medium tabular-nums outline-none transition focus-visible:ring-2 focus-visible:ring-slate-400 ${
                      pratinjau && drag?.mode === "hapus" ? "ring-2 ring-red-300" : ""
                    } ${kelas} ${!item.dapatDipilih ? "cursor-default" : ""}`}
                  >
                    {modeSesuaikan && dipilih && item.dapatDipilih ? (
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={item.sisa > 0 ? item.sisa : item.nominal}
                        value={nilai ?? ""}
                        aria-label={`Nominal ${labelPeriode(item.periode)}`}
                        onClick={(event) => event.stopPropagation()}
                        onPointerDown={(event) => event.stopPropagation()}
                        onChange={(event) => {
                          const mentah = Number(event.target.value);
                          const maks = item.sisa > 0 ? item.sisa : item.nominal;
                          const nominal = Number.isFinite(mentah)
                            ? Math.min(maks, Math.max(0, Math.trunc(mentah)))
                            : 0;

                          const hasil = { ...terpilih };
                          if (nominal <= 0) delete hasil[item.periode];
                          else hasil[item.periode] = nominal;
                          onUbahTerpilih(hasil);
                        }}
                        className="w-full rounded border border-slate-300 bg-white px-1 py-0.5 text-center text-[10px] text-slate-900 outline-none focus:ring-1 focus:ring-slate-400"
                      />
                    ) : !item.dapatDipilih ? (
                      <span className="flex items-center gap-1">
                        {item.alasan === "lunas" ? "✓" : "—"}
                      </span>
                    ) : (
                      <>
                        <span className="flex items-center gap-1">
                          {dipilih ? formatNominalRingkas(nilai ?? 0) : formatNominalRingkas(item.sisa)}
                          {item.sudahAdaTagihan && item.status && (
                            <span
                              aria-hidden="true"
                              className={`h-1.5 w-1.5 rounded-full ${TITIK_STATUS[item.status]}`}
                            />
                          )}
                        </span>
                        {!item.sudahAdaTagihan && (
                          <span className="text-[9px] font-normal opacity-70">
                            belum ditagih
                          </span>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 px-4 py-3">
        <label className="flex items-center gap-2 text-[11px] text-slate-600">
          <input
            type="checkbox"
            checked={modeSesuaikan}
            disabled={disabled}
            onChange={(event) => {
              const aktif = event.target.checked;
              onUbahMode(aktif);
              if (!aktif) {
                // Kembali ke sisa penuh agar tidak ada nominal sebagian yang
                // tertinggal tanpa disadari.
                const hasil: Record<string, number> = {};
                for (const item of bulan) {
                  if (terpilih[item.periode] !== undefined && item.dapatDipilih) {
                    hasil[item.periode] = nominalAwal(item);
                  }
                }
                onUbahTerpilih(hasil);
              }
            }}
            className="h-3.5 w-3.5 rounded border-slate-300"
          />
          Sesuaikan nominal per bulan
        </label>

        <div className="flex items-baseline gap-3">
          <span className="text-[11px] text-slate-500">
            {jumlah} bulan dipilih
          </span>
          <span className="text-sm font-semibold tabular-nums text-slate-900">
            {formatRupiah(total)}
          </span>
        </div>
      </div>
      </>}
    </div>
  );
}
