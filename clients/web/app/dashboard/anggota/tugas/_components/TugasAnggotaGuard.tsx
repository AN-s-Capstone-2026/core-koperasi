"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import {
  findTugasModuleBySlug,
  hasAnyPermission,
  type TugasAnggotaModule,
} from "@/lib/tugas-anggota";
import { DashboardSpinner } from "../../../_components/DashboardShell";
import {
  useDashboardSession,
  type DashboardSession,
} from "../../../_hooks/useDashboardSession";
import AnggotaShell from "../../_components/AnggotaShell";

export interface TugasAnggotaContext {
  session: DashboardSession;
  idKoperasi: number;
  accessToken: string;
  permissions: string[];
}

interface TugasAnggotaGuardProps {
  slug: TugasAnggotaModule["slug"];
  title?: string;
  subtitle?: string;
  children: (ctx: TugasAnggotaContext) => ReactNode;
}

export function TugasAnggotaGuard({
  slug,
  title,
  subtitle,
  children,
}: TugasAnggotaGuardProps) {
  const session = useDashboardSession({ area: "anggota" });
  const mod = findTugasModuleBySlug(slug);
  const [accessToken, setAccessToken] = useState("");

  useEffect(() => {
    if (session.loadingUser || typeof window === "undefined") return;
    const token = localStorage.getItem("access_token") ?? "";
    if (!token) return;
    const id = window.setTimeout(() => {
      setAccessToken(token);
    }, 0);
    return () => window.clearTimeout(id);
  }, [session.loadingUser]);

  if (session.loadingUser) {
    return <DashboardSpinner />;
  }

  const permissions = session.user?.permissions ?? [];
  const permitted = hasAnyPermission(permissions, mod.requiredPermissions);
  const idKoperasi = session.user?.id_koperasi ?? 1;

  return (
    <AnggotaShell
      session={session}
      activeId={mod.id}
      title={title ?? mod.title}
      subtitle={subtitle ?? mod.subtitle}
    >
      {!permitted ? (
        <section className="rounded-xl border border-amber-200 bg-amber-50/70 p-6 shadow-xs space-y-3">
          <h2 className="text-sm font-semibold text-amber-950">
            Wewenang Tidak Tersedia atau Masa Berlaku Sudah Berakhir
          </h2>
          <p className="text-xs text-amber-900/90 leading-relaxed">
            Menu <strong>{mod.label}</strong> membutuhkan salah satu permission{" "}
            <code className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px]">
              {mod.requiredPermissions.join(", ")}
            </code>
            . Jika delegasi atau jabatan Anda baru dicabut atau telah habis masa
            berlakunya, akses otomatis ditutup.
          </p>
          <div className="pt-1">
            <Link
              href="/dashboard/anggota/jabatan"
              className="inline-flex items-center rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition"
            >
              ← Kembali ke Jabatan &amp; Hak Akses
            </Link>
          </div>
        </section>
      ) : (
        children({
          session,
          idKoperasi,
          accessToken,
          permissions,
        })
      )}
    </AnggotaShell>
  );
}
