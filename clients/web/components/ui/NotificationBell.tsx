"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { IconBell } from "./icons";
import {
  fetchJumlahNotifikasi,
  fetchNotifikasi,
  tandaiNotifikasiDibaca,
  tandaiSemuaNotifikasiDibaca,
} from "@/lib/notifikasi";
import type { NotifikasiItem } from "@/types/notifikasi";

/**
 * Panel notifikasi in-app pada topbar.
 *
 * Sumber data: `GET /me/notifikasi` dan `GET /me/notifikasi/jumlah`
 * (Assumption A3 pada spec integrasi). Notifikasi RAT yang dibuat consumer
 * outbox langsung muncul di sini tanpa refresh halaman; jumlah belum dibaca
 * dipolling ringan setiap 30 detik.
 *
 * Bila sesi tidak tersedia (belum login) komponen tidak menampilkan apa pun,
 * sehingga tidak pernah menjadi jalur data palsu.
 */
const INTERVAL_POLL_MS = 30_000;
const BATAS_PANEL = 8;

interface NotificationBellProps {
  /** Batasi hitungan/daftar ke koperasi aktif; tanpa ini lintas koperasi. */
  idKoperasi?: number | null;
}

function labelWaktu(iso: string): string {
  const waktu = new Date(iso);
  if (Number.isNaN(waktu.getTime())) return "";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(waktu);
}

