"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { validateTemplateInput } from "@/lib/pengelola-access-helpers";
import type { AccessTemplate, PermissionCode, PermissionDefinition } from "@/types/pengelola-access";

interface Props {
  templates: AccessTemplate[];
  catalog: PermissionDefinition[];
  acting: boolean;
  onCreate: (input: { name: string; description: string | null; permissions: PermissionCode[]; duplicate_from?: string }) => Promise<{ ok: boolean; message?: string }>;
  onUpdate: (template: AccessTemplate, input: { name: string; description: string | null; permissions: PermissionCode[] }) => Promise<{ ok: boolean; message?: string }>;
  onDelete: (template: AccessTemplate) => Promise<{ ok: boolean; message?: string; code?: string }>;
}

const empty = { name: "", description: "", permissions: [] as PermissionCode[] };

export default function TemplateManager({ templates, catalog, acting, onCreate, onUpdate, onDelete }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [editing, setEditing] = useState<AccessTemplate | null>(null);
  const [duplicate, setDuplicate] = useState<AccessTemplate | null>(null);
  const [form, setForm] = useState(empty);
  const [message, setMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const groups = [...new Set(catalog.map((item) => item.group))];

  useEffect(() => { if (!dialog.current?.open) return; dialog.current.querySelector<HTMLElement>("input")?.focus(); }, [editing, duplicate]);
  const open = (template?: AccessTemplate, mode: "edit" | "duplicate" = "edit") => {
    setEditing(mode === "edit" ? template ?? null : null);
    setDuplicate(mode === "duplicate" ? template ?? null : null);
    setForm(template ? { name: mode === "duplicate" ? `${template.name} Salinan` : template.name, description: template.description ?? "", permissions: [...template.permissions] } : empty);
    setFormError(null); dialog.current?.showModal();
  };
  const close = () => dialog.current?.close();
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const errors = validateTemplateInput(form);
    if (errors.name || errors.permissions) { setFormError(errors.name ?? errors.permissions ?? null); return; }
    const input = { name: form.name.trim(), description: form.description.trim() || null, permissions: form.permissions };
    const result = editing ? await onUpdate(editing, input) : await onCreate({ ...input, duplicate_from: duplicate?.id_template });
    if (!result.ok) { setFormError(result.message ?? "Template gagal disimpan."); return; }
    setMessage(editing ? "Template berhasil diperbarui." : "Template berhasil dibuat."); close();
  };
  const toggle = (code: PermissionCode) => setForm((value) => ({ ...value, permissions: value.permissions.includes(code) ? value.permissions.filter((item) => item !== code) : [...value.permissions, code] }));
  const remove = async (template: AccessTemplate) => {
    if (!window.confirm(`Hapus template “${template.name}”?`)) return;
    const result = await onDelete(template);
    setMessage(result.ok ? "Template berhasil dihapus." : result.code === "TEMPLATE_IN_USE" ? "Template masih dipakai. Ganti hak akses seluruh pengelola terlebih dahulu." : (result.message ?? "Template gagal dihapus."));
  };

  return <>
    <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-300 pb-5">
      <div><p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">Akses tingkat koperasi</p><h2 className="mt-2 text-2xl font-semibold">Template hak akses Pengelola</h2><p className="mt-2 max-w-2xl text-sm text-slate-600">Template bawaan terkunci. Duplikasi untuk membuat kombinasi khusus koperasi.</p></div>
      <button type="button" onClick={() => open()} className="bg-slate-950 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800">Buat template</button>
    </div>
    {message && <p role="status" className="border-l-4 border-emerald-700 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{message}</p>}
    <div className="grid gap-4 lg:grid-cols-2">
      {templates.map((template) => <article key={template.id_template} className="border border-slate-200 bg-white p-5">
        <div className="flex items-start justify-between gap-3"><div><span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700">{template.source === "SYSTEM" ? "Bawaan" : "Khusus"}</span><h3 className="mt-1 font-semibold text-slate-950">{template.name}</h3><p className="mt-1 text-sm text-slate-500">{template.description || "Tanpa deskripsi."}</p></div><span className="border border-slate-200 px-2 py-1 text-xs">{template.assigned_manager_count} pengelola</span></div>
        <ul className="mt-4 flex flex-wrap gap-1.5" aria-label={`Hak akses ${template.name}`}>{template.permissions.map((code) => <li key={code} className="bg-slate-100 px-2 py-1 font-mono text-[10px] text-slate-700">{code}</li>)}</ul>
        <div className="mt-5 flex flex-wrap gap-3 text-xs font-semibold"><button onClick={() => open(template, "duplicate")} className="text-emerald-800 underline">Duplikasi</button>{template.is_editable && <button onClick={() => open(template)} className="underline">Ubah</button>}{template.is_deletable && <button onClick={() => void remove(template)} className="text-red-700 underline">Hapus</button>}</div>
      </article>)}
    </div>
    <dialog ref={dialog} className="m-auto w-[min(44rem,calc(100%-2rem))] border border-slate-300 bg-white p-0 backdrop:bg-slate-950/50">
      <form onSubmit={submit} className="max-h-[90vh] overflow-y-auto p-5 sm:p-6">
        <h2 className="text-lg font-semibold">{editing ? "Ubah template" : duplicate ? `Duplikasi ${duplicate.name}` : "Buat template"}</h2>
        {editing && editing.assigned_manager_count > 0 && <p className="mt-2 bg-amber-50 p-3 text-xs text-amber-900">Perubahan berlaku pada {editing.assigned_manager_count} Pengelola.</p>}
        <div className="mt-5 grid gap-4"><label className="text-xs font-medium">Nama<input value={form.name} onChange={(e) => setForm({...form, name: e.target.value})} maxLength={80} className="mt-1 w-full border border-slate-300 px-3 py-2 text-sm" /></label><label className="text-xs font-medium">Deskripsi<textarea value={form.description} onChange={(e) => setForm({...form, description: e.target.value})} maxLength={240} className="mt-1 min-h-16 w-full border border-slate-300 px-3 py-2 text-sm" /></label>
          {groups.map((group) => <fieldset key={group} className="border border-slate-200 p-3"><legend className="px-1 text-xs font-semibold">{group}</legend><div className="grid gap-2 sm:grid-cols-2">{catalog.filter((item) => item.group === group).map((item) => <label key={item.code} className="flex gap-2 text-xs"><input type="checkbox" checked={form.permissions.includes(item.code)} onChange={() => toggle(item.code)} /><span><strong className="block">{item.label}</strong><span className="font-mono text-[10px] text-slate-500">{item.code}</span></span></label>)}</div></fieldset>)}
        </div>
        {formError && <p role="alert" className="mt-3 text-sm text-red-700">{formError}</p>}
        <div className="mt-6 flex justify-end gap-2"><button type="button" onClick={close} className="border border-slate-300 px-4 py-2 text-xs">Batal</button><button disabled={acting} className="bg-slate-950 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">{acting ? "Menyimpan…" : "Simpan"}</button></div>
      </form>
    </dialog>
  </>;
}
