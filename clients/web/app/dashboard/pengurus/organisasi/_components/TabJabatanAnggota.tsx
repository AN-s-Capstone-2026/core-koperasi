"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertBox,
  InlineSpinner,
} from "@/app/dashboard/pengurus/_components/PengurusStates";
import {
  createJabatanAnggota,
  deleteJabatanAnggota,
  fetchAnggotaAktifDropdown,
  fetchJabatanAnggotaList,
  updateJabatanAnggota,
} from "@/lib/organisasi";
import { validasiFormJabatanAnggota } from "@/lib/organisasi-helpers";
import type {
  AnggotaDropdownItem,
  JabatanAnggotaRecord,
  StrukturalOrganisasiItem,
} from "@/types/organisasi";

interface TabJabatanAnggotaProps {
  accessToken: string;
  idKoperasi: number;
  canAssignJabatan: boolean;
  struktural: StrukturalOrganisasiItem[];
}

function tanggalHariIni(): string {
  return new Date().toISOString().slice(0, 10);
}

function badgeStatusJabatan(status: string): string {
  switch (status) {
    case "Aktif":
      return "border-emerald-600 bg-emerald-500 text-white font-bold";
    case "Selesai":
      return "border-slate-300 bg-slate-200 text-slate-800 font-bold";
    case "Dibatalkan":
      return "border-red-700 bg-red-600 text-white font-bold";
    default:
      return "border-slate-300 bg-slate-200 text-slate-800 font-bold";
  }
}

