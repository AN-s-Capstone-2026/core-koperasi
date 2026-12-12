"use client";

import { DashboardSpinner } from "../../_components/DashboardShell";
import IndividuView from "../../_components/IndividuView";
import { useDashboardSession } from "../../_hooks/useDashboardSession";
import AnggotaShell from "../_components/AnggotaShell";

export default function DashboardAnggotaDataIndividuPage() {
  const session = useDashboardSession({ area: "anggota" });

  if (session.loadingUser) {
    return <DashboardSpinner />;
  }

  return (
    <AnggotaShell
      session={session}
      activeId="individu"
      title="Data Individu"
      subtitle="Informasi identitas kependudukan Anda"
    >
      <IndividuView
        user={session.user}
        formHref="/dashboard/individu?from=anggota"
      />
    </AnggotaShell>
  );
}

