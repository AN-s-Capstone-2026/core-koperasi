"use client";

import { useEffect, useMemo, useState } from "react";
import { useDashboardSession } from "../../_hooks/useDashboardSession";
import { fetchMyPengelola } from "@/lib/pengelola-access";
import { buildPengelolaNavigation, hasPermission } from "@/lib/pengelola-access-helpers";
import type { ManagerContext } from "@/types/pengelola-access";

export type PengelolaContextState =
  | { status: "loading" }
  | { status: "ready"; context: ManagerContext }
  | { status: "unassigned"; context: ManagerContext }
  | { status: "inactive"; context: ManagerContext }
  | { status: "forbidden"; message: string }
  | { status: "error"; code: string; message: string };

export function derivePengelolaState(context: ManagerContext): PengelolaContextState {
  if (context.status !== "Aktif") return { status: "inactive", context };
  if (!context.unit_usaha) return { status: "unassigned", context };
  if (!hasPermission(context.permissions, "unit_usaha.view")) return { status: "forbidden", message: "Anda tidak memiliki akses untuk melihat unit ini." };
  return { status: "ready", context };
}

export function usePengelolaSession() {
  const base = useDashboardSession({ requiredRole: "Pengelola" });
  const [state, setState] = useState<PengelolaContextState>({ status: "loading" });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!base.user) return;
    const token = localStorage.getItem("access_token");
    if (!token) return;
    let cancelled = false;
    Promise.resolve().then(() => { if (!cancelled) setState({ status: "loading" }); });
    fetchMyPengelola(token).then((result) => {
      if (cancelled) return;
      if (!result.success) {
        setState(result.error.code === "FORBIDDEN" ? { status: "forbidden", message: result.error.message } : { status: "error", code: result.error.code, message: result.error.message });
        return;
      }
      setState(derivePengelolaState(result.data));
    });
    return () => { cancelled = true; };
  }, [base.user, version]);
  const context = state.status === "ready" || state.status === "inactive" || state.status === "unassigned" ? state.context : null;
  const navigation = useMemo(() => context?.unit_usaha ? buildPengelolaNavigation(context.permissions, context.unit_usaha.modul_aktif) : [], [context]);
  return { ...base, state, context, navigation, reload: () => setVersion((value) => value + 1), can: (permission: string) => context ? hasPermission(context.permissions, permission) : false };
}
