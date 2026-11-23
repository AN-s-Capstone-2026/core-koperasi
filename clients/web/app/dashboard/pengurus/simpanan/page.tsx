"use client";

import { SimpananTagihanWorkspace } from "../../_components/workspace/SimpananTagihanWorkspace";
import { usePengurusSession } from "../_hooks/usePengurusSession";
import SimpananPageShell from "./_components/SimpananPageShell";

export default function PengurusSimpananPage() {
  const session = usePengurusSession();
  const idKoperasi = session.koperasiAktif?.id_koperasi ?? null;

  return (
    <SimpananPageShell
      session={session}
      title="Simpanan & Tagihan"
      deskripsi="Ringkasan tunggakan, daftar tagihan anggota, dan matriks buku arisan"
    >
      <div className="pt-6">
        <SimpananTagihanWorkspace idKoperasi={idKoperasi} />
      </div>
    </SimpananPageShell>
  );
}
