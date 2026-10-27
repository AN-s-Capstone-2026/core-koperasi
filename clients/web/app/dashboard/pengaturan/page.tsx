"use client";

import DashboardShell, {
  DashboardSpinner,
} from "../_components/DashboardShell";
import { useDashboardSession } from "../_hooks/useDashboardSession";

export default function DashboardPengaturanPage() {
  const session = useDashboardSession();

  if (session.loadingUser) {
    return <DashboardSpinner />;
  }

  return (
    <DashboardShell
      session={session}
      activeId="pengaturan"
      title="Pengaturan Akun"
      subtitle="Kelola keamanan dan informasi akun pengguna Anda"
    >
      <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-xs text-center">
        <h2 className="text-base font-semibold text-slate-900">
          Pengaturan Akun
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Modul ini sedang dalam tahap pengembangan.
        </p>
      </div>
    </DashboardShell>
  );
}