export function NotificationBell({ idKoperasi }: NotificationBellProps) {
  const [terbuka, setTerbuka] = useState(false);
  const [jumlah, setJumlah] = useState(0);
  const [daftar, setDaftar] = useState<NotifikasiItem[]>([]);
  const [memuat, setMemuat] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const wadah = useRef<HTMLDivElement>(null);

  const token =
    typeof window === "undefined"
      ? null
      : localStorage.getItem("access_token");

  const muatJumlah = useCallback(async () => {
    if (!token) return;
    const hasil = await fetchJumlahNotifikasi(token, idKoperasi);
    if (hasil.success && hasil.data) setJumlah(hasil.data.belum_dibaca ?? 0);
  }, [token, idKoperasi]);

  const muatDaftar = useCallback(async () => {
    if (!token) return;
    setMemuat(true);
    const hasil = await fetchNotifikasi(token, {
      idKoperasi,
      limit: BATAS_PANEL,
    });
    if (hasil.success) {
      setDaftar(hasil.data ?? []);
      setGalat(null);
    } else {
      setGalat(hasil.error?.message ?? "Gagal memuat notifikasi.");
    }
    setMemuat(false);
  }, [token, idKoperasi]);

  useEffect(() => {
    if (!token) return;
    // Polling ringan: setState hanya terjadi di callback timer / promise,
    // sehingga tidak memicu render berantai saat mount.
    const jalankan = () => void muatJumlah();
    const timer = setInterval(jalankan, INTERVAL_POLL_MS);
    void Promise.resolve().then(jalankan);
    return () => clearInterval(timer);
  }, [muatJumlah, token]);

  useEffect(() => {
    if (!terbuka) return;

    void Promise.resolve().then(() => muatDaftar());

    const tutupKlikLuar = (e: MouseEvent) => {
      if (wadah.current && !wadah.current.contains(e.target as Node)) {
        setTerbuka(false);
      }
    };
    const tutupEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTerbuka(false);
    };

    document.addEventListener("mousedown", tutupKlikLuar);
    document.addEventListener("keydown", tutupEscape);
    return () => {
      document.removeEventListener("mousedown", tutupKlikLuar);
      document.removeEventListener("keydown", tutupEscape);
    };
  }, [terbuka, muatDaftar]);

  if (!token) return null;

  async function tandaiSatu(item: NotifikasiItem) {
    if (!token || item.dibaca_pada) return;
    setSibuk(true);
    const hasil = await tandaiNotifikasiDibaca(token, item.id_notifikasi);
    setSibuk(false);
    if (!hasil.success) {
      setGalat(hasil.error?.message ?? "Gagal menandai notifikasi.");
      return;
    }
    setDaftar((lama) =>
      lama.map((n) =>
        n.id_notifikasi === item.id_notifikasi
          ? { ...n, dibaca_pada: new Date().toISOString() }
          : n,
      ),
    );
    await muatJumlah();
  }

  async function tandaiSemua() {
    if (!token) return;
    setSibuk(true);
    const hasil = await tandaiSemuaNotifikasiDibaca(token, idKoperasi);
    setSibuk(false);
    if (!hasil.success) {
      setGalat(hasil.error?.message ?? "Gagal menandai semua notifikasi.");
      return;
    }
    const sekarang = new Date().toISOString();
    setDaftar((lama) =>
      lama.map((n) => (n.dibaca_pada ? n : { ...n, dibaca_pada: sekarang })),
    );
    setJumlah(0);
  }

  const labelAkses =
    jumlah > 0 ? `Notifikasi, ${jumlah} belum dibaca` : "Notifikasi";

  return (
    <div ref={wadah} className="relative">
      <button
        type="button"
        aria-label={labelAkses}
        title="Notifikasi"
        aria-haspopup="dialog"
        aria-expanded={terbuka}
        onClick={() => setTerbuka((prev) => !prev)}
        className="relative flex h-9 w-9 items-center justify-center rounded-full border border-slate-200/80 bg-[#F8FAFC] text-slate-500 hover:bg-slate-100 hover:text-[#0B1120] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1120]"
      >
        <IconBell className="h-4 w-4" />
        {jumlah > 0 && (
          <span
            aria-hidden="true"
            className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#B91C1C] px-1 text-[10px] font-bold leading-none text-white"
          >
            {jumlah > 99 ? "99+" : jumlah}
          </span>
        )}
      </button>

      {terbuka && (
        <div
          role="dialog"
          aria-label="Daftar notifikasi"
          className="absolute right-0 top-full z-30 mt-2 w-[min(22rem,calc(100vw-2.5rem))] overflow-hidden rounded-[14px] border border-slate-200 bg-white shadow-[0_18px_44px_-20px_rgba(15,23,42,0.35)]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
            <p className="text-[13px] font-bold text-[#0B1120]">Notifikasi</p>
            <button
              type="button"
              onClick={() => void tandaiSemua()}
              disabled={sibuk || jumlah === 0}
              className="rounded-[8px] px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              Tandai semua dibaca
            </button>
          </div>

          {galat && (
            <p role="alert" className="border-b border-amber-100 bg-amber-50 px-4 py-2.5 text-[11px] text-amber-900">
              {galat}
            </p>
          )}

          <div className="max-h-[22rem] overflow-y-auto">
            {memuat && daftar.length === 0 && (
              <p className="px-4 py-6 text-center text-[12px] text-slate-500">
                Memuat notifikasi...
              </p>
            )}

            {!memuat && daftar.length === 0 && !galat && (
              <p className="px-4 py-6 text-center text-[12px] text-slate-500">
                Belum ada notifikasi.
              </p>
            )}

            <ul className="divide-y divide-slate-100">
              {daftar.map((item) => {
                const belumDibaca = !item.dibaca_pada;
                return (
                  <li key={item.id_notifikasi}>
                    <button
                      type="button"
                      onClick={() => void tandaiSatu(item)}
                      className={`flex w-full flex-col gap-0.5 px-4 py-3 text-left transition-colors hover:bg-slate-50 cursor-pointer ${
                        belumDibaca ? "bg-sky-50/50" : "bg-white"
                      }`}
                    >
                      <span className="flex items-start gap-2">
                        {belumDibaca && (
                          <span
                            aria-hidden="true"
                            className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-500"
                          />
                        )}
                        <span className="min-w-0">
                          <span className="block text-[12px] font-semibold text-[#0B1120]">
                            {item.judul}
                          </span>
                          <span className="mt-0.5 block text-[11px] leading-relaxed text-slate-600">
                            {item.pesan}
                          </span>
                          <span className="mt-1 block text-[10px] text-slate-400">
                            {labelWaktu(item.created_at)}
                          </span>
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
