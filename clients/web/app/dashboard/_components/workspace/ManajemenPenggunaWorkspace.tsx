"use client";

import { useCallback, useEffect, useState } from "react";

import {
  AlertBox,
  InlineSpinner,
} from "@/app/dashboard/pengurus/_components/PengurusStates";
import { formatTanggal, formatWaktu } from "@/app/dashboard/pengurus/_utils/format";
import {
  fetchDaftarUsers,
  fetchDetailUser,
  updateStatusUser,
} from "@/lib/admin-users";
import {
  getStatusAkunMeta,
  LABEL_STATUS_AKUN,
  STATUS_AKUN_OPSI,
  validasiUbahStatusUser,
} from "@/lib/admin-users-helpers";
import type {
  AdminUserDetail,
  AdminUserListItem,
  AdminUsersPaginationMeta,
  StatusAkunUser,
} from "@/types/admin-users";

const BATAS_PER_HALAMAN = 20;
const JEDA_CARI_MS = 300;

interface ManajemenPenggunaWorkspaceProps {
  accessToken: string;
  currentUserId?: number | null;
  permissions?: readonly string[];
}

function StatusAkunBadge({ status }: { status: string }) {
  const meta = getStatusAkunMeta(status);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
      {meta.label}
    </span>
  );
}

/**
 * Workspace manajemen akun pengguna sistem (`/users`, `/users/:id`, `PATCH /users/:id`).
 * Dipakai oleh halaman Pengurus dan menu Tugas & Wewenang Anggota.
 */
