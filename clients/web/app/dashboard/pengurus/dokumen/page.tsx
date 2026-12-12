"use client";

import { VerifikasiDokumenWorkspace } from "../../_components/workspace/VerifikasiDokumenWorkspace";
import PengurusShell from "../_components/PengurusShell";
import { FullPageSpinner } from "../_components/PengurusStates";
import { usePengurusSession } from "../_hooks/usePengurusSession";

export default function PengurusVerifikasiDokumenPage() {
  const session = usePengurusSession();
  const permissions = session.user?.permissions;
  const hasPermsList = Array.isArray(permissions);
  const canVerify = !hasPermsList || permissions.includes("dokumen.verify");

  if (session.loading) {
    return <FullPageSpinner />;
  }

  return (
    <PengurusShell
      session={session}
      activeId="dokumen"
      title="Verifikasi Dokumen"
      subtitle="Tinjau dan sahkan dokumen identitas (e-KTP, KK, dan berkas pendukung) pemohon"
    >
      <VerifikasiDokumenWorkspace canVerify={canVerify} />
    </PengurusShell>
  );
}
