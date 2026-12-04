"use client";

import DashboardShell, {
  DashboardSpinner,
} from "../_components/DashboardShell";
import IndividuView from "../_components/IndividuView";
import { useDashboardSession } from "../_hooks/useDashboardSession";

export default function DashboardUmumDataIndividuPage() {
  const session = useDashboardSession({ area: "umum" });

  if (session.loadingUser) {
    return <DashboardSpinner />;
  }

  return (
    <DashboardShell
      session={session}
      activeId="individu"
      title="Data Individu"
      subtitle="Informasi identitas kependudukan Anda"
      izinkanGantiRole
      activeRole="Umum"
    >
      <IndividuView
        user={session.user}
        formHref="/dashboard/individu?from=umum"
      />
    </DashboardShell>
  );
}
