"use client";

import { useState } from "react";
import type { ModeRat, Rat, SimpanJadwalRatPayload } from "@/types/rat";

interface Props {
  initial?: Rat | null;
  tahunAwal?: number;
  busy: boolean;
  onCancel: () => void;
  onSubmit: (payload: SimpanJadwalRatPayload) => Promise<void>;
}

export default function RatScheduleForm({ initial = null, tahunAwal, busy, onCancel, onSubmit }: Props) {
  const [tahun, setTahun] = useState(initial?.tahun_buku ?? tahunAwal ?? new Date().getFullYear());
  const [tanggal, setTanggal] = useState(initial?.tanggal ?? "");
  const [waktu, setWaktu] = useState(initial?.waktu_mulai ?? "09:00");
  const [mode, setMode] = useState<ModeRat>(initial?.mode ?? "Luring");
  const [lokasi, setLokasi] = useState(initial?.lokasi ?? "");
  const [tautan, setTautan] = useState(initial?.tautan ?? "");
  const [agenda, setAgenda] = useState(initial?.agenda.join("\n") ?? "Laporan pertanggungjawaban pengurus\nPengesahan rencana anggaran");
  const [batas, setBatas] = useState(initial ? initial.batas_upload_dokumen.slice(0, 16) : "");
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const daftarAgenda = agenda.split("\n").map((item) => item.trim()).filter(Boolean);
    if (!tanggal || !waktu || !batas || daftarAgenda.length === 0) return setError("Tanggal, waktu, agenda, dan batas unggah wajib diisi.");
    if (mode !== "Daring" && !lokasi.trim()) return setError("Lokasi wajib diisi untuk rapat luring atau hybrid.");
    if (mode !== "Luring" && !/^https?:\/\//.test(tautan.trim())) return setError("Tautan rapat harus diawali http:// atau https://.");
    if (new Date(batas) < new Date(`${tanggal}T${waktu}`)) return setError("Batas unggah tidak boleh sebelum waktu rapat.");
    setError(null);
    await onSubmit({
      tahun_buku: Number(tahun), tanggal, waktu_mulai: waktu, mode,
      lokasi: mode === "Daring" ? null : lokasi.trim(),
      tautan: mode === "Luring" ? null : tautan.trim(),
      agenda: daftarAgenda,
      batas_upload_dokumen: `${batas}:00+07:00`,
    });
  };

  return <form onSubmit={submit} className="space-y-5 border border-slate-300 bg-white p-5">
    <div><h2 className="text-lg font-semibold">{initial ? "Ubah jadwal RAT" : "Buat jadwal RAT"}</h2><p className="mt-1 text-xs text-slate-500">Semua anggota akan melihat jadwal terbaru setelah disimpan.</p></div>
    {error && <p role="alert" className="border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    <div className="grid gap-4 sm:grid-cols-3">
      <Field label="Tahun buku"><input type="number" min="2020" max="2100" value={tahun} onChange={(e) => setTahun(Number(e.target.value))} disabled={Boolean(initial)} className="input-rat" /></Field>
      <Field label="Tanggal"><input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} className="input-rat" /></Field>
      <Field label="Waktu mulai"><input type="time" value={waktu} onChange={(e) => setWaktu(e.target.value)} className="input-rat" /></Field>
    </div>
    <fieldset><legend className="text-xs font-semibold text-slate-700">Mode rapat</legend><div className="mt-2 flex flex-wrap gap-2">{(["Luring", "Daring", "Hybrid"] as ModeRat[]).map((item) => <label key={item} className={`cursor-pointer border px-4 py-2 text-sm ${mode === item ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white"}`}><input type="radio" name="mode" value={item} checked={mode === item} onChange={() => setMode(item)} className="sr-only" />{item}</label>)}</div></fieldset>
    <div className="grid gap-4 sm:grid-cols-2">
      {mode !== "Daring" && <Field label="Lokasi"><input value={lokasi} onChange={(e) => setLokasi(e.target.value)} placeholder="Aula koperasi" className="input-rat" /></Field>}
      {mode !== "Luring" && <Field label="Tautan rapat"><input type="url" value={tautan} onChange={(e) => setTautan(e.target.value)} placeholder="https://meet.example/rat" className="input-rat" /></Field>}
      <Field label="Batas akhir unggah dokumen"><input type="datetime-local" value={batas} onChange={(e) => setBatas(e.target.value)} className="input-rat" /></Field>
    </div>
    <Field label="Agenda (satu agenda per baris)"><textarea rows={5} value={agenda} onChange={(e) => setAgenda(e.target.value)} className="input-rat resize-y" /></Field>
    <div className="flex justify-end gap-2"><button type="button" onClick={onCancel} disabled={busy} className="border border-slate-300 px-4 py-2 text-sm font-semibold">Batal</button><button type="submit" disabled={busy} className="bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Menyimpan…" : "Simpan jadwal"}</button></div>
    <style jsx>{`.input-rat{margin-top:.375rem;width:100%;border:1px solid rgb(203 213 225);background:white;padding:.625rem .75rem;font-size:.875rem;outline:none}.input-rat:focus{border-color:rgb(15 23 42);box-shadow:0 0 0 1px rgb(15 23 42)}`}</style>
  </form>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="block text-xs font-semibold text-slate-700">{label}{children}</label>; }