export function TabJabatanAnggota({
  accessToken,
  idKoperasi,
  canAssignJabatan,
  struktural,
}: TabJabatanAnggotaProps) {
  const strukturalAktif = useMemo(
    () => struktural.filter((s) => s.status === "Aktif"),
    [struktural],
  );

  const [items, setItems] = useState<JabatanAnggotaRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState<string>("");
  const [jabatanFilter, setJabatanFilter] = useState<number>(0);

  const [anggotaList, setAnggotaList] = useState<AnggotaDropdownItem[]>([]);
  const [anggotaRestricted, setAnggotaRestricted] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [selectedAnggotaId, setSelectedAnggotaId] = useState<string>("");
  const [manualAnggotaId, setManualAnggotaId] = useState<string>("");
  const [selectedJabatanId, setSelectedJabatanId] = useState<string>("");
  const [periodeMulai, setPeriodeMulai] = useState<string>(tanggalHariIni);
  const [periodeSelesai, setPeriodeSelesai] = useState<string>("");
  const [noSk, setNoSk] = useState<string>("");
  const [tanggalSk, setTanggalSk] = useState<string>(tanggalHariIni);
  const [submitting, setSubmitting] = useState(false);

  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editNoSk, setEditNoSk] = useState<string>("");
  const [editMulai, setEditMulai] = useState<string>("");
  const [editSelesai, setEditSelesai] = useState<string>("");
  const [editStatus, setEditStatus] = useState<
    "Aktif" | "Selesai" | "Dibatalkan"
  >("Aktif");
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const [confirmCopotKey, setConfirmCopotKey] = useState<string | null>(null);
  const [copotKey, setCopotKey] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<{
    tone: "error" | "success" | "info";
    text: string;
  } | null>(null);

  const effectiveJabatanId =
    selectedJabatanId ||
    (strukturalAktif[0] ? String(strukturalAktif[0].id_jabatan) : "");

  const reloadList = useCallback(
    async (statusVal: string, idJabVal: number) => {
      const res = await fetchJabatanAnggotaList({
        status: statusVal || undefined,
        id_jabatan: idJabVal || undefined,
        page: 1,
        limit: 50,
      });
      if (!res.success) {
        setFeedback({ tone: "error", text: res.message });
        setItems([]);
        setTotal(0);
      } else {
        setItems(res.data);
        setTotal(res.meta?.total ?? res.data.length);
      }
      setLoading(false);
    },
    [],
  );

  useEffect(() => {
    let active = true;
    async function init() {
      const res = await fetchJabatanAnggotaList({
        status: statusFilter || undefined,
        id_jabatan: jabatanFilter || undefined,
        page: 1,
        limit: 50,
      });
      if (!active) return;
      if (!res.success) {
        setFeedback({ tone: "error", text: res.message });
        setItems([]);
        setTotal(0);
      } else {
        setItems(res.data);
        setTotal(res.meta?.total ?? res.data.length);
      }
      setLoading(false);
    }
    void init();
    return () => {
      active = false;
    };
  }, [statusFilter, jabatanFilter]);

  useEffect(() => {
    let active = true;
    async function loadAnggota() {
      const res = await fetchAnggotaAktifDropdown(accessToken, idKoperasi);
      if (!active) return;
      if (!res.success) {
        setAnggotaRestricted(true);
        setAnggotaList([]);
      } else {
        setAnggotaRestricted(false);
        setAnggotaList(res.data);
        if (res.data.length > 0) {
          setSelectedAnggotaId(String(res.data[0].id_anggota));
        }
      }
    }
    void loadAnggota();
    return () => {
      active = false;
    };
  }, [accessToken, idKoperasi]);

  async function handleAssignSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canAssignJabatan) return;

    const rawAnggota =
      anggotaRestricted || anggotaList.length === 0
        ? manualAnggotaId
        : selectedAnggotaId;
    const idAnggota = Number.parseInt(rawAnggota.trim(), 10);
    const idJabatan = Number.parseInt(effectiveJabatanId, 10);

    const validationError = validasiFormJabatanAnggota({
      id_anggota: Number.isFinite(idAnggota) ? idAnggota : null,
      id_jabatan: Number.isFinite(idJabatan) ? idJabatan : null,
      periode_mulai: periodeMulai,
      periode_selesai: periodeSelesai,
      no_sk: noSk,
      tanggal_sk: tanggalSk,
    });

    if (validationError) {
      setFeedback({ tone: "error", text: validationError });
      return;
    }

    setSubmitting(true);
    setFeedback(null);

    const res = await createJabatanAnggota(accessToken, idKoperasi, idAnggota, {
      id_anggota: idAnggota,
      id_jabatan: idJabatan,
      periode_mulai: periodeMulai,
      periode_selesai: periodeSelesai.trim() ? periodeSelesai.trim() : null,
      no_sk: noSk.trim(),
      tanggal_sk: tanggalSk,
    });

    if (!res.success) {
      setFeedback({ tone: "error", text: res.message });
    } else {
      setFeedback({
        tone: "success",
        text: "Penugasan jabatan pengurus berhasil disimpan (menunggu ratifikasi rapat).",
      });
      setNoSk("");
      setPeriodeSelesai("");
      setShowForm(false);
      await reloadList(statusFilter, jabatanFilter);
    }

    setSubmitting(false);
  }

  function startEdit(item: JabatanAnggotaRecord) {
    const key = `${item.id_anggota}-${item.id_jabatan}`;
    setEditingKey(key);
    setEditNoSk(item.no_sk);
    setEditMulai(item.periode_mulai.slice(0, 10));
    setEditSelesai(item.periode_selesai ? item.periode_selesai.slice(0, 10) : "");
    setEditStatus(
      item.status === "Selesai"
        ? "Selesai"
        : item.status === "Dibatalkan"
          ? "Dibatalkan"
          : "Aktif",
    );
    setConfirmCopotKey(null);
    setFeedback(null);
  }

  async function handleSaveEdit(idAnggota: number, idJabatan: number) {
    if (!canAssignJabatan) return;
    if (editSelesai.trim() && editMulai && editSelesai.trim() < editMulai) {
      setFeedback({
        tone: "error",
        text: "Periode selesai tidak boleh lebih awal dari periode mulai.",
      });
      return;
    }

    const key = `${idAnggota}-${idJabatan}`;
    setSavingKey(key);
    setFeedback(null);

    const res = await updateJabatanAnggota(
      accessToken,
      idKoperasi,
      idAnggota,
      idJabatan,
      {
        periode_mulai: editMulai || undefined,
        periode_selesai: editSelesai.trim() ? editSelesai.trim() : null,
        no_sk: editNoSk.trim() || undefined,
        status: editStatus,
      },
    );

    if (!res.success) {
      setFeedback({ tone: "error", text: res.message });
    } else {
      setEditingKey(null);
      setFeedback({
        tone: "success",
        text: "Data penugasan jabatan berhasil diperbarui.",
      });
      await reloadList(statusFilter, jabatanFilter);
    }

    setSavingKey(null);
  }

  async function handleCopot(idAnggota: number, idJabatan: number) {
    if (!canAssignJabatan) return;
    const key = `${idAnggota}-${idJabatan}`;
    setCopotKey(key);
    setFeedback(null);

    const res = await deleteJabatanAnggota(
      accessToken,
      idKoperasi,
      idAnggota,
      idJabatan,
    );
    if (!res.success) {
      setFeedback({ tone: "error", text: res.message });
    } else {
      setConfirmCopotKey(null);
      setFeedback({
        tone: "info",
        text: "Jabatan dicopot, menunggu ratifikasi rapat anggota.",
      });
      await reloadList(statusFilter, jabatanFilter);
    }

    setCopotKey(null);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Penugasan Jabatan Anggota (Pengurus)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Angkat anggota aktif ke jabatan struktural, perbarui masa bakti,
            atau copot jabatan dengan jejak keputusan rapat.
          </p>
        </div>

        {canAssignJabatan ? (
          <button
            type="button"
            disabled={strukturalAktif.length === 0}
            onClick={() => {
              setShowForm((prev) => !prev);
              setFeedback(null);
            }}
            className="shrink-0 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 transition"
          >
            {showForm ? "Tutup Form" : "+ Angkat Pengurus"}
          </button>
        ) : null}
      </div>

      {!canAssignJabatan ? (
        <AlertBox tone="info">
          Anda dapat melihat daftar penugasan jabatan anggota, tetapi
          memerlukan permission <code>jabatan_anggota.assign</code> untuk
          mengangkat, mengubah, atau mencopot jabatan.
        </AlertBox>
      ) : null}

      {strukturalAktif.length === 0 ? (
        <AlertBox tone="info">
          Belum ada jabatan struktural berstatus Aktif. Tambahkan jabatan pada
          tab <strong>Struktur Organisasi</strong> terlebih dahulu sebelum
          mengangkat pengurus.
        </AlertBox>
      ) : null}

      {feedback ? (
        <AlertBox tone={feedback.tone}>{feedback.text}</AlertBox>
      ) : null}

      {showForm && canAssignJabatan ? (
        <form
          onSubmit={handleAssignSubmit}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
        >
          <h3 className="text-sm font-semibold text-slate-900">
            Form Pengangkatan Jabatan Pengurus
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="jabatan-anggota-member"
                className="block text-xs font-medium text-slate-700"
              >
                {anggotaRestricted || anggotaList.length === 0
                  ? "ID Anggota Aktif"
                  : "Pilih Anggota Aktif"}
              </label>
              {anggotaRestricted || anggotaList.length === 0 ? (
                <div className="space-y-1">
                  <input
                    id="jabatan-anggota-member"
                    type="number"
                    min={1}
                    value={manualAnggotaId}
                    onChange={(e) => setManualAnggotaId(e.target.value)}
                    placeholder="Contoh: 1"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
                  />
                  {anggotaRestricted ? (
                    <p className="text-[11px] text-slate-500">
                      Dropdown anggota membutuhkan izin{" "}
                      <code>anggota.view.all</code>. Masukkan ID Anggota secara
                      manual.
                    </p>
                  ) : null}
                </div>
              ) : (
                <select
                  id="jabatan-anggota-member"
                  value={selectedAnggotaId}
                  onChange={(e) => setSelectedAnggotaId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
                >
                  {anggotaList.map((a) => (
                    <option key={a.id_anggota} value={a.id_anggota}>
                      {a.no_anggota} — {a.nama} ({a.nama_jenis})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="jabatan-anggota-posisi"
                className="block text-xs font-medium text-slate-700"
              >
                Jabatan Struktural
              </label>
              <select
                id="jabatan-anggota-posisi"
                value={effectiveJabatanId}
                onChange={(e) => setSelectedJabatanId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
              >
                {strukturalAktif.map((j) => (
                  <option key={j.id_jabatan} value={j.id_jabatan}>
                    {j.nama_jabatan}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="jabatan-anggota-mulai"
                className="block text-xs font-medium text-slate-700"
              >
                Periode Mulai
              </label>
              <input
                id="jabatan-anggota-mulai"
                type="date"
                value={periodeMulai}
                onChange={(e) => setPeriodeMulai(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="jabatan-anggota-selesai"
                className="block text-xs font-medium text-slate-700"
              >
                Periode Selesai (kosongkan jika masih menjabat aktif)
              </label>
              <input
                id="jabatan-anggota-selesai"
                type="date"
                min={periodeMulai || undefined}
                value={periodeSelesai}
                onChange={(e) => setPeriodeSelesai(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="jabatan-anggota-nosk"
                className="block text-xs font-medium text-slate-700"
              >
                Nomor SK Pengangkatan
              </label>
              <input
                id="jabatan-anggota-nosk"
                type="text"
                value={noSk}
                onChange={(e) => setNoSk(e.target.value)}
                placeholder="Contoh: SK-PENG/2026/001"
                required
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="jabatan-anggota-tglsk"
                className="block text-xs font-medium text-slate-700"
              >
                Tanggal SK
              </label>
              <input
                id="jabatan-anggota-tglsk"
                type="date"
                value={tanggalSk}
                onChange={(e) => setTanggalSk(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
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
              <span>{submitting ? "Menyimpan..." : "Simpan Penugasan"}</span>
            </button>
          </div>
        </form>
      ) : null}

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs">
              {(
                [
                  { id: "", label: "Semua" },
                  { id: "Aktif", label: "Aktif" },
                  { id: "Selesai", label: "Selesai" },
                  { id: "Dibatalkan", label: "Dibatalkan" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id || "semua"}
                  type="button"
                  onClick={() => {
                    setLoading(true);
                    setStatusFilter(opt.id);
                  }}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    statusFilter === opt.id
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <select
              value={jabatanFilter}
              onChange={(e) => {
                setLoading(true);
                setJabatanFilter(Number(e.target.value));
              }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
            >
              <option value={0}>Semua Jabatan</option>
              {struktural.map((j) => (
                <option key={j.id_jabatan} value={j.id_jabatan}>
                  {j.nama_jabatan}
                </option>
              ))}
            </select>
          </div>

          <span className="text-[11px] font-mono text-slate-500">
            Total: {total} penugasan
          </span>
        </div>

        {loading ? (
          <InlineSpinner label="Memuat daftar penugasan jabatan anggota..." />
        ) : items.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            Belum ada penugasan jabatan anggota untuk filter ini.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((item) => {
              const key = `${item.id_anggota}-${item.id_jabatan}`;
              const isEditing = editingKey === key;
              const isSaving = savingKey === key;
              const confirmingCopot = confirmCopotKey === key;
              const isCopoting = copotKey === key;

              return (
                <article key={key} className="py-4 first:pt-1 last:pb-1 space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {item.nama_lengkap}
                        </span>
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                          {item.nama_jabatan}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${badgeStatusJabatan(item.status)}`}
                        >
                          {item.status}
                        </span>
                        {item.status_ratifikasi ? (
                          <span className="rounded-full border border-blue-700 bg-blue-600 px-2.5 py-0.5 text-[10px] font-bold text-white">
                            Ratifikasi: {item.status_ratifikasi}
                          </span>
                        ) : null}
                      </div>

                      <p className="text-xs text-slate-600">
                        SK: <span className="font-mono">{item.no_sk}</span> •
                        Periode: {item.periode_mulai.slice(0, 10)} s.d.{" "}
                        {item.periode_selesai
                          ? item.periode_selesai.slice(0, 10)
                          : "Masih Menjabat"}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        ID Anggota #{item.id_anggota} • ID Jabatan #
                        {item.id_jabatan}
                      </p>
                    </div>

                    {canAssignJabatan ? (
                      <div className="shrink-0 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            isEditing ? setEditingKey(null) : startEdit(item)
                          }
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
                        >
                          {isEditing ? "Tutup Edit" : "Ubah"}
                        </button>
                        {item.status === "Aktif" ? (
                          confirmingCopot ? (
                            <>
                              <button
                                type="button"
                                disabled={isCopoting}
                                onClick={() =>
                                  void handleCopot(
                                    item.id_anggota,
                                    item.id_jabatan,
                                  )
                                }
                                className="rounded-lg border border-rose-300 bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50"
                              >
                                {isCopoting
                                  ? "Mencopot..."
                                  : "Konfirmasi Copot"}
                              </button>
                              <button
                                type="button"
                                disabled={isCopoting}
                                onClick={() => setConfirmCopotKey(null)}
                                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                              >
                                Batal
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmCopotKey(key);
                                setEditingKey(null);
                              }}
                              className="rounded-lg border border-red-700 bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700 transition"
                            >
                              Copot Jabatan
                            </button>
                          )
                        ) : null}
                      </div>
                    ) : null}
                  </div>

                  {isEditing && canAssignJabatan ? (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-slate-600">
                          No. SK
                        </label>
                        <input
                          type="text"
                          value={editNoSk}
                          onChange={(e) => setEditNoSk(e.target.value)}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-slate-600">
                          Periode Mulai
                        </label>
                        <input
                          type="date"
                          value={editMulai}
                          onChange={(e) => setEditMulai(e.target.value)}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-slate-600">
                          Periode Selesai
                        </label>
                        <input
                          type="date"
                          value={editSelesai}
                          min={editMulai || undefined}
                          onChange={(e) => setEditSelesai(e.target.value)}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11px] font-medium text-slate-600">
                          Status
                        </label>
                        <select
                          value={editStatus}
                          onChange={(e) =>
                            setEditStatus(
                              e.target.value as
                                | "Aktif"
                                | "Selesai"
                                | "Dibatalkan",
                            )
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        >
                          <option value="Aktif">Aktif</option>
                          <option value="Selesai">Selesai</option>
                          <option value="Dibatalkan">Dibatalkan</option>
                        </select>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() =>
                            void handleSaveEdit(item.id_anggota, item.id_jabatan)
                          }
                          className="flex-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                        >
                          {isSaving ? "Menyimpan..." : "Simpan"}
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
    </div>
  );
}
