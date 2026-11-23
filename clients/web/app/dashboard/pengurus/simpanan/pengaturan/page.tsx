"use client";

import { SimpananPengaturanWorkspace } from "../../../_components/workspace/SimpananPengaturanWorkspace";
import { usePengurusSession } from "../../_hooks/usePengurusSession";
import SimpananPageShell from "../_components/SimpananPageShell";

export default function PengurusPengaturanSimpananPage() {
  const session = usePengurusSession();
  const idKoperasi = session.koperasiAktif?.id_koperasi ?? null;

  return (
    <SimpananPageShell
      session={session}
      title="Simpanan & Tagihan"
      deskripsi="Atur nominal pokok/wajib, riwayat konfigurasi, dan override periode"
    >
      <div className="pt-6">
        <SimpananPengaturanWorkspace idKoperasi={idKoperasi} />
      </div>
    </SimpananPageShell>
  );
}
