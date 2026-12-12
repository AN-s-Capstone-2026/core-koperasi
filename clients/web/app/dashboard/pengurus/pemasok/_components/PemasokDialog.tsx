"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import type {
  BuatPemasokInput,
  Pemasok,
  UbahPemasokInput,
} from "@/types/retail";

const INPUT_CLASS =
  "mt-1.5 w-full rounded-[10px] border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-[#0B1120] focus:ring-2 focus:ring-[#0B1120]/10";

export default function PemasokDialog({
  item,
  acting,
  onClose,
  onCreate,
  onUpdate,
}: {
  item: Pemasok | null;
  acting: boolean;
  onClose: () => void;
  onCreate: (
    value: BuatPemasokInput,
  ) => Promise<{ ok: boolean; message?: string }>;
  onUpdate: (
    id: number,
    value: UbahPemasokInput,
  ) => Promise<{ ok: boolean; message?: string }>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const nama = String(data.get("nama") ?? "").trim();
    if (!nama) return setError("Nama pemasok wajib diisi.");
    const value = {
      nama,
      alamat: String(data.get("alamat") ?? "").trim() || null,
      nomor_telepon: String(data.get("nomor_telepon") ?? "").trim() || null,
    };
    const result = item
      ? await onUpdate(item.id_pemasok, {
          ...value,
          status: String(data.get("status")) as "Aktif" | "Nonaktif",
        })
      : await onCreate(value);
    if (!result.ok) return setError(result.message ?? "Pemasok gagal disimpan.");
    dialog.current?.close();
  };

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      className="m-auto w-[min(36rem,calc(100%-2rem))] overflow-hidden rounded-[22px] border border-slate-200/80 bg-white p-0 shadow-2xl backdrop:bg-slate-950/50 backdrop:backdrop-blur-[2px]"
    >
      <form onSubmit={submit} className="p-6">
        <div className="border-b border-slate-100 pb-4">
          <h2 className="text-lg font-bold tracking-tight text-slate-900">
            {item ? "Edit Pemasok" : "Tambah Pemasok"}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Lengkapi informasi kontak dan alamat pemasok koperasi.
          </p>
        </div>

        <div className="mt-5 grid gap-4">
          <label className="text-xs font-semibold text-slate-700">
            Nama
            <input
              autoFocus
              name="nama"
              defaultValue={item?.nama ?? ""}
              className={INPUT_CLASS}
            />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Alamat
            <textarea
              name="alamat"
              defaultValue={item?.alamat ?? ""}
              className={`${INPUT_CLASS} min-h-20 resize-y`}
            />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Nomor telepon
            <input
              name="nomor_telepon"
              defaultValue={item?.nomor_telepon ?? ""}
              className={INPUT_CLASS}
            />
          </label>
          {item && (
            <label className="text-xs font-semibold text-slate-700">
              Status
              <select
                name="status"
                defaultValue={item.status}
                className={INPUT_CLASS}
              >
                <option>Aktif</option>
                <option>Nonaktif</option>
              </select>
            </label>
          )}
        </div>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-[12px] border border-rose-200/80 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700"
          >
            {error}
          </p>
        )}

        <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className="rounded-[10px] border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            disabled={acting}
            className="rounded-[10px] bg-[#0B1120] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-slate-800 disabled:opacity-40"
          >
            {acting ? "Menyimpan…" : "Simpan"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
