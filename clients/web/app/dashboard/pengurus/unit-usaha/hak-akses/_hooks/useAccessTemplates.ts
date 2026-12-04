"use client";

import { useCallback, useEffect, useState } from "react";
import {
  assignAccessTemplate, createAccessTemplate, createIntentKey, deleteAccessTemplate,
  fetchAccessTemplates, fetchPermissionCatalog, updateAccessTemplate,
} from "@/lib/pengelola-access";
import type { AccessTemplate, CreateAccessTemplateInput, PermissionDefinition, UpdateAccessTemplateInput } from "@/types/pengelola-access";

export function useAccessTemplates(idKoperasi: number | null) {
  const [templates, setTemplates] = useState<AccessTemplate[]>([]);
  const [catalog, setCatalog] = useState<PermissionDefinition[]>([]);
  const [loading, setLoading] = useState(Boolean(idKoperasi));
  const [acting, setActing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((value) => value + 1), []);

  useEffect(() => {
    if (idKoperasi === null) { Promise.resolve().then(() => { setTemplates([]); setCatalog([]); setLoading(false); }); return; }
    const token = localStorage.getItem("access_token");
    if (!token) return;
    let cancelled = false;
    Promise.resolve().then(() => { if (!cancelled) { setLoading(true); setError(null); setTemplates([]); } });
    Promise.all([fetchAccessTemplates(token, idKoperasi), fetchPermissionCatalog(token)]).then(([list, permissions]) => {
      if (cancelled) return;
      if (!list.success) { setError(list.error.message); setLoading(false); return; }
      if (!permissions.success) { setError(permissions.error.message); setLoading(false); return; }
      setTemplates(list.data); setCatalog(permissions.data); setLoading(false);
    });
    return () => { cancelled = true; };
  }, [idKoperasi, version]);

  const mutate = async (operation: (token: string, koperasi: number) => Promise<{ success: boolean; error?: { code: string; message: string; details?: unknown } }>) => {
    const token = localStorage.getItem("access_token");
    if (!token || idKoperasi === null) return { ok: false, message: "Sesi tidak tersedia." };
    setActing(true);
    const result = await operation(token, idKoperasi);
    setActing(false);
    if (!result.success) return { ok: false, code: result.error?.code, message: result.error?.message, details: result.error?.details };
    reload(); return { ok: true };
  };

  return {
    templates, catalog, loading, acting, error, reload,
    create: (input: CreateAccessTemplateInput) => mutate((token, id) => createAccessTemplate(token, id, input, createIntentKey())),
    update: (template: AccessTemplate, input: UpdateAccessTemplateInput) => mutate((token, id) => updateAccessTemplate(token, id, template.id_template, input, createIntentKey())),
    remove: (template: AccessTemplate) => mutate((token, id) => deleteAccessTemplate(token, id, template.id_template, createIntentKey())),
    assign: (idPengelola: number, idTemplate: string) => mutate((token, id) => assignAccessTemplate(token, id, idPengelola, idTemplate, createIntentKey())),
  };
}
