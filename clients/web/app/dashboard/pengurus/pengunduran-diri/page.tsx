"use client";

import PengurusShell from "../_components/PengurusShell";
import {
  BukanPengurusCard,
  FullPageSpinner,
} from "../_components/PengurusStates";
import PengunduranDiriPengurusView from "../_components/PengunduranDiriPengurusView";
import { usePengurusSession } from "../_hooks/usePengurusSession";

export default function PengunduranDiriPengurusPage() {
  const session = usePengurusSession();

  if (session.loading) {
    return <FullPageSpinner />;
  }

  if (!session.koperasiAktif) {
    return (
      <PengurusShell
        session={session}
        activeId="pengunduran-diri"
        title="Pengunduran Diri Anggota"
      >
        <BukanPengurusCard
          judul="Akses Khusus Pengurus Koperasi"
          deskripsi="Halaman pemrosesan pengunduran diri anggota hanya dapat diakses oleh pengurus aktif koperasi."
          tautanLabel="Kembali ke Ringkasan"
          tautanHref="/dashboard"
        />
      </PengurusShell>
    );
  }

  return (
    <PengurusShell
      session={session}
      activeId="pengunduran-diri"
      title="Pemrosesan Pengunduran Diri Anggota"
      subtitle="Tinjau berkas permohonan, periksa kewajiban dan jabatan aktif, susun Berita Acara Penyelesaian, serta lakukan pencairan simpanan (Flow 26)."
    >
      <PengunduranDiriPengurusView />
    </PengurusShell>
  );
}
