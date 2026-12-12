"use client";

import type { ReactNode } from "react";

import PengurusShell from "../../_components/PengurusShell";
import {
  BukanPengurusCard,
  FullPageSpinner,
} from "../../_components/PengurusStates";
import type { PengurusSession } from "../../_hooks/usePengurusSession";

import SimpananTabs from "./SimpananTabs";

/**
 * Kerangka bersama tiga halaman Simpanan & Tagihan.
 *
 * Menangani tiga keadaan yang sama di semua bagian:
 * 1. sesi masih diperiksa → spinner penuh;
 * 2. tidak ada koperasi aktif → kartu "tidak ada koperasi" di dalam shell,
 *    supaya sidebar tetap terlihat dan pengguna bisa berpindah;
 * 3. normal → `PengurusShell` + tab bar + isi halaman.
 *
 * Tabs dirender di sini agar tidak bisa lupa dipasang di salah satu halaman.
 */
interface SimpananPageShellProps {
  session: PengurusSession;
  title: string;
  /** Kalimat pendek di bawah judul; nama koperasi aktif ditambahkan otomatis. */
  deskripsi: string;
  topbarBadge?: string;
  children: ReactNode;
}

export default function SimpananPageShell({
  session,
  title,
  deskripsi,
  topbarBadge,
  children,
}: SimpananPageShellProps) {
  if (session.loading) {
    return <FullPageSpinner />;
  }

  const koperasi = session.koperasiAktif;

  if (!koperasi || koperasi.id_koperasi === null) {
    return (
      <PengurusShell session={session} activeId="simpanan" title={title}>
        <BukanPengurusCard
          judul="Tidak Ada Koperasi yang Dikelola"
          deskripsi="Simpanan dan tagihan hanya tersedia bagi pengurus dengan jabatan aktif pada suatu koperasi."
          tautanLabel="Kembali ke Ringkasan Pengurus"
          tautanHref="/dashboard/pengurus"
        />
      </PengurusShell>
    );
  }

  return (
    <PengurusShell
      session={session}
      activeId="simpanan"
      title={title}
      subtitle={`${deskripsi} · ${koperasi.koperasi.nama_koperasi}`}
      topbarBadge={topbarBadge}
    >
      <SimpananTabs />
      {children}
    </PengurusShell>
  );
}
