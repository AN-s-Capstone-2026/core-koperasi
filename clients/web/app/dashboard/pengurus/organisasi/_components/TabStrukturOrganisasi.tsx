"use client";

import { useMemo, useState } from "react";
import { AlertBox } from "@/app/dashboard/pengurus/_components/PengurusStates";
import {
  createStruktural,
  deleteStruktural,
  updateStruktural,
} from "@/lib/organisasi";
import { jabatanTersediaUntukStruktural } from "@/lib/organisasi-helpers";
import type {
  JabatanKatalogItem,
  StrukturalOrganisasiItem,
} from "@/types/organisasi";

interface TabStrukturOrganisasiProps {
  accessToken: string;
  canManageStruktural: boolean;
  struktural: StrukturalOrganisasiItem[];
  katalogJabatan: JabatanKatalogItem[];
  onRefresh: () => Promise<void>;
}

export function TabStrukturOrganisasi({
  accessToken,
  canManageStruktural,
  struktural,
  katalogJabatan,
  onRefresh,
}: TabStrukturOrganisasiProps) {
  const tersedia = useMemo(
    () => jabatanTersediaUntukStruktural(katalogJabatan, struktural),
    [katalogJabatan, struktural],
  );

  const [selectedAddId, setSelectedAddId] = useState<string>("");
  const [urutanBaru, setUrutanBaru] = useState<string>("");
  const [submittingAdd, setSubmittingAdd] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editUrutan, setEditUrutan] = useState<string>("");
  const [editStatus, setEditStatus] = useState<"Aktif" | "Nonaktif">("Aktif");
  const [savingId, setSavingId] = useState<number | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const [feedback, setFeedback] = useState<{
    tone: "error" | "success" | "info";
    text: string;
  } | null>(null);

  const effectiveAddId =
    selectedAddId && tersedia.some((j) => String(j.id_jabatan) === selectedAddId)
      ? selectedAddId
      : tersedia[0]
        ? String(tersedia[0].id_jabatan)
        : "";

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!canManageStruktural || !effectiveAddId) return;

    const idJabatan = Number.parseInt(effectiveAddId, 10);
    const parsedUrutan = urutanBaru.trim()
      ? Number.parseInt(urutanBaru.trim(), 10)
      : null;

    if (
      urutanBaru.trim() &&
      (!Number.isFinite(parsedUrutan) || (parsedUrutan ?? 0) < 1)
    ) {
      setFeedback({
        tone: "error",
        text: "Urutan tampil harus berupa angka bulat positif.",
      });
      return;
    }

    setSubmittingAdd(true);
    setFeedback(null);

    const res = await createStruktural(accessToken, {
      id_jabatan: idJabatan,
      urutan: parsedUrutan,
    });

    if (!res.success) {
      setFeedback({ tone: "error", text: res.message });
    } else {
      setUrutanBaru("");
      setSelectedAddId("");
      setFeedback({
        tone: "success",
        text: `Jabatan "${res.data.nama_jabatan}" berhasil ditambahkan ke struktur organisasi.`,
      });
      await onRefresh();
    }

    setSubmittingAdd(false);
  }

  function startEdit(item: StrukturalOrganisasiItem) {
    setEditingId(item.id_jabatan);
    setEditUrutan(item.urutan !== null ? String(item.urutan) : "");
    setEditStatus(item.status === "Nonaktif" ? "Nonaktif" : "Aktif");
    setConfirmDeleteId(null);
    setFeedback(null);
  }

  async function handleSaveEdit(idJabatan: number) {
    if (!canManageStruktural) return;
    const parsedUrutan = editUrutan.trim()
      ? Number.parseInt(editUrutan.trim(), 10)
      : undefined;

    if (
      editUrutan.trim() &&
      (!Number.isFinite(parsedUrutan) || (parsedUrutan ?? 0) < 1)
    ) {
      setFeedback({
        tone: "error",
        text: "Urutan tampil harus berupa angka bulat positif.",
      });
      return;
    }

    setSavingId(idJabatan);
    setFeedback(null);

    const res = await updateStruktural(accessToken, idJabatan, {
      urutan: parsedUrutan,
      status: editStatus,
    });

    if (!res.success) {
      setFeedback({ tone: "error", text: res.message });
    } else {
      setEditingId(null);
      setFeedback({
        tone: "success",
        text: `Struktur jabatan "${res.data.nama_jabatan}" diperbarui.`,
      });
      await onRefresh();
    }

    setSavingId(null);
  }

  async function handleDelete(idJabatan: number) {
    if (!canManageStruktural) return;
    setDeletingId(idJabatan);
    setFeedback(null);

    const res = await deleteStruktural(accessToken, idJabatan);
    if (!res.success) {
      setFeedback({ tone: "error", text: res.message });
    } else {
      setConfirmDeleteId(null);
      setFeedback({
        tone: "info",
        text: "Jabatan dihapus dari struktur organisasi koperasi.",
      });
      await onRefresh();
    }

    setDeletingId(null);
  }

  const strukturalIds = useMemo(
    () => new Set(struktural.map((s) => s.id_jabatan)),
    [struktural],
  );

  return (
    <div className="space-y-5">
      {!canManageStruktural ? (
        <AlertBox tone="info">
          Anda dapat melihat struktur organisasi dan katalog jabatan, tetapi
          memerlukan permission <code>struktural.manage</code> untuk menambah,
          mengubah, atau menghapus jabatan struktural.
        </AlertBox>
      ) : null}

      {feedback ? (
        <AlertBox tone={feedback.tone}>{feedback.text}</AlertBox>
      ) : null}

      {canManageStruktural ? (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
        >
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Tambah Jabatan ke Struktur Organisasi
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Aktifkan jabatan dari katalog global agar dapat diisi oleh anggota
              pengurus dan diberi hak akses RBAC.
            </p>
          </div>

          {tersedia.length === 0 ? (
            <p className="text-xs text-slate-500">
              Seluruh jabatan pada katalog global sudah terdaftar di struktur
              organisasi koperasi.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-6 space-y-1">
                <label
                  htmlFor="add-struktural-jabatan"
                  className="block text-xs font-medium text-slate-700"
                >
                  Pilih Jabatan
                </label>
                <select
                  id="add-struktural-jabatan"
                  value={effectiveAddId}
                  onChange={(e) => setSelectedAddId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
                >
                  {tersedia.map((j) => (
                    <option key={j.id_jabatan} value={j.id_jabatan}>
                      {j.nama_jabatan} (Tingkat {j.tingkat})
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3 space-y-1">
                <label
                  htmlFor="add-struktural-urutan"
                  className="block text-xs font-medium text-slate-700"
                >
                  Urutan Tampil (opsional)
                </label>
                <input
                  id="add-struktural-urutan"
                  type="number"
                  min={1}
                  value={urutanBaru}
                  onChange={(e) => setUrutanBaru(e.target.value)}
                  placeholder="Contoh: 1"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
                />
              </div>

              <div className="md:col-span-3">
                <button
                  type="submit"
                  disabled={submittingAdd || !effectiveAddId}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 transition"
                >
                  {submittingAdd ? (
                    <span
                      className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span>{submittingAdd ? "Menambahkan..." : "+ Tambah"}</span>
                </button>
              </div>
            </div>
          )}
        </form>
      ) : null}

      <section className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Struktur Organisasi Aktif Koperasi
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Jabatan yang terpasang pada struktur organisasi (`GET /struktural`)
            </p>
          </div>
          <span className="rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-mono text-slate-600">
            {struktural.length} jabatan
          </span>
        </div>

        {struktural.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Belum ada jabatan yang ditambahkan ke struktur organisasi koperasi.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {struktural.map((item) => {
              const isEditing = editingId === item.id_jabatan;
              const isSaving = savingId === item.id_jabatan;
              const confirming = confirmDeleteId === item.id_jabatan;
              const isDeleting = deletingId === item.id_jabatan;

              return (
                <div
                  key={item.id_jabatan}
                  className="px-5 py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {item.nama_jabatan}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                          item.status === "Aktif"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                            : "border-slate-200 bg-slate-100 text-slate-600"
                        }`}
                      >
                        {item.status}
                      </span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-mono text-slate-600">
                        Urutan: {item.urutan ?? "—"}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      ID Jabatan #{item.id_jabatan}
                    </p>
                  </div>

                  {canManageStruktural ? (
                    isEditing ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          value={editUrutan}
                          onChange={(e) => setEditUrutan(e.target.value)}
                          placeholder="Urutan"
                          className="w-24 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        />
                        <select
                          value={editStatus}
                          onChange={(e) =>
                            setEditStatus(
                              e.target.value === "Nonaktif"
                                ? "Nonaktif"
                                : "Aktif",
                            )
                          }
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        >
                          <option value="Aktif">Aktif</option>
                          <option value="Nonaktif">Nonaktif</option>
                        </select>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => void handleSaveEdit(item.id_jabatan)}
                          className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                        >
                          {isSaving ? "Menyimpan..." : "Simpan"}
                        </button>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => setEditingId(null)}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
                        >
                          Ubah
                        </button>
                        {confirming ? (
                          <>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => void handleDelete(item.id_jabatan)}
                              className="rounded-lg border border-rose-300 bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50"
                            >
                              {isDeleting ? "Menghapus..." : "Konfirmasi Hapus"}
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                            >
                              Batal
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(item.id_jabatan);
                              setEditingId(null);
                            }}
                            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 transition"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    )
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4">
          <h3 className="text-sm font-semibold text-slate-900">
            Katalog Master Jabatan
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Referensi seluruh jabatan baku sistem (`GET /jabatan`) beserta
            tingkat hierarki.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
            <thead className="bg-slate-50/70 text-[11px] font-medium uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-2.5">Tingkat</th>
                <th className="px-5 py-2.5">Nama Jabatan</th>
                <th className="px-5 py-2.5">Deskripsi</th>
                <th className="px-5 py-2.5">Status Struktur</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {katalogJabatan.map((j) => {
                const terpasang = strukturalIds.has(j.id_jabatan);
                return (
                  <tr key={j.id_jabatan} className="hover:bg-slate-50/50">
                    <td className="px-5 py-3 font-mono text-slate-600">
                      #{j.tingkat}
                    </td>
                    <td className="px-5 py-3 font-medium text-slate-900">
                      {j.nama_jabatan}
                    </td>
                    <td className="px-5 py-3 text-slate-600">
                      {j.deskripsi || "—"}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                          terpasang
                            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                            : "border-slate-200 bg-slate-50 text-slate-500"
                        }`}
                      >
                        {terpasang ? "Terpasang" : "Belum Dipasang"}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
