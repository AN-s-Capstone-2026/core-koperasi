"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { validateTemplateInput } from "@/lib/pengelola-access-helpers";
import type {
  AccessTemplate,
  PermissionCode,
  PermissionDefinition,
} from "@/types/pengelola-access";

interface Props {
  templates: AccessTemplate[];
  catalog: PermissionDefinition[];
  acting: boolean;
  onCreate: (input: {
    name: string;
    description: string | null;
    permissions: PermissionCode[];
    duplicate_from?: string;
  }) => Promise<{ ok: boolean; message?: string }>;
  onUpdate: (
    template: AccessTemplate,
    input: {
      name: string;
      description: string | null;
      permissions: PermissionCode[];
    },
  ) => Promise<{ ok: boolean; message?: string }>;
  onDelete: (
    template: AccessTemplate,
  ) => Promise<{ ok: boolean; message?: string; code?: string }>;
}

const empty = {
  name: "",
  description: "",
  permissions: [] as PermissionCode[],
};

const INPUT_CLASS =
  "mt-1.5 w-full rounded-[10px] border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-[#0B1120] focus:ring-2 focus:ring-[#0B1120]/10";

export default function TemplateManager({
  templates,
  catalog,
  acting,
  onCreate,
  onUpdate,
  onDelete,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [editing, setEditing] = useState<AccessTemplate | null>(null);
  const [duplicate, setDuplicate] = useState<AccessTemplate | null>(null);
  const [form, setForm] = useState(empty);
  const [message, setMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const groups = [...new Set(catalog.map((item) => item.group))];

  useEffect(() => {
    if (!dialog.current?.open) return;
    dialog.current.querySelector<HTMLElement>("input")?.focus();
  }, [editing, duplicate]);

  const open = (
    template?: AccessTemplate,
    mode: "edit" | "duplicate" = "edit",
  ) => {
    setEditing(mode === "edit" ? (template ?? null) : null);
    setDuplicate(mode === "duplicate" ? (template ?? null) : null);
    setForm(
      template
        ? {
            name:
              mode === "duplicate" ? `${template.name} Salinan` : template.name,
            description: template.description ?? "",
            permissions: [...template.permissions],
          }
        : { ...empty, permissions: [] },
    );
    setFormError(null);
    dialog.current?.showModal();
  };

  const close = () => dialog.current?.close();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const errors = validateTemplateInput(form);
    if (errors.name || errors.permissions) {
      setFormError(errors.name ?? errors.permissions ?? null);
      return;
    }
    const input = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      permissions: form.permissions,
    };
    const result = editing
      ? await onUpdate(editing, input)
      : await onCreate({ ...input, duplicate_from: duplicate?.id_template });
    if (!result.ok) {
      setFormError(result.message ?? "Template gagal disimpan.");
      return;
    }
    setMessage(
      editing ? "Template berhasil diperbarui." : "Template berhasil dibuat.",
    );
    close();
  };

  const toggle = (code: PermissionCode) => {
    if (!code) return;
    setForm((value) => ({
      ...value,
      permissions: value.permissions.includes(code)
        ? value.permissions.filter((item) => item !== code)
        : [...value.permissions, code],
    }));
  };

  const remove = async (template: AccessTemplate) => {
    if (!window.confirm(`Hapus template “${template.name}”?`)) return;
    const result = await onDelete(template);
    setMessage(
      result.ok
        ? "Template berhasil dihapus."
        : result.code === "TEMPLATE_IN_USE"
          ? "Template masih dipakai. Ganti hak akses seluruh pengelola terlebih dahulu."
          : (result.message ?? "Template gagal dihapus."),
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-[20px] border border-slate-200/80 bg-white p-6 shadow-[0_12px_28px_-22px_rgba(15,23,42,0.16)]">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
            Akses tingkat koperasi
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
            Template Hak Akses Pengelola
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Template bawaan terkunci. Duplikasi untuk membuat kombinasi khusus
            koperasi.
          </p>
        </div>
        <button
          type="button"
          onClick={() => open()}
          className="rounded-[10px] bg-[#0B1120] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-slate-800"
        >
          Buat template
        </button>
      </div>

      {message && (
        <p
          role="status"
          className="rounded-[14px] border border-emerald-200/80 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
        >
          {message}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {templates.map((template) => (
          <article
            key={template.id_template}
            className="flex flex-col justify-between rounded-[20px] border border-slate-200/80 bg-white p-5 shadow-[0_12px_28px_-22px_rgba(15,23,42,0.16)]"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                      template.source === "SYSTEM"
                        ? "bg-emerald-500 text-white"
                        : "bg-blue-600 text-white"
                    }`}
                  >
                    {template.source === "SYSTEM" ? "Bawaan" : "Khusus"}
                  </span>
                  <h3 className="mt-2 font-bold text-slate-900">
                    {template.name}
                  </h3>
                  <p className="mt-1 text-sm text-slate-500">
                    {template.description || "Tanpa deskripsi."}
                  </p>
                </div>
                <span className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700">
                  {template.assigned_manager_count} pengelola
                </span>
              </div>

              <ul
                className="mt-4 flex flex-wrap gap-1.5"
                aria-label={`Hak akses ${template.name}`}
              >
                {template.permissions.map((code) => (
                  <li
                    key={code}
                    className="rounded-full bg-[#F4F7FF] px-2.5 py-1 font-mono text-[10px] font-medium text-slate-700"
                  >
                    {code}
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4 text-xs font-bold">
              <button
                onClick={() => open(template, "duplicate")}
                className="rounded-[8px] border border-emerald-600 bg-emerald-500 px-3 py-1.5 text-white transition-colors hover:bg-emerald-600"
              >
                Duplikasi
              </button>
              {template.is_editable && (
                <button
                  onClick={() => open(template)}
                  className="rounded-[8px] border border-blue-700 bg-blue-600 px-3 py-1.5 text-white transition-colors hover:bg-blue-700"
                >
                  Ubah
                </button>
              )}
              {template.is_deletable && (
                <button
                  onClick={() => void remove(template)}
                  className="rounded-[8px] border border-red-700 bg-red-600 px-3 py-1.5 text-white transition-colors hover:bg-red-700"
                >
                  Hapus
                </button>
              )}
            </div>
          </article>
        ))}
      </div>

      <dialog
        ref={dialog}
        className="m-auto w-[min(44rem,calc(100%-2rem))] overflow-hidden rounded-[22px] border border-slate-200/80 bg-white p-0 shadow-2xl backdrop:bg-slate-950/50 backdrop:backdrop-blur-[2px]"
      >
        <form onSubmit={submit} className="max-h-[90vh] overflow-y-auto p-6">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-lg font-bold tracking-tight text-slate-900">
              {editing
                ? "Ubah Template"
                : duplicate
                  ? `Duplikasi ${duplicate.name}`
                  : "Buat Template"}
            </h2>
          </div>

          {editing && editing.assigned_manager_count > 0 && (
            <p className="mt-4 rounded-[12px] border border-amber-200/80 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
              Perubahan berlaku pada {editing.assigned_manager_count} Pengelola.
            </p>
          )}

          <div className="mt-5 grid gap-4">
            <label className="text-xs font-semibold text-slate-700">
              Nama
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                maxLength={80}
                className={INPUT_CLASS}
              />
            </label>
            <label className="text-xs font-semibold text-slate-700">
              Deskripsi
              <textarea
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                maxLength={240}
                className={`${INPUT_CLASS} min-h-16 resize-y`}
              />
            </label>

            {groups.map((group) => (
              <fieldset
                key={group}
                className="rounded-[14px] border border-slate-200/80 bg-[#F4F7FF]/40 p-4"
              >
                <legend className="px-1.5 text-xs font-bold text-slate-800">
                  {group}
                </legend>
                <div className="mt-1 grid gap-2.5 sm:grid-cols-2">
                  {catalog
                    .filter((item) => item.group === group)
                    .map((item) => (
                      <label
                        key={item.code}
                        className="flex cursor-pointer items-start gap-2.5 rounded-[10px] border border-slate-200/70 bg-white p-2.5 text-xs transition-colors hover:border-slate-300"
                      >
                        <input
                          type="checkbox"
                          checked={form.permissions.includes(item.code)}
                          onChange={() => toggle(item.code)}
                          className="mt-0.5 rounded border-slate-300"
                        />
                        <span>
                          <strong className="block font-semibold text-slate-900">
                            {item.label}
                          </strong>
                          <span className="font-mono text-[10px] text-slate-500">
                            {item.code}
                          </span>
                        </span>
                      </label>
                    ))}
                </div>
              </fieldset>
            ))}
          </div>

          {formError && (
            <p
              role="alert"
              className="mt-4 rounded-[12px] border border-rose-200/80 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
            >
              {formError}
            </p>
          )}

          <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={close}
              className="rounded-[10px] border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              disabled={acting}
              className="rounded-[10px] bg-[#0B1120] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-slate-800 disabled:opacity-50"
            >
              {acting ? "Menyimpan…" : "Simpan"}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
