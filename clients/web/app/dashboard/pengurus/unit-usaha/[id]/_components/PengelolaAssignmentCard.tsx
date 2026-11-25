"use client";

import { useState } from "react";
import type { PengelolaAssignmentOption, UnitUsaha } from "@/types/unit-usaha";
import type { AccessTemplate } from "@/types/pengelola-access";

interface Props {
  unit: UnitUsaha;
  options: PengelolaAssignmentOption[];
  acting: boolean;
  templates: AccessTemplate[];
  onAssign: (
    idPengelola: number,
    idUnit: number | null,
    idTemplate?: string,
  ) => Promise<{ ok: boolean; message?: string }>;
  onChangeTemplate: (idPengelola: number, idTemplate: string) => Promise<{ ok: boolean; message?: string }>;
}

export default function PengelolaAssignmentCard({ unit, options, acting, templates, onAssign, onChangeTemplate }: Props) {
  const [selected, setSelected] = useState("");
  const [templateId, setTemplateId] = useState("system:petugas-operasional");
  const [message, setMessage] = useState<string | null>(null);
  const manager = options.find((item) => item.id_pengelola === Number(selected));

  const assign = async () => {
    if (!manager) return;
    if (manager.nama_unit && manager.id_unit_usaha !== unit.id_unit_usaha &&
        !window.confirm(`${manager.nama} saat ini bertugas di ${manager.nama_unit}. Pindahkan ke ${unit.nama_unit}?`)) return;
    const result = await onAssign(manager.id_pengelola, unit.id_unit_usaha, templateId);
    setMessage(result.ok ? `${manager.nama} ditambahkan ke tim.` : (result.message ?? "Penugasan gagal."));
    if (result.ok) setSelected("");
  };

  const release = async (idPengelola: number, nama: string) => {
    if (!window.confirm(`Lepas ${nama} dari ${unit.nama_unit}?`)) return;
    const result = await onAssign(idPengelola, null);
    setMessage(result.ok ? `${nama} dilepas dari tim.` : (result.message ?? "Penugasan gagal."));
  };

  return (
    <section className="border border-slate-200 bg-white p-5">
      <div className="flex items-start justify-between gap-4">
        <div><h2 className="font-semibold">Tim Pengelola</h2><p className="mt-1 text-sm text-slate-500">Template menentukan hak akses efektif pada unit ini.</p></div>
        <span className="border border-slate-200 px-2 py-1 text-xs font-semibold">{unit.pengelola.length} orang</span>
      </div>
      {unit.pengelola.length === 0 ? <p className="mt-4 border border-dashed p-4 text-sm text-slate-500">Belum ada pengelola.</p> :
        <ul className="mt-4 divide-y border-y">{unit.pengelola.map((item) => <li key={item.id_pengelola} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-start sm:justify-between"><div><p className="font-semibold">{item.nama}</p><p className="text-xs text-slate-500">{item.nip} · {item.posisi_fungsional}</p><p className="mt-1 text-[11px] text-emerald-800">{item.access_template?.name ?? item.role_unit.replaceAll("_", " ")} · {item.permissions_efektif.length} hak akses</p></div><div className="flex items-center gap-2"><label className="sr-only" htmlFor={`template-${item.id_pengelola}`}>Template {item.nama}</label><select id={`template-${item.id_pengelola}`} value={item.id_template ?? item.access_template?.id_template ?? ""} onChange={async (event) => { const result = await onChangeTemplate(item.id_pengelola, event.target.value); setMessage(result.ok ? `Hak akses ${item.nama} diperbarui.` : (result.message ?? "Hak akses gagal diubah.")); }} disabled={acting} className="border border-slate-300 bg-white px-2 py-1.5 text-xs"><option value="" disabled>Pilih template</option>{templates.map((template) => <option key={template.id_template} value={template.id_template}>{template.name}</option>)}</select><button type="button" disabled={acting} onClick={() => void release(item.id_pengelola, item.nama)} className="text-xs font-semibold text-red-700 underline disabled:opacity-40">Lepas</button></div></li>)}</ul>}
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-medium">Tambah pengelola<select value={selected} onChange={(event) => setSelected(event.target.value)} className="mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-sm"><option value="">Pilih pengelola aktif</option>{options.filter((item) => !unit.pengelola.some((current) => current.id_pengelola === item.id_pengelola)).map((item) => <option key={item.id_pengelola} value={item.id_pengelola}>{item.nama} · {item.nama_unit ?? "tanpa unit"}</option>)}</select></label>
        <label className="text-xs font-medium">Template hak akses<select value={templateId} onChange={(event) => setTemplateId(event.target.value)} className="mt-1.5 w-full border border-slate-300 bg-white px-3 py-2 text-sm">{templates.map((template) => <option key={template.id_template} value={template.id_template}>{template.name}</option>)}</select></label>
      </div>
      {message && <p role="status" className="mt-3 text-sm text-emerald-800">{message}</p>}
      <div className="mt-4 flex justify-end"><button type="button" disabled={acting || !manager} onClick={() => void assign()} className="bg-slate-950 px-4 py-2 text-xs font-semibold text-white disabled:opacity-40">{acting ? "Menyimpan…" : "Tambah ke tim"}</button></div>
    </section>
  );
}