export function ManajemenPenggunaWorkspace({
  accessToken,
  currentUserId,
  permissions,
}: ManajemenPenggunaWorkspaceProps) {
  const hasPermsList = Array.isArray(permissions);
  const canView = !hasPermsList || permissions.includes("user.view.all");
  const canManage = !hasPermsList || permissions.includes("user.manage");

  const [statusFilter, setStatusFilter] = useState<StatusAkunUser | "">("");
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);

  const [items, setItems] = useState<AdminUserListItem[]>([]);
  const [meta, setMeta] = useState<AdminUsersPaginationMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [galat, setGalat] = useState<string | null>(null);

  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [nextStatus, setNextStatus] = useState<StatusAkunUser>("Aktif");
  const [savingStatus, setSavingStatus] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<{
    tone: "error" | "success";
    text: string;
  } | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      const cleaned = searchInput.trim();
      setSearchQuery((prev) => {
        if (prev !== cleaned) {
          setPage(1);
        }
        return cleaned;
      });
    }, JEDA_CARI_MS);

    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!accessToken || !canView) return;
    let cancelled = false;

    void (async () => {
      const res = await fetchDaftarUsers(accessToken, {
        status: statusFilter,
        search: searchQuery,
        page,
        limit: BATAS_PER_HALAMAN,
      });

      if (cancelled) return;

      if (!res.success) {
        setGalat(res.message);
        setItems([]);
        setMeta(null);
      } else {
        setGalat(null);
        setItems(res.data);
        setMeta(res.meta ?? null);
      }
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [accessToken, canView, statusFilter, searchQuery, page, reloadKey]);

  const tutupModal = useCallback(() => {
    setSelectedUserId(null);
    setDetail(null);
    setDetailError(null);
    setStatusFeedback(null);
  }, []);

  useEffect(() => {
    if (selectedUserId === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        tutupModal();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedUserId, tutupModal]);

  const bukaDetail = async (item: AdminUserListItem) => {
    setSelectedUserId(item.id_user);
    setDetail(null);
    setDetailError(null);
    setStatusFeedback(null);
    setLoadingDetail(true);

    const initialStatus = STATUS_AKUN_OPSI.includes(
      item.status as StatusAkunUser,
    )
      ? (item.status as StatusAkunUser)
      : "Aktif";
    setNextStatus(initialStatus);

    const res = await fetchDetailUser(accessToken, item.id_user);
    setLoadingDetail(false);

    if (!res.success) {
      setDetailError(res.message);
      return;
    }

    setDetail(res.data);
    if (STATUS_AKUN_OPSI.includes(res.data.status as StatusAkunUser)) {
      setNextStatus(res.data.status as StatusAkunUser);
    }
  };

  const handleSimpanStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail || !canManage) return;

    const validationError = validasiUbahStatusUser({
      currentUserId,
      targetUserId: detail.id_user,
      currentStatus: detail.status,
      nextStatus,
    });
    if (validationError) {
      setStatusFeedback({ tone: "error", text: validationError });
      return;
    }

    setSavingStatus(true);
    setStatusFeedback(null);

    const res = await updateStatusUser(accessToken, detail.id_user, nextStatus);
    setSavingStatus(false);

    if (!res.success) {
      setStatusFeedback({ tone: "error", text: res.message });
      return;
    }

    setDetail(res.data);
    setStatusFeedback({
      tone: "success",
      text: `Status akun #${detail.id_user} berhasil diperbarui menjadi "${res.data.status}".`,
    });
    setLoading(true);
    setReloadKey((k) => k + 1);
  };

  if (!canView) {
    return (
      <AlertBox tone="error">
        Anda tidak memiliki permission <code>user.view.all</code> untuk melihat
        daftar dan rincian akun pengguna sistem. Hubungi pengurus berwenang
        apabila Anda memerlukan akses ini.
      </AlertBox>
    );
  }

  const total = meta?.total ?? items.length;
  const totalPages = meta ? Math.max(1, Math.ceil(meta.total / meta.limit)) : 1;
  const isSelfDetail =
    detail !== null &&
    typeof currentUserId === "number" &&
    detail.id_user === currentUserId;

  return (
    <div className="space-y-6">
      {!canManage && (
        <AlertBox tone="info">
          Mode baca saja (<code>user.view.all</code>). Untuk mengubah status
          aktif, nonaktif, atau kunci akun pengguna diperlukan izin{" "}
          <code>user.manage</code>.
        </AlertBox>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Cari email, username, atau nama depan pengguna..."
            className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
          />

          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setReloadKey((k) => k + 1);
            }}
            className="self-start md:self-auto rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 transition"
          >
            ↻ Muat ulang
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Filter Status:
          </span>
          {[
            { id: "" as const, label: "Semua" },
            ...STATUS_AKUN_OPSI.map((st) => ({
              id: st,
              label: LABEL_STATUS_AKUN[st].label,
            })),
          ].map((opsi) => {
            const aktif = statusFilter === opsi.id;
            return (
              <button
                key={opsi.id || "semua"}
                type="button"
                onClick={() => {
                  if (statusFilter === opsi.id) return;
                  setLoading(true);
                  setStatusFilter(opsi.id);
                  setPage(1);
                }}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  aktif
                    ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {opsi.label}
              </button>
            );
          })}
        </div>
      </section>

      {galat && <AlertBox tone="error">{galat}</AlertBox>}

      {loading && items.length === 0 ? (
        <InlineSpinner label="Memuat daftar akun pengguna..." />
      ) : items.length === 0 ? (
        <section className="rounded-xl border border-slate-200 bg-white p-12 text-center shadow-xs">
          <h2 className="text-sm font-semibold text-slate-900">
            Tidak Ada Akun Pengguna yang Cocok
          </h2>
          <p className="mt-1.5 text-xs text-slate-500">
            {statusFilter || searchQuery
              ? "Coba ubah kata kunci pencarian atau reset filter status."
              : "Belum ada akun pengguna terdaftar."}
          </p>
        </section>
      ) : (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-6 py-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Daftar Akun Pengguna
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Pantau status akun login, verifikasi email, dan keterkaitan
                profil individu.
              </p>
            </div>
            <span className="rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-mono text-slate-600">
              {total} akun
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70">
                  <th className="px-6 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Pengguna
                  </th>
                  <th className="px-6 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Email &amp; Username
                  </th>
                  <th className="px-6 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Status Akun
                  </th>
                  <th className="px-6 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Terdaftar
                  </th>
                  <th className="px-6 py-3.5 text-right text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => {
                  const isSelf =
                    typeof currentUserId === "number" &&
                    item.id_user === currentUserId;
                  return (
                    <tr
                      key={item.id_user}
                      className="hover:bg-slate-50/60 transition"
                    >
                      <td className="px-6 py-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-slate-900">
                            {item.nama_lengkap ||
                              item.username ||
                              item.email ||
                              `User #${item.id_user}`}
                          </span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                            #{item.id_user}
                          </span>
                          {isSelf && (
                            <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-medium text-sky-800">
                              Akun Anda
                            </span>
                          )}
                        </div>
                        {!item.nama_lengkap && (
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            Profil individu belum dilengkapi
                          </p>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs text-slate-800">
                              {item.email || "—"}
                            </span>
                            {item.email ? (
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                  item.email_terverifikasi
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-amber-50 text-amber-800"
                                }`}
                              >
                                {item.email_terverifikasi
                                  ? "Terverifikasi"
                                  : "Belum Verifikasi"}
                              </span>
                            ) : null}
                          </div>
                          <p className="font-mono text-[11px] text-slate-500">
                            @{item.username || "—"}
                          </p>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <StatusAkunBadge status={item.status} />
                      </td>
                      <td className="px-6 py-4 text-xs text-slate-600 whitespace-nowrap">
                        {formatTanggal(item.created_at)}
                      </td>
                      <td className="px-6 py-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => void bukaDetail(item)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:border-slate-900 hover:bg-slate-900 hover:text-white transition"
                        >
                          Detail &amp; Status
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex flex-col gap-3 border-t border-slate-100 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11px] text-slate-500">
                Halaman {page} dari {totalPages} ({total} total akun)
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() => {
                    setLoading(true);
                    setPage((p) => Math.max(1, p - 1));
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  ← Sebelumnya
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages || loading}
                  onClick={() => {
                    setLoading(true);
                    setPage((p) => Math.min(totalPages, p + 1));
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Berikutnya →
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {selectedUserId !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              tutupModal();
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="judul-detail-user"
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                  Akun Pengguna #{selectedUserId}
                </p>
                <h3
                  id="judul-detail-user"
                  className="mt-0.5 text-base font-semibold text-slate-900"
                >
                  {detail?.nama_lengkap ||
                    detail?.username ||
                    detail?.email ||
                    "Detail Akun Pengguna"}
                </h3>
              </div>
              <button
                type="button"
                onClick={tutupModal}
                aria-label="Tutup detail pengguna"
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-sm text-slate-500 hover:bg-slate-50 hover:text-slate-900 transition"
              >
                ✕
              </button>
            </div>

            <div className="space-y-5 p-6">
              {loadingDetail ? (
                <InlineSpinner label="Memuat detail pengguna..." />
              ) : detailError ? (
                <AlertBox tone="error">{detailError}</AlertBox>
              ) : detail ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <div>
                      <p className="text-[11px] text-slate-500">
                        Status Akun Saat Ini
                      </p>
                      <div className="mt-1">
                        <StatusAkunBadge status={detail.status} />
                      </div>
                    </div>
                    <div className="text-right text-[11px] text-slate-500">
                      <p>Dibuat: {formatWaktu(detail.created_at)}</p>
                      <p>Diperbarui: {formatWaktu(detail.updated_at)}</p>
                    </div>
                  </div>

                  <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                    <div className="rounded-lg border border-slate-100 bg-slate-50/40 p-3">
                      <dt className="text-[11px] text-slate-400">Email</dt>
                      <dd className="mt-0.5 font-medium text-slate-900 break-all">
                        {detail.email || "—"}
                        {detail.email ? (
                          <span className="ml-1.5 text-[10px] font-normal text-slate-500">
                            (
                            {detail.email_terverifikasi
                              ? "Terverifikasi"
                              : "Belum Verifikasi"}
                            )
                          </span>
                        ) : null}
                      </dd>
                    </div>
                    <div className="rounded-lg border border-slate-100 bg-slate-50/40 p-3">
                      <dt className="text-[11px] text-slate-400">Username</dt>
                      <dd className="mt-0.5 font-mono font-medium text-slate-900">
                        {detail.username || "—"}
                      </dd>
                    </div>
                    <div className="rounded-lg border border-slate-100 bg-slate-50/40 p-3">
                      <dt className="text-[11px] text-slate-400">
                        NIK &amp; ID Individu
                      </dt>
                      <dd className="mt-0.5 font-mono font-medium text-slate-900">
                        {detail.nik || "—"}
                        {detail.id_individu ? ` (#${detail.id_individu})` : ""}
                      </dd>
                    </div>
                    <div className="rounded-lg border border-slate-100 bg-slate-50/40 p-3">
                      <dt className="text-[11px] text-slate-400">Kota</dt>
                      <dd className="mt-0.5 font-medium text-slate-900">
                        {detail.kota || "—"}
                      </dd>
                    </div>
                    <div className="rounded-lg border border-slate-100 bg-slate-50/40 p-3">
                      <dt className="text-[11px] text-slate-400">
                        Nomor Telepon
                      </dt>
                      <dd className="mt-0.5 font-medium text-slate-900">
                        {detail.no_telepon.length > 0
                          ? detail.no_telepon.join(", ")
                          : "—"}
                      </dd>
                    </div>
                    <div className="rounded-lg border border-slate-100 bg-slate-50/40 p-3">
                      <dt className="text-[11px] text-slate-400">
                        Jabatan Struktural Aktif
                      </dt>
                      <dd className="mt-0.5 font-medium text-slate-900">
                        {detail.jabatan.length > 0
                          ? detail.jabatan.join(", ")
                          : "Tidak ada"}
                      </dd>
                    </div>
                  </dl>

                  {canManage && (
                    <form
                      onSubmit={handleSimpanStatus}
                      className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
                    >
                      <div>
                        <h4 className="text-xs font-semibold text-slate-900">
                          Ubah Status Akun
                        </h4>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Mengubah status ke <strong>Nonaktif</strong> atau{" "}
                          <strong>Locked</strong> akan memblokir akses masuk
                          akun terkait dan tercatat pada Audit Log.
                        </p>
                      </div>

                      {isSelfDetail ? (
                        <AlertBox tone="info">
                          Anda sedang melihat akun Anda sendiri. Demi keamanan,
                          sistem tidak mengizinkan perubahan status akun sendiri.
                        </AlertBox>
                      ) : (
                        <>
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            {STATUS_AKUN_OPSI.map((opsi) => {
                              const selected = nextStatus === opsi;
                              return (
                                <button
                                  key={opsi}
                                  type="button"
                                  disabled={savingStatus}
                                  onClick={() => {
                                    setNextStatus(opsi);
                                    setStatusFeedback(null);
                                  }}
                                  className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                                    selected
                                      ? "border-slate-900 bg-slate-900 text-white"
                                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                                  } disabled:opacity-50`}
                                >
                                  {opsi}
                                </button>
                              );
                            })}
                          </div>

                          <p className="text-[11px] text-slate-500">
                            {LABEL_STATUS_AKUN[nextStatus].deskripsi}
                          </p>
                        </>
                      )}

                      {statusFeedback && (
                        <AlertBox tone={statusFeedback.tone}>
                          {statusFeedback.text}
                        </AlertBox>
                      )}

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={tutupModal}
                          className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
                        >
                          Tutup
                        </button>
                        {!isSelfDetail && (
                          <button
                            type="submit"
                            disabled={
                              savingStatus || nextStatus === detail.status
                            }
                            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 transition"
                          >
                            {savingStatus ? "Menyimpan..." : "Simpan Status"}
                          </button>
                        )}
                      </div>
                    </form>
                  )}
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
