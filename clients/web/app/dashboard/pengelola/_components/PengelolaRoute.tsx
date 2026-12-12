"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import PengelolaShell from "./PengelolaShell";
import PengelolaState from "./PengelolaState";
import type { usePengelolaSession } from "../_hooks/usePengelolaSession";
interface Props { session: ReturnType<typeof usePengelolaSession>; activeId: string; title: string; permission: string; module: string; forbidden?: boolean; children: ReactNode }
export default function PengelolaRoute({ session, activeId, title, permission, module, forbidden = false, children }: Props) {
  if (session.state.status !== "ready") return <PengelolaState session={session} />;
  const unit = session.state.context.unit_usaha!;
  const allowed = session.can(permission) && unit.modul_aktif.includes(module as never);
  return <PengelolaShell session={session} activeId={activeId} title={title}>{!allowed || forbidden ? <div role="alert" className="border border-amber-300 bg-amber-50 p-6 text-sm text-amber-950"><h2 className="font-semibold">Akses tidak tersedia</h2><p className="mt-1">Anda tidak memiliki hak akses untuk membuka halaman ini, atau modul unit sedang nonaktif.</p><Link href="/dashboard/pengelola" className="mt-4 inline-block font-semibold underline">Kembali ke Unit Saya</Link></div> : children}</PengelolaShell>;
}
