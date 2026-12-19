"use client";

import { useState } from "react";
import { buatRat, ubahRat, unggahDokumenRat } from "@/lib/rat";
import type {
  JenisDokumenRat,
  SimpanJadwalRatPayload,
  StatusRat,
} from "@/types/rat";
import RatDetailCard from "../rat/RatDetailCard";
import RatDocuments from "../rat/RatDocuments";
import RatHistory from "../rat/RatHistory";
import RatUploadPanel from "../rat/RatUploadPanel";
import { useRatData } from "../../_hooks/useRatData";
import RatScheduleForm from "../../pengurus/rat/_components/RatScheduleForm";

interface RatKelolaWorkspaceProps {
  idKoperasi: number;
  canManage?: boolean;
  canUploadDoc?: boolean;
  showAllVersions?: boolean;
}

export default function RatKelolaWorkspace({
  idKoperasi,
  canManage = true,
  canUploadDoc = true,
  showAllVersions = true,
}: RatKelolaWorkspaceProps) {
  const data = useRatData(idKoperasi);
  const [form, setForm] = useState<"buat" | "ubah" | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [conflict, setConflict] = useState<{
    payload: SimpanJadwalRatPayload;
    idempotencyKey: string;
  } | null>(null);

  const mutate = async (action: () => ReturnType<typeof buatRat>) => {
    setBusy(true);
    setMessage(null);
    const result = await action();
    setBusy(false);
    if (!result.success) {
      setMessage({ type: "error", text: result.error.message });
      return false;
    }
    setMessage({
      type: "success",
      text: result.message ?? "Perubahan RAT berhasil disimpan.",
    });
    setForm(null);
    setConflict(null);
    await data.reload();
    return true;
  };

  const simpan = async (payload: SimpanJadwalRatPayload) => {
    const token = localStorage.getItem("access_token");
    if (!token) return;
    if (form === "ubah" && data.aktif) {
      await mutate(() => ubahRat(token, idKoperasi, data.aktif!.id_rat, payload));
      return;
    }
    setBusy(true);
    setMessage(null);
    const idempotencyKey = crypto.randomUUID();
    const result = await buatRat(token, idKoperasi, payload, idempotencyKey);
    setBusy(false);
    if (!result.success && result.error.code === "RAT_TAHUN_SUDAH_ADA") {
      setConflict({ payload, idempotencyKey });
      return;
    }
    if (!result.success) {
      setMessage({ type: "error", text: result.error.message });
      return;
    }
    setMessage({
      type: "success",
      text: "Jadwal RAT berhasil dibuat dan diterbitkan.",
    });
    setForm(null);
    await data.reload();
  };

  const lanjutKonflik = async () => {
    const token = localStorage.getItem("access_token");
    if (!token || !conflict) return;
    await mutate(() =>
      buatRat(
        token,
        idKoperasi,
        { ...conflict.payload, lanjut_meski_ada: true },
        conflict.idempotencyKey,
      ),
    );
  };

  const gantiStatus = async (status: StatusRat) => {
    const token = localStorage.getItem("access_token");
    if (!token || !data.aktif) return;
    await mutate(() => ubahRat(token, idKoperasi, data.aktif!.id_rat, { status }));
  };

  const upload = async (jenis: JenisDokumenRat, file: File) => {
    const token = localStorage.getItem("access_token");
    if (!token || !data.aktif) return;
    await mutate(() =>
      unggahDokumenRat(token, idKoperasi, data.aktif!.id_rat, { jenis, file }),
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-[20px] border border-slate-200/70 bg-white p-6 shadow-[0_12px_32px_-16px_rgba(15,23,42,0.09)]">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            Administrasi rapat
          </p>
          <h2 className="mt-1 text-[20px] font-extrabold tracking-[-0.02em] text-[#0B1120]">
            Jadwal dan dokumen RAT
          </h2>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2.5">
            {data.aktif && (
              <button
                type="button"
                onClick={() => setForm("ubah")}
                className="inline-flex h-10 items-center rounded-[10px] border border-slate-200 bg-white px-4 text-xs font-semibold text-[#0B1120] hover:bg-slate-50 transition cursor-pointer"
              >
                Ubah jadwal
              </button>
            )}
            <button
              type="button"
              onClick={() => setForm("buat")}
              className="inline-flex h-10 items-center rounded-[10px] bg-[#0B1120] px-5 text-xs font-semibold text-white shadow-[0_8px_20px_-8px_rgba(11,17,32,0.45)] hover:bg-[#172038] transition cursor-pointer"
            >
              Buat jadwal RAT
            </button>
          </div>
        )}
      </div>

      {message && (
        <p
          role="alert"
          className={`rounded-[14px] border px-4 py-3 text-xs font-medium ${
            message.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {message.text}
        </p>
      )}

      {conflict && (
        <div
          role="alertdialog"
          aria-labelledby="konflik-rat"
          className="rounded-[18px] border border-amber-300 bg-amber-50 p-5 shadow-xs"
        >
          <h2 id="konflik-rat" className="font-bold text-amber-950">
            Sudah ada RAT aktif untuk tahun {conflict.payload.tahun_buku}
          </h2>
          <p className="mt-1 text-xs text-amber-900">
            Melanjutkan akan membatalkan jadwal aktif sebelumnya dan menerbitkan
            jadwal baru.
          </p>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => setConflict(null)}
              className="rounded-[10px] border border-amber-300 bg-white px-3.5 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100 cursor-pointer"
            >
              Kembali
            </button>
            <button
              type="button"
              onClick={() => void lanjutKonflik()}
              disabled={busy}
              className="rounded-[10px] bg-amber-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-950 cursor-pointer"
            >
              Lanjut dan ganti jadwal
            </button>
          </div>
        </div>
      )}

      {canManage && form && (
        <RatScheduleForm
          initial={form === "ubah" ? data.aktif : null}
          tahunAwal={(data.aktif?.tahun_buku ?? new Date().getFullYear()) + 1}
          busy={busy}
          onCancel={() => setForm(null)}
          onSubmit={simpan}
        />
      )}

      {data.loading ? (
        <div className="h-64 animate-pulse rounded-[20px] bg-slate-200/70" />
      ) : data.error ? (
        <p
          role="alert"
          className="rounded-[16px] border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
        >
          {data.error}
        </p>
      ) : !data.aktif ? (
        <div className="rounded-[20px] border border-dashed border-slate-300 bg-white p-10 text-center">
          <h2 className="font-bold text-[#0B1120]">Belum ada jadwal RAT</h2>
          <p className="mt-1.5 text-sm text-slate-500">
            {canManage
              ? "Buat jadwal untuk memberi tahu seluruh anggota."
              : "Belum ada jadwal RAT aktif yang diterbitkan pengurus."}
          </p>
        </div>
      ) : (
        <>
          <RatDetailCard rat={data.aktif} />
          {canManage && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-slate-200/70 bg-white p-5 shadow-[0_10px_28px_-16px_rgba(15,23,42,0.08)]">
              <div>
                <p className="text-sm font-bold text-[#0B1120]">
                  Kontrol status rapat
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Status selesai akan mengunci seluruh unggahan dokumen.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {data.aktif.status === "Terjadwal" && (
                  <button
                    type="button"
                    onClick={() => void gantiStatus("Berlangsung")}
                    className="rounded-[10px] border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition cursor-pointer"
                  >
                    Mulai rapat
                  </button>
                )}
                {data.aktif.status === "Berlangsung" && (
                  <button
                    type="button"
                    onClick={() => void gantiStatus("Selesai")}
                    className="rounded-[10px] bg-[#0B1120] px-4 py-2 text-xs font-semibold text-white hover:bg-[#172038] transition cursor-pointer"
                  >
                    Tandai selesai
                  </button>
                )}
                {!["Selesai", "Dibatalkan"].includes(data.aktif.status) && (
                  <button
                    type="button"
                    onClick={() => void gantiStatus("Dibatalkan")}
                    className="rounded-[10px] border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 transition cursor-pointer"
                  >
                    Batalkan RAT
                  </button>
                )}
              </div>
            </div>
          )}
          {canUploadDoc && (
            <RatUploadPanel
              rat={data.aktif}
              peran="Pengurus"
              jenis={["LPJ", "Rencana Anggaran"]}
              disabledReason={
                ["Selesai", "Dibatalkan"].includes(data.aktif.status)
                  ? "Dokumen terkunci karena RAT telah selesai atau dibatalkan."
                  : null
              }
              onUpload={upload}
            />
          )}
          <RatDocuments
            rat={data.aktif}
            idKoperasi={idKoperasi}
            tampilkanSemuaVersi={showAllVersions}
          />
          <RatHistory rows={data.aktif.riwayat} />
        </>
      )}
    </div>
  );
}
