"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertBox,
  InlineSpinner,
} from "@/app/dashboard/pengurus/_components/PengurusStates";
import {
  createHakUserIstimewa,
  fetchHakUserIstimewa,
  fetchUsersAktifDropdown,
  revokeHakUserIstimewa,
} from "@/lib/hak-akses";
import {
  getCakupanPermissionInfo,
  kelompokkanPermissionByModul,
  LABEL_JENIS_ISTIMEWA,
  PERMISSION_LABEL_INDONESIA,
  validasiFormUserIstimewa,
} from "@/lib/hak-akses-helpers";
import type {
  AdminUserDropdownItem,
  HakUserIstimewaItem,
  JenisHakIstimewa,
  PermissionCatalogItem,
} from "@/types/hak-akses";

interface TabUserIstimewaProps {
  accessToken: string;
  catalog: PermissionCatalogItem[];
  canManage: boolean;
}

function tanggalHariIni(): string {
  return new Date().toISOString().slice(0, 10);
}

function badgeStatusClass(status: string): string {
  switch (status) {
    case "Aktif":
      return "bg-emerald-500 border-emerald-600 text-white font-bold";
    case "Dicabut":
      return "bg-red-600 border-red-700 text-white font-bold";
    case "Kedaluwarsa":
      return "bg-slate-200 border-slate-300 text-slate-800 font-bold";
    default:
      return "bg-slate-200 border-slate-300 text-slate-800 font-bold";
  }
}

