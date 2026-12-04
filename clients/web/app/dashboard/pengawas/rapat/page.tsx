"use client";

import { useState } from "react";
import { DashboardSpinner } from "../../_components/DashboardShell";
import RatDetailCard from "../../_components/rat/RatDetailCard";
import RatDocuments from "../../_components/rat/RatDocuments";
import RatHistory from "../../_components/rat/RatHistory";
import RatUploadPanel from "../../_components/rat/RatUploadPanel";
import { useDashboardSession } from "../../_hooks/useDashboardSession";
import { useRatData } from "../../_hooks/useRatData";
import { dapatUnggahLhp } from "@/lib/rat-helpers.mjs";
import { unggahDokumenRat } from "@/lib/rat";
import PengawasShell from "../_components/PengawasShell";

export default function RapatPengawasPage() {
  const session = useDashboardSession({ requiredRole: "Pengawas" });
  const idKoperasi = session.user?.id_koperasi ?? null;
  const data = useRatData(idKoperasi);
  const [message, setMessage] = useState<string | null>(null);
  if (session.loadingUser) return <DashboardSpinner />;
  const berhak = session.roles.some((item) => item.role === "Pengawas");

  const upload = async (_jenis: "LPJ" | "Rencana Anggaran" | "LHP", file: File) => {
    const token = localStorage.getItem("access_token"); if (!token || !data.aktif || idKoperasi === null) return;
    const result = await unggahDokumenRat(token, idKoperasi, data.aktif.id_rat, { jenis: "LHP", file });
    setMessage(result.success ? "LHP berhasil diunggah. Seluruh anggota kini dapat melihat versi terbaru." : result.error.message);
    if (result.success) await data.reload();
  };

  return <PengawasShell session={session}>
    {!berhak ? <div className="border border-amber-200 bg-amber-50 p-6"><h2 className="font-semibold text-amber-950">Akses Pengawas diperlukan</h2><p className="mt-2 text-sm text-amber-900">Masuk dengan skenario Pengawas untuk membuka pemeriksaan RAT dan unggah LHP.</p></div> : data.loading ? <div className="h-64 animate-pulse bg-slate-200" /> : data.error ? <p role="alert" className="border border-red-200 bg-red-50 p-4 text-sm text-red-800">{data.error}</p> : idKoperasi === null ? <div className="border border-dashed p-10 text-center"><h2 className="font-semibold">Koperasi aktif tidak ditemukan</h2><p className="mt-2 text-sm text-slate-500">Akun Anda belum terhubung ke koperasi, sehingga jadwal RAT belum dapat diperiksa.</p></div> : !data.aktif ? <div className="border border-dashed p-10 text-center"><h2 className="font-semibold">Belum ada jadwal RAT</h2><p className="mt-2 text-sm text-slate-500">Pengurus belum menerbitkan RAT yang dapat diperiksa.</p></div> : <div className="space-y-6">
      {message && <p role="status" className="border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">{message}</p>}
      <RatDetailCard rat={data.aktif} />
      <div className="border-l-4 border-slate-900 bg-white p-4"><p className="text-sm font-semibold">Bahan pemeriksaan</p><p className="mt-1 text-xs text-slate-600">Baca LPJ dan Rencana Anggaran. LHP hanya dapat diunggah selama periode pemeriksaan.</p></div>
      <RatDocuments rat={data.aktif} idKoperasi={idKoperasi} tampilkanSemuaVersi />
      <RatUploadPanel rat={data.aktif} peran="Pengawas" jenis={["LHP"]} disabledReason={dapatUnggahLhp(data.aktif) ? null : "Unggah LHP tersedia sejak rapat dimulai sampai batas unggah dokumen, selama RAT belum selesai atau dibatalkan."} onUpload={upload} />
      <RatHistory rows={data.aktif.riwayat} />
    </div>}
  </PengawasShell>;
}
