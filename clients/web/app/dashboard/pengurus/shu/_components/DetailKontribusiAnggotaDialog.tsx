"use client";

import { useEffect, useRef, useState } from "react";
import { fetchDetailKontribusiAnggotaShu } from "@/lib/shu";
import type {
  DetailKontribusiAnggotaShu,
  KontribusiAnggotaShu,
  PeriodeShu,
} from "@/types/shu";

const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export default function DetailKontribusiAnggotaDialog({
  selected,
  idKoperasi,
  periode,
  trigger,
  onClose,
}: {
  selected: KontribusiAnggotaShu | null;
  idKoperasi: number;
  periode: PeriodeShu;
  trigger: HTMLElement | null;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [detail, setDetail] = useState<DetailKontribusiAnggotaShu | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selected) return;
    dialog.current?.showModal();
    closeButton.current?.focus();
    const token = localStorage.getItem("access_token");
    if (!token) return;
    let cancelled = false;
    void fetchDetailKontribusiAnggotaShu(
      token,
      idKoperasi,
      selected.id_anggota,
      periode,
    ).then((result) => {
      if (cancelled) return;
      if (result.success) setDetail(result.data);
      else setError(result.error.message);
    });
    return () => {
      cancelled = true;
    };
  }, [selected, idKoperasi, periode]);

  const close = () => {
    dialog.current?.close();
    onClose();
    trigger?.focus();
  };

  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      className="m-auto w-[min(92vw,44rem)] rounded-[22px] border border-slate-200/80 bg-white p-0 shadow-2xl backdrop:bg-[#0B1120]/50 backdrop:backdrop-blur-[2px]"
    >
      <div className="flex items-start justify-between border-b border-slate-100 p-6">
        <div>
          <h2 className="text-base font-extrabold tracking-[-0.015em] text-[#0B1120]">
            Detail kontribusi anggota
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {selected?.nama} · {selected?.no_anggota}
          </p>
        </div>
        <button
          ref={closeButton}
          type="button"
          onClick={close}
          className="rounded-[9px] border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0B1120] hover:bg-slate-50 transition cursor-pointer"
        >
          Tutup
        </button>
      </div>
      <div className="space-y-5 p-6">
        {error ? (
          <p
            role="alert"
            className="rounded-[12px] border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700"
          >
            {error}
          </p>
        ) : !detail ? (
          <p role="status" className="text-sm text-slate-500">
            Memuat rincian…
          </p>
        ) : (
          <>
            <div className="grid gap-3.5 sm:grid-cols-2">
              <div className="rounded-[16px] border border-blue-100/70 bg-[#F4F7FF] p-4">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                  Transaksi Toko
                </h3>
                <p className="mt-2 font-mono text-lg font-bold text-[#0B1120]">
                  {rupiah.format(detail.transaksi_toko.total_nominal)}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {detail.transaksi_toko.jumlah_transaksi} transaksi
                </p>
              </div>
              <div className="rounded-[16px] border border-blue-100/70 bg-[#F4F7FF] p-4">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                  Simpanan sukarela
                </h3>
                <p className="mt-2 font-mono text-lg font-bold text-[#0B1120]">
                  {rupiah.format(detail.simpanan_sukarela.total_setoran)}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {detail.simpanan_sukarela.jumlah_setoran} setoran
                </p>
              </div>
            </div>
            <section>
              <h3 className="mb-2.5 text-sm font-bold text-[#0B1120]">
                Aktivitas per Toko
              </h3>
              {detail.unit_usaha.length === 0 ? (
                <p className="rounded-[14px] border border-dashed border-slate-200 p-5 text-center text-sm text-slate-500">
                  Tidak ada transaksi anggota pada periode ini.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 rounded-[16px] border border-slate-200/80 overflow-hidden">
                  {detail.unit_usaha.map((unit) => (
                    <li
                      key={unit.id_unit_usaha}
                      className="flex justify-between gap-4 bg-white px-4 py-3 text-sm"
                    >
                      <span>
                        <span className="font-semibold text-[#0B1120]">
                          {unit.nama_unit}
                        </span>
                        <small className="block text-xs text-slate-500">
                          {unit.jumlah_transaksi} transaksi · terakhir{" "}
                          {unit.transaksi_terakhir ?? "—"}
                        </small>
                      </span>
                      <strong className="font-mono text-[#0B1120]">
                        {rupiah.format(unit.total_nominal)}
                      </strong>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </dialog>
  );
}
