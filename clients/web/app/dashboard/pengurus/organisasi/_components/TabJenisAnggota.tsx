"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AlertBox,
  InlineSpinner,
} from "@/app/dashboard/pengurus/_components/PengurusStates";
import {
  createJenisAnggota,
  deleteJenisAnggota,
  fetchJenisAnggotaDetail,
  fetchJenisAnggotaList,
  updateJenisAnggota,
} from "@/lib/organisasi";
import { validasiFormJenisAnggota } from "@/lib/organisasi-helpers";
import type {
  JenisAnggotaDetailItem,
  JenisAnggotaItem,
} from "@/types/organisasi";

interface TabJenisAnggotaProps {
  accessToken: string;
  canManageJenisAnggota: boolean;
  hakAksesHref?: string;
}

export function TabJenisAnggota({
  accessToken,
  canManageJenisAnggota,
  hakAksesHref = "/dashboard/pengurus/hak-akses",
}: TabJenisAnggotaProps) {
  const [items, setItems] = useState<JenisAnggotaItem[]>([]);
  const [detailMap, setDetailMap] = useState<
    Record<number, JenisAnggotaDetailItem>
  >({});
  const [loading, setLoading] = useState(true);

  const [showAddForm, setShowAddForm] = useState(false);
  const [namaBaru, setNamaBaru] = useState("");
  const [deskripsiBaru, setDeskripsiBaru] = useState("");
  const [urutanBaru, setUrutanBaru] = useState("1");
  const [submitting, setSubmitting] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editNama, setEditNama] = useState("");
  const [editDeskripsi, setEditDeskripsi] = useState("");
  const [editUrutan, setEditUrutan] = useState("1");
  const [editStatus, setEditStatus] = useState<"Aktif" | "Nonaktif">("Aktif");
  const [savingId, setSavingId] = useState<number | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const [feedback, setFeedback] = useState<{
    tone: "error" | "success" | "info";
    text: string;
  } | null>(null);

  const loadListAndDetails = useCallback(async () => {
    const res = await fetchJenisAnggotaList();
    if (!res.success) {
      setFeedback({ tone: "error", text: res.message });
      setItems([]);
      setLoading(false);
      return;
    }

    setItems(res.data);
    const details = await Promise.all(
      res.data.map((item) => fetchJenisAnggotaDetail(item.id_jenis_anggota)),
    );
    const nextMap: Record<number, JenisAnggotaDetailItem> = {};
    for (const d of details) {
      if (d.success && d.data) {
        nextMap[d.data.id_jenis_anggota] = d.data;
      }
    }
    setDetailMap(nextMap);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      const res = await fetchJenisAnggotaList();
      if (!active) return;
      if (!res.success) {
        setFeedback({ tone: "error", text: res.message });
        setItems([]);
        setLoading(false);
        return;
      }

      setItems(res.data);
      const details = await Promise.all(
        res.data.map((item) => fetchJenisAnggotaDetail(item.id_jenis_anggota)),
      );
      if (!active) return;
      const nextMap: Record<number, JenisAnggotaDetailItem> = {};
      for (const d of details) {
        if (d.success && d.data) {
          nextMap[d.data.id_jenis_anggota] = d.data;
        }
      }
      setDetailMap(nextMap);
      setLoading(false);
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!canManageJenisAnggota) return;

    const urutanNum = Number.parseInt(urutanBaru.trim(), 10);
    const err = validasiFormJenisAnggota({
      nama_jenis: namaBaru,
      urutan: Number.isFinite(urutanNum) ? urutanNum : 0,
    });
    if (err) {
      setFeedback({ tone: "error", text: err });
      return;
    }

    setSubmitting(true);
    setFeedback(null);

    const res = await createJenisAnggota(accessToken, {
      nama_jenis: namaBaru.trim(),
      deskripsi: deskripsiBaru.trim() ? deskripsiBaru.trim() : null,
      urutan: urutanNum,
    });

    if (!res.success) {
      setFeedback({ tone: "error", text: res.message });
    } else {
      setFeedback({
        tone: "success",
        text: `Jenis anggota "${res.data.nama_jenis}" berhasil dibuat.`,
      });
      setNamaBaru("");
      setDeskripsiBaru("");
      setUrutanBaru("1");
      setShowAddForm(false);
      await loadListAndDetails();
    }

    setSubmitting(false);
  }

  function startEdit(item: JenisAnggotaItem) {
    setEditingId(item.id_jenis_anggota);
    setEditNama(item.nama_jenis);
    setEditDeskripsi(item.deskripsi ?? "");
    setEditUrutan(String(item.urutan));
    setEditStatus(item.status === "Nonaktif" ? "Nonaktif" : "Aktif");
    setConfirmDeleteId(null);
    setFeedback(null);
  }

  async function handleSaveEdit(id: number) {
    if (!canManageJenisAnggota) return;
    const urutanNum = Number.parseInt(editUrutan.trim(), 10);
    const err = validasiFormJenisAnggota({
      nama_jenis: editNama,
      urutan: Number.isFinite(urutanNum) ? urutanNum : 0,
    });
    if (err) {
      setFeedback({ tone: "error", text: err });
      return;
    }

    setSavingId(id);
    setFeedback(null);

    const res = await updateJenisAnggota(accessToken, id, {
      nama_jenis: editNama.trim(),
      deskripsi: editDeskripsi.trim() ? editDeskripsi.trim() : null,
      urutan: urutanNum,
      status: editStatus,
    });

    if (!res.success) {
      setFeedback({ tone: "error", text: res.message });
    } else {
      setEditingId(null);
      setFeedback({
        tone: "success",
        text: `Jenis anggota "${res.data.nama_jenis}" berhasil diperbarui.`,
      });
      await loadListAndDetails();
    }

    setSavingId(null);
  }

  async function handleDelete(id: number) {
    if (!canManageJenisAnggota) return;
    setDeletingId(id);
    setFeedback(null);

    const res = await deleteJenisAnggota(accessToken, id);
    if (!res.success) {
      setFeedback({ tone: "error", text: res.message });
    } else {
      setConfirmDeleteId(null);
      setFeedback({
        tone: "info",
        text: "Jenis anggota dinonaktifkan.",
      });
      await loadListAndDetails();
    }

    setDeletingId(null);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Pengelolaan Jenis Keanggotaan
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Kelola kategori keanggotaan koperasi. Untuk mengatur permission per
            jenis anggota, gunakan menu Hak Akses (RBAC).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            href={hakAksesHref}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
          >
            Atur Permission →
          </Link>
          {canManageJenisAnggota ? (
            <button
              type="button"
              onClick={() => {
                setShowAddForm((prev) => !prev);
                setFeedback(null);
              }}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition"
            >
              {showAddForm ? "Tutup Form" : "+ Tambah Jenis"}
            </button>
          ) : null}
        </div>
      </div>

      {!canManageJenisAnggota ? (
        <AlertBox tone="info">
          Anda dapat melihat daftar jenis keanggotaan aktif, tetapi memerlukan
          permission <code>jenis_anggota.manage</code> untuk menambah, mengubah,
          atau menonaktifkan jenis anggota.
        </AlertBox>
      ) : null}

      {feedback ? (
        <AlertBox tone={feedback.tone}>{feedback.text}</AlertBox>
      ) : null}

      {showAddForm && canManageJenisAnggota ? (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
        >
          <h3 className="text-sm font-semibold text-slate-900">
            Form Jenis Anggota Baru
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-5 space-y-1.5">
              <label
                htmlFor="jenis-nama-baru"
                className="block text-xs font-medium text-slate-700"
              >
                Nama Jenis Anggota
              </label>
              <input
                id="jenis-nama-baru"
                type="text"
                value={namaBaru}
                onChange={(e) => setNamaBaru(e.target.value)}
                placeholder="Contoh: Anggota Luar Biasa"
                required
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
              />
            </div>

            <div className="md:col-span-5 space-y-1.5">
              <label
                htmlFor="jenis-deskripsi-baru"
                className="block text-xs font-medium text-slate-700"
              >
                Deskripsi (opsional)
              </label>
              <input
                id="jenis-deskripsi-baru"
                type="text"
                value={deskripsiBaru}
                onChange={(e) => setDeskripsiBaru(e.target.value)}
                placeholder="Keterangan syarat atau hak kategori ini"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
              />
            </div>

            <div className="md:col-span-2 space-y-1.5">
              <label
                htmlFor="jenis-urutan-baru"
                className="block text-xs font-medium text-slate-700"
              >
                Urutan
              </label>
              <input
                id="jenis-urutan-baru"
                type="number"
                min={1}
                value={urutanBaru}
                onChange={(e) => setUrutanBaru(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {submitting ? (
                <span
                  className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent"
                  aria-hidden="true"
                />
              ) : null}
              <span>{submitting ? "Menyimpan..." : "Simpan Jenis"}</span>
            </button>
          </div>
        </form>
      ) : null}

      {loading ? (
        <InlineSpinner label="Memuat daftar jenis keanggotaan..." />
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          Belum ada jenis anggota berstatus Aktif yang terdaftar.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const detail = detailMap[item.id_jenis_anggota];
            const isEditing = editingId === item.id_jenis_anggota;
            const isSaving = savingId === item.id_jenis_anggota;
            const confirming = confirmDeleteId === item.id_jenis_anggota;
            const isDeleting = deletingId === item.id_jenis_anggota;

            return (
              <article
                key={item.id_jenis_anggota}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
              >
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">
                        {item.nama_jenis}
                      </h3>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                          item.status === "Aktif"
                            ? "border-emerald-600 bg-emerald-500 text-white"
                            : "border-slate-300 bg-slate-200 text-slate-800"
                        }`}
                      >
                        {item.status}
                      </span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-mono text-slate-600">
                        Urutan #{item.urutan}
                      </span>
                      {detail ? (
                        <span className="rounded-full bg-blue-600 border border-blue-700 px-2.5 py-0.5 text-[11px] font-bold text-white">
                          {detail.jumlah_anggota} anggota
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-slate-600">
                      {item.deskripsi || "Tidak ada deskripsi tambahan."}
                    </p>
                  </div>

                  {canManageJenisAnggota ? (
                    <div className="shrink-0 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          isEditing ? setEditingId(null) : startEdit(item)
                        }
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
                      >
                        {isEditing ? "Tutup Edit" : "Ubah"}
                      </button>
                      {confirming ? (
                        <>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() =>
                              void handleDelete(item.id_jenis_anggota)
                            }
                            className="rounded-lg border border-rose-300 bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50"
                          >
                            {isDeleting ? "Menonaktifkan..." : "Konfirmasi"}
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
                            setConfirmDeleteId(item.id_jenis_anggota);
                            setEditingId(null);
                          }}
                          className="rounded-lg border border-red-700 bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700 transition"
                        >
                          Nonaktifkan
                        </button>
                      )}
                    </div>
                  ) : null}
                </div>

                {isEditing && canManageJenisAnggota ? (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                    <div className="md:col-span-4 space-y-1">
                      <label className="block text-[11px] font-medium text-slate-600">
                        Nama Jenis
                      </label>
                      <input
                        type="text"
                        value={editNama}
                        onChange={(e) => setEditNama(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                    <div className="md:col-span-4 space-y-1">
                      <label className="block text-[11px] font-medium text-slate-600">
                        Deskripsi
                      </label>
                      <input
                        type="text"
                        value={editDeskripsi}
                        onChange={(e) => setEditDeskripsi(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                    <div className="md:col-span-2 space-y-1">
                      <label className="block text-[11px] font-medium text-slate-600">
                        Urutan
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={editUrutan}
                        onChange={(e) => setEditUrutan(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                    <div className="md:col-span-2 space-y-1">
                      <label className="block text-[11px] font-medium text-slate-600">
                        Status
                      </label>
                      <select
                        value={editStatus}
                        onChange={(e) =>
                          setEditStatus(
                            e.target.value === "Nonaktif"
                              ? "Nonaktif"
                              : "Aktif",
                          )
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      >
                        <option value="Aktif">Aktif</option>
                        <option value="Nonaktif">Nonaktif</option>
                      </select>
                    </div>
                    <div className="md:col-span-12 flex justify-end gap-2">
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() =>
                          void handleSaveEdit(item.id_jenis_anggota)
                        }
                        className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                      >
                        {isSaving ? "Menyimpan..." : "Simpan Perubahan"}
                      </button>
                    </div>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
