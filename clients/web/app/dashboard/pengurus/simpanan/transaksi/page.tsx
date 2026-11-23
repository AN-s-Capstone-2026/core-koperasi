"use client";

import { SimpananTransaksiWorkspace } from "../../../_components/workspace/SimpananTransaksiWorkspace";
import { usePengurusSession } from "../../_hooks/usePengurusSession";
import SimpananPageShell from "../_components/SimpananPageShell";

export default function PengurusTransaksiSimpananPage() {
  const session = usePengurusSession();
  const idKoperasi = session.koperasiAktif?.id_koperasi ?? null;

  return (
    <SimpananPageShell
      session={session}
      title="Simpanan & Tagihan"
      deskripsi="Catat setoran simpanan anggota dan telusuri riwayat transaksi"
    >
      <div className="pt-6">
        <SimpananTransaksiWorkspace idKoperasi={idKoperasi} />
      </div>
    </SimpananPageShell>
  );
}
