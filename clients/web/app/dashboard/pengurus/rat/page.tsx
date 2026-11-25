"use client";

import { useState } from "react";
import RatDetailCard from "../../_components/rat/RatDetailCard";
import RatDocuments from "../../_components/rat/RatDocuments";
import RatHistory from "../../_components/rat/RatHistory";
import RatUploadPanel from "../../_components/rat/RatUploadPanel";
import { useRatData } from "../../_hooks/useRatData";
import { buatRat, ubahRat, unggahDokumenRat } from "@/lib/rat";
import { pilihIdKoperasiRat } from "@/lib/rat-helpers.mjs";
import type { JenisDokumenRat, SimpanJadwalRatPayload, StatusRat } from "@/types/rat";
import PengurusShell from "../_components/PengurusShell";
import { BukanPengurusCard, FullPageSpinner } from "../_components/PengurusStates";
import { usePengurusSession } from "../_hooks/usePengurusSession";
import RatScheduleForm from "./_components/RatScheduleForm";

export default function RatPengurusPage() {
  const session = usePengurusSession();
  const idKoperasi = pilihIdKoperasiRat(
    session.user?.id_koperasi,
    session.koperasiAktif?.id_koperasi,
  );
  const data = useRatData(idKoperasi);
  const [form, setForm] = useState<"buat" | "ubah" | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [conflict, setConflict] = useState<{
    payload: SimpanJadwalRatPayload;
    idempotencyKey: string;
  } | null>(null);
  if (session.loading) return <FullPageSpinner label="Memuat pengelolaan RAT..." />;

  const mutate = async (action: () => ReturnType<typeof buatRat>) => {
    setBusy(true); setMessage(null);
    const result = await action();
    setBusy(false);
    if (!result.success) { setMessage({ type: "error", text: result.error.message }); return false; }
    setMessage({ type: "success", text: result.message ?? "Perubahan RAT berhasil disimpan." });
    setForm(null); setConflict(null); await data.reload(); return true;
  };

  const simpan = async (payload: SimpanJadwalRatPayload) => {
    const token = localStorage.getItem("access_token"); if (!token || idKoperasi === null) return;
    if (form === "ubah" && data.aktif) { await mutate(() => ubahRat(token, idKoperasi, data.aktif!.id_rat, payload)); return; }
    setBusy(true); setMessage(null);
    const idempotencyKey = crypto.randomUUID();
    const result = await buatRat(token, idKoperasi, payload, idempotencyKey); setBusy(false);
    if (!result.success && result.error.code === "RAT_TAHUN_SUDAH_ADA") {
      setConflict({ payload, idempotencyKey });
      return;
    }
    if (!result.success) { setMessage({ type: "error", text: result.error.message }); return; }
    setMessage({ type: "success", text: "Jadwal RAT berhasil dibuat dan diterbitkan." }); setForm(null); await data.reload();
  };

  const lanjutKonflik = async () => {
    const token = localStorage.getItem("access_token"); if (!token || !conflict || idKoperasi === null) return;
    await mutate(() => buatRat(
      token,
      idKoperasi,
      { ...conflict.payload, lanjut_meski_ada: true },
      conflict.idempotencyKey,
    ));
  };

  const gantiStatus = async (status: StatusRat) => {
    const token = localStorage.getItem("access_token"); if (!token || !data.aktif || idKoperasi === null) return;
    await mutate(() => ubahRat(token, idKoperasi, data.aktif!.id_rat, { status }));
  };

  const upload = async (jenis: JenisDokumenRat, file: File) => {
    const token = localStorage.getItem("access_token"); if (!token || !data.aktif || idKoperasi === null) return;
    await mutate(() => unggahDokumenRat(token, idKoperasi, data.aktif!.id_rat, { jenis, nama_file: file.name, mime: "application/pdf", ukuran: file.size, peran_pengunggah: "Pengurus" }));
  };

  return <PengurusShell session={session} activeId="rat" title="Rapat Anggota Tahunan" subtitle={session.koperasiAktif?.koperasi.nama_koperasi}>
    {idKoperasi === null ? <BukanPengurusCard judul="Koperasi aktif tidak tersedia" deskripsi="Pilih koperasi dengan jabatan Pengurus aktif untuk mengelola RAT." tautanLabel="Kembali ke dashboard" tautanHref="/dashboard" /> : <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Administrasi rapat</p><h2 className="mt-1 text-2xl font-semibold">Jadwal dan dokumen RAT</h2></div><div className="flex gap-2">{data.aktif && <button type="button" onClick={() => setForm("ubah")} className="border border-slate-300 bg-white px-4 py-2 text-sm font-semibold">Ubah jadwal</button>}<button type="button" onClick={() => setForm("buat")} className="bg-slate-900 px-4 py-2 text-sm font-semibold text-white">Buat jadwal RAT</button></div></div>
      {message && <p role="alert" className={`border p-3 text-sm ${message.type === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-800"}`}>{message.text}</p>}
      {conflict && <div role="alertdialog" aria-labelledby="konflik-rat" className="border border-amber-300 bg-amber-50 p-4"><h2 id="konflik-rat" className="font-semibold text-amber-950">Sudah ada RAT aktif untuk tahun {conflict.payload.tahun_buku}</h2><p className="mt-1 text-sm text-amber-900">Melanjutkan akan membatalkan jadwal aktif sebelumnya dan menerbitkan jadwal baru.</p><div className="mt-3 flex gap-2"><button type="button" onClick={() => setConflict(null)} className="border border-amber-400 bg-white px-3 py-2 text-xs font-semibold">Kembali</button><button type="button" onClick={() => void lanjutKonflik()} disabled={busy} className="bg-amber-900 px-3 py-2 text-xs font-semibold text-white">Lanjut dan ganti jadwal</button></div></div>}
      {form && <RatScheduleForm initial={form === "ubah" ? data.aktif : null} tahunAwal={(data.aktif?.tahun_buku ?? new Date().getFullYear()) + 1} busy={busy} onCancel={() => setForm(null)} onSubmit={simpan} />}
      {data.loading ? <div className="h-64 animate-pulse bg-slate-200" /> : data.error ? <p role="alert" className="border border-red-200 bg-red-50 p-4 text-sm text-red-800">{data.error}</p> : !data.aktif ? <div className="border border-dashed bg-white p-10 text-center"><h2 className="font-semibold">Belum ada jadwal RAT</h2><p className="mt-2 text-sm text-slate-500">Buat jadwal untuk memberi tahu seluruh anggota.</p></div> : <>
        <RatDetailCard rat={data.aktif} />
        <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 bg-white p-4"><div><p className="text-sm font-semibold">Kontrol status rapat</p><p className="text-xs text-slate-500">Status selesai akan mengunci seluruh unggahan dokumen.</p></div><div className="flex flex-wrap gap-2">{data.aktif.status === "Terjadwal" && <button type="button" onClick={() => void gantiStatus("Berlangsung")} className="border border-emerald-600 px-3 py-2 text-xs font-semibold text-emerald-800">Mulai rapat</button>}{data.aktif.status === "Berlangsung" && <button type="button" onClick={() => void gantiStatus("Selesai")} className="bg-slate-900 px-3 py-2 text-xs font-semibold text-white">Tandai selesai</button>}{!["Selesai", "Dibatalkan"].includes(data.aktif.status) && <button type="button" onClick={() => void gantiStatus("Dibatalkan")} className="border border-red-300 px-3 py-2 text-xs font-semibold text-red-700">Batalkan RAT</button>}</div></div>
        <RatUploadPanel rat={data.aktif} peran="Pengurus" jenis={["LPJ", "Rencana Anggaran"]} disabledReason={["Selesai", "Dibatalkan"].includes(data.aktif.status) ? "Dokumen terkunci karena RAT telah selesai atau dibatalkan." : null} onUpload={upload} />
        <RatDocuments rat={data.aktif} />
        <RatHistory rows={data.aktif.riwayat} />
      </>}
    </div>}
  </PengurusShell>;
}