export function TabUserIstimewa({
  accessToken,
  catalog,
  canManage,
}: TabUserIstimewaProps) {
  const [items, setItems] = useState<HakUserIstimewaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<AdminUserDropdownItem[]>([]);
  const [usersRestricted, setUsersRestricted] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("semua");
  const [confirmRevokeId, setConfirmRevokeId] = useState<number | null>(null);
  const [revokingId, setRevokingId] = useState<number | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [manualUserId, setManualUserId] = useState<string>("");
  const [kodePermission, setKodePermission] = useState<string>("");
  const [jenis, setJenis] = useState<JenisHakIstimewa>("delegasi");
  const [tanggalMulai, setTanggalMulai] = useState<string>(tanggalHariIni);
  const [tanggalSelesai, setTanggalSelesai] = useState<string>("");
  const [alasan, setAlasan] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  const [feedback, setFeedback] = useState<{
    tone: "error" | "info";
    text: string;
  } | null>(null);

  const effectiveKodePermission =
    kodePermission || catalog[0]?.kode_permission || "";

  const loadGrants = useCallback(async () => {
    const res = await fetchHakUserIstimewa(accessToken);
    if (!res.success) {
      setFeedback({ tone: "error", text: res.message });
      setItems([]);
    } else {
      setItems(res.data);
    }
    setLoading(false);
  }, [accessToken]);

  useEffect(() => {
    let active = true;
    async function initGrants() {
      const res = await fetchHakUserIstimewa(accessToken);
      if (!active) return;
      if (!res.success) {
        setFeedback({ tone: "error", text: res.message });
        setItems([]);
      } else {
        setItems(res.data);
      }
      setLoading(false);
    }
    void initGrants();
    return () => {
      active = false;
    };
  }, [accessToken]);

  useEffect(() => {
    let active = true;
    async function loadUsers() {
      const res = await fetchUsersAktifDropdown(accessToken);
      if (!active) return;
      if (!res.success) {
        setUsersRestricted(true);
        setUsers([]);
      } else {
        setUsersRestricted(false);
        setUsers(res.data);
        if (res.data.length > 0) {
          setSelectedUserId(String(res.data[0].id_user));
        }
      }
    }
    void loadUsers();
    return () => {
      active = false;
    };
  }, [accessToken]);

  const groupedCatalog = useMemo(
    () => kelompokkanPermissionByModul(catalog),
    [catalog],
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (
        statusFilter !== "semua" &&
        item.status.toLowerCase() !== statusFilter.toLowerCase()
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.nama_lengkap.toLowerCase().includes(q) ||
        (item.email?.toLowerCase().includes(q) ?? false) ||
        item.kode_permission.toLowerCase().includes(q) ||
        item.alasan.toLowerCase().includes(q) ||
        item.jenis.toLowerCase().includes(q)
      );
    });
  }, [items, search, statusFilter]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage) return;

    const rawId =
      usersRestricted || users.length === 0 ? manualUserId : selectedUserId;
    const parsedUserId = Number.parseInt(rawId.trim(), 10);
    const idUser = Number.isFinite(parsedUserId) ? parsedUserId : null;

    const validationError = validasiFormUserIstimewa({
      id_user: idUser,
      kode_permission: effectiveKodePermission,
      jenis,
      tanggal_mulai: tanggalMulai,
      tanggal_selesai: tanggalSelesai,
      alasan,
    });

    if (validationError) {
      setFeedback({ tone: "error", text: validationError });
      return;
    }

    setSubmitting(true);
    setFeedback(null);

    const res = await createHakUserIstimewa(accessToken, {
      id_user: idUser as number,
      kode_permission: effectiveKodePermission,
      tanggal_mulai: tanggalMulai,
      tanggal_selesai: tanggalSelesai.trim() ? tanggalSelesai.trim() : null,
      jenis,
      alasan: alasan.trim(),
    });

    if (!res.success) {
      setFeedback({ tone: "error", text: res.message });
    } else {
      setFeedback({
        tone: "info",
        text: `Hak istimewa (${effectiveKodePermission}) berhasil diberikan.`,
      });
      setAlasan("");
      setTanggalSelesai("");
      setShowForm(false);
      await loadGrants();
    }

    setSubmitting(false);
  }

  async function handleRevoke(idHak: number) {
    if (!canManage) return;
    setRevokingId(idHak);
    setFeedback(null);

    const res = await revokeHakUserIstimewa(accessToken, idHak);
    if (!res.success) {
      setFeedback({ tone: "error", text: res.message });
    } else {
      setConfirmRevokeId(null);
      await loadGrants();
    }

    setRevokingId(null);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Hak User Istimewa & Delegasi Sementara
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Berikan atau cabut permission berjangka (delegasi, override,
            exception, atau system) dengan alasan tercatat untuk audit trail.
          </p>
        </div>

        {canManage ? (
          <button
            type="button"
            onClick={() => {
              setShowForm((prev) => !prev);
              setFeedback(null);
            }}
            className="shrink-0 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition"
          >
            {showForm ? "Tutup Form" : "+ Beri Hak Istimewa"}
          </button>
        ) : null}
      </div>

      {!canManage ? (
        <AlertBox tone="info">
          Anda dapat melihat daftar delegasi dan hak istimewa (`hak_akses.view`),
          tetapi memerlukan permission `hak_akses.manage` untuk memberi atau
          mencabut hak istimewa.
        </AlertBox>
      ) : null}

      {feedback ? (
        <AlertBox tone={feedback.tone}>{feedback.text}</AlertBox>
      ) : null}

      {showForm && canManage ? (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
        >
          <h3 className="text-sm font-semibold text-slate-900">
            Form Pemberian Hak Istimewa / Delegasi
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="user-istimewa-target"
                className="block text-xs font-medium text-slate-700"
              >
                {usersRestricted || users.length === 0
                  ? "ID User Target"
                  : "Pengguna Target (Aktif)"}
              </label>
              {usersRestricted || users.length === 0 ? (
                <div className="space-y-1">
                  <input
                    id="user-istimewa-target"
                    type="number"
                    min={1}
                    value={manualUserId}
                    onChange={(e) => setManualUserId(e.target.value)}
                    placeholder="Masukkan ID User (contoh: 5)"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
                  />
                  {usersRestricted ? (
                    <p className="text-[11px] text-amber-700">
                      Dropdown user membutuhkan izin `user.view.all`. Masukkan
                      ID User secara manual.
                    </p>
                  ) : null}
                </div>
              ) : (
                <select
                  id="user-istimewa-target"
                  value={selectedUserId}
                  onChange={(e) => setSelectedUserId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
                >
                  {users.map((u) => (
                    <option key={u.id_user} value={u.id_user}>
                      #{u.id_user} — {u.nama_lengkap || u.username || "Tanpa Nama"}
                      {u.email ? ` (${u.email})` : ""}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="user-istimewa-perm"
                className="block text-xs font-medium text-slate-700"
              >
                Permission yang Diberikan
              </label>
              <select
                id="user-istimewa-perm"
                value={effectiveKodePermission}
                onChange={(e) => setKodePermission(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
              >
                {groupedCatalog.map((group) => (
                  <optgroup key={group.modul} label={group.label}>
                    {group.items.map((item) => {
                      const meta = PERMISSION_LABEL_INDONESIA[item.kode_permission];
                      const cakupan = getCakupanPermissionInfo(
                        item.kode_permission,
                      );
                      return (
                        <option
                          key={item.kode_permission}
                          value={item.kode_permission}
                        >
                          [{cakupan.shortLabel}] {item.kode_permission}
                          {meta ? ` — ${meta.nama}` : ""}
                        </option>
                      );
                    })}
                  </optgroup>
                ))}
              </select>
            </div>
          </div>

          {effectiveKodePermission ? (() => {
            const info = getCakupanPermissionInfo(effectiveKodePermission);
            const meta = PERMISSION_LABEL_INDONESIA[effectiveKodePermission];
            const isAnggotaReady = info.cakupan === "anggota-tugas";
            return (
              <div
                className={`rounded-lg border px-3.5 py-2.5 text-xs space-y-1 ${
                  isAnggotaReady
                    ? info.catatan
                      ? "border-sky-200 bg-sky-50 text-sky-900"
                      : "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border-amber-200 bg-amber-50 text-amber-950"
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${info.badgeClass}`}
                  >
                    {info.label}
                  </span>
                  <span className="font-semibold">
                    {meta?.nama ?? effectiveKodePermission}
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed">
                  {info.catatan ??
                    "Dapat langsung dimanfaatkan oleh anggota aktif penerima delegasi melalui menu Tugas & Wewenang di Dashboard Anggota."}
                </p>
              </div>
            );
          })() : null}

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-700">
              Jenis Hak Istimewa
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {(Object.keys(LABEL_JENIS_ISTIMEWA) as JenisHakIstimewa[]).map(
                (key) => {
                  const info = LABEL_JENIS_ISTIMEWA[key];
                  const selected = jenis === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setJenis(key)}
                      className={`rounded-lg border p-3 text-left transition ${
                        selected
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <div className="text-xs font-semibold">{info.label}</div>
                      <div
                        className={`mt-1 text-[11px] leading-snug ${
                          selected ? "text-slate-200" : "text-slate-500"
                        }`}
                      >
                        {info.deskripsi}
                      </div>
                    </button>
                  );
                },
              )}
            </div>
            <p className="text-[11px] text-slate-500">
              Keempat jenis di atas bersifat menambah izin (additive) di luar
              izin bawaan jabatan/peran. <span className="font-medium">Delegasi</span>,{" "}
              <span className="font-medium">Override</span>, dan{" "}
              <span className="font-medium">Exception</span> wajib memiliki
              tanggal selesai, sedangkan <span className="font-medium">System</span>{" "}
              dapat berlaku permanen.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="user-istimewa-mulai"
                className="block text-xs font-medium text-slate-700"
              >
                Tanggal Mulai Berlaku
              </label>
              <input
                id="user-istimewa-mulai"
                type="date"
                value={tanggalMulai}
                onChange={(e) => setTanggalMulai(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="user-istimewa-selesai"
                className="block text-xs font-medium text-slate-700"
              >
                Tanggal Selesai{" "}
                {jenis === "system" ? "(Opsional untuk System)" : "(Wajib)"}
              </label>
              <input
                id="user-istimewa-selesai"
                type="date"
                value={tanggalSelesai}
                min={tanggalMulai || undefined}
                onChange={(e) => setTanggalSelesai(e.target.value)}
                required={jenis !== "system"}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="user-istimewa-alasan"
                className="block text-xs font-medium text-slate-700"
              >
                Alasan Pemberian Hak Istimewa (min. 10 karakter)
              </label>
              <span className="text-[11px] text-slate-400">
                {alasan.trim().length} / 10+ karakter
              </span>
            </div>
            <textarea
              id="user-istimewa-alasan"
              rows={3}
              value={alasan}
              onChange={(e) => setAlasan(e.target.value)}
              placeholder="Contoh: Delegasi wewenang verifikasi pendaftaran selama sekretaris bertugas di luar kota."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 transition"
            >
              {submitting ? (
                <span
                  className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent"
                  aria-hidden="true"
                />
              ) : null}
              <span>{submitting ? "Menyimpan..." : "Simpan Hak Istimewa"}</span>
            </button>
          </div>
        </form>
      ) : null}

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama pengguna, email, permission, atau alasan..."
            className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
          />
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs">
            {(["semua", "Aktif", "Dicabut", "Kedaluwarsa"] as const).map(
              (st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    statusFilter === st
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {st === "semua" ? "Semua" : st}
                </button>
              ),
            )}
          </div>
        </div>

        {loading ? (
          <InlineSpinner label="Memuat riwayat hak user istimewa..." />
        ) : filteredItems.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            Belum ada data hak user istimewa yang sesuai dengan filter.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredItems.map((item) => {
              const jenisInfo = LABEL_JENIS_ISTIMEWA[item.jenis] ?? {
                label: item.jenis,
                badgeClass: "bg-slate-100 border-slate-200 text-slate-700",
              };
              const isAktif = item.status === "Aktif";
              const confirming = confirmRevokeId === item.id_hak;
              const isRevoking = revokingId === item.id_hak;

              return (
                <article
                  key={item.id_hak}
                  className="py-4 first:pt-1 last:pb-1 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {item.nama_lengkap || `User #${item.id_user}`}
                      </span>
                      {item.email ? (
                        <span className="text-xs text-slate-500">
                          ({item.email})
                        </span>
                      ) : null}
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${badgeStatusClass(item.status)}`}
                      >
                        {item.status}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${jenisInfo.badgeClass}`}
                      >
                        {jenisInfo.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <code className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-800">
                        {item.kode_permission}
                      </code>
                      {(() => {
                        const info = getCakupanPermissionInfo(
                          item.kode_permission,
                        );
                        return (
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${info.badgeClass}`}
                          >
                            {info.shortLabel}
                          </span>
                        );
                      })()}
                      <span className="text-slate-500">
                        Berlaku: {item.tanggal_mulai.slice(0, 10)} s.d.{" "}
                        {item.tanggal_selesai
                          ? item.tanggal_selesai.slice(0, 10)
                          : "Tanpa batas"}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600">{item.alasan}</p>

                    <p className="text-[11px] text-slate-400">
                      Diberikan oleh {item.email_pemberi || `User #${item.id_pemberi}`}{" "}
                      pada {item.created_at.slice(0, 10)}
                    </p>
                  </div>

                  {canManage && isAktif ? (
                    <div className="shrink-0 flex items-center gap-2">
                      {confirming ? (
                        <>
                          <button
                            type="button"
                            disabled={isRevoking}
                            onClick={() => void handleRevoke(item.id_hak)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50 transition"
                          >
                            {isRevoking ? (
                              <span
                                className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent"
                                aria-hidden="true"
                              />
                            ) : null}
                            <span>Konfirmasi Cabut</span>
                          </button>
                          <button
                            type="button"
                            disabled={isRevoking}
                            onClick={() => setConfirmRevokeId(null)}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 transition"
                          >
                            Batal
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRevokeId(item.id_hak)}
                          className="rounded-lg border border-red-700 bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700 transition"
                        >
                          Cabut Hak
                        </button>
                      )}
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
