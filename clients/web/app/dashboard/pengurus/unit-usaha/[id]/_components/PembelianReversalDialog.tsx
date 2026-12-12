"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import type { Pembelian } from "@/types/retail";

export default function PembelianReversalDialog({ item, acting, onClose, onSubmit }: { item: Pembelian; acting: boolean; onClose: () => void; onSubmit: (reason: string) => Promise<{ ok: boolean; message?: string }> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get("alasan") ?? "").trim();
    if (!reason) return setError("Alasan pembalikan wajib diisi.");
    const result = await onSubmit(reason);
    if (!result.ok) return setError(result.message ?? "Pembalikan gagal.");
    dialog.current?.close();
  };
  return <dialog ref={dialog} onClose={onClose} className="m-auto w-[min(32rem,calc(100%-2rem))] border border-slate-300 bg-white p-0 backdrop:bg-slate-950/50"><form onSubmit={submit} className="p-5 sm:p-6"><h2 className="text-lg font-semibold">Balikkan {item.no_referensi}?</h2><p className="mt-2 text-sm text-slate-600">Transaksi asli tetap tersimpan. Stok akan berkurang dan Buku Kas mendapat baris pembalik.</p><label className="mt-5 block text-xs font-medium">Alasan<textarea autoFocus name="alasan" className="mt-1.5 min-h-24 w-full border border-slate-300 px-3 py-2 text-sm" /></label>{error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}<div className="mt-6 flex justify-end gap-2"><button type="button" disabled={acting} onClick={() => dialog.current?.close()} className="border border-slate-300 px-4 py-2 text-xs">Batal</button><button disabled={acting} className="bg-red-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-40">{acting ? "Membalik…" : "Konfirmasi pembalikan"}</button></div></form></dialog>;
}
