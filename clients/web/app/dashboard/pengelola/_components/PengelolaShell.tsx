"use client";

import type { ReactNode } from "react";
import DashboardShell from "../../_components/DashboardShell";
import type { usePengelolaSession } from "../_hooks/usePengelolaSession";

interface Props { session: ReturnType<typeof usePengelolaSession>; activeId: string; title: string; children: ReactNode }

export default function PengelolaShell({ session, activeId, title, children }: Props) {
  return <DashboardShell session={session} activeId={activeId} title={title} subtitle={session.context?.unit_usaha?.nama_unit} navItems={session.navigation.map((item) => ({ ...item, badge: null }))} portalLabel="Area Pengelola" navHeaderLabel="Operasional Unit" activeRole="Pengelola" izinkanGantiRole>{children}</DashboardShell>;
}
