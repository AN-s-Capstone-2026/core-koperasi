"use client";

import DashboardShell, {
  DashboardSpinner,
} from "../_components/DashboardShell";
import IndividuView from "../_components/IndividuView";
import { useDashboardSession } from "../_hooks/useDashboardSession";

export default function DashboardDataIndividuPage() {
  const session = useDashboardSession();

  if (session.loadingUser) {
    return <DashboardSpinner />;
  }

  return (
    <DashboardShell
      session={session}
      activeId="individu"
      title="Data Individu"
      subtitle="Informasi identitas kependudukan Anda"
    >
      <IndividuView user={session.user} />
    </DashboardShell>
  );
}

