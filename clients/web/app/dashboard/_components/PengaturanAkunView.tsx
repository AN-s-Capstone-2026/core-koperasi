"use client";

import { useState, useEffect, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { changePassword } from "@/lib/auth";
import type { MeResponseData } from "@/types/auth";

interface PengaturanAkunViewProps {
  user: MeResponseData | null;
}

export default function PengaturanAkunView({ user }: PengaturanAkunViewProps) {
  const router = useRouter();

  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showOldPassword, setShowOldPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number>(3);

  // Otomatis redirect ke /login setelah sukses ganti password
  useEffect(() => {
    if (!successMessage) return;

    if (countdown <= 0) {
      router.push("/login");
      return;
    }

    const timer = setInterval(() => {
      setCountdown((prev) => prev - 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [successMessage, countdown, router]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    const oldPwd = oldPassword.trim();
    const newPwd = newPassword;
    const confirmPwd = confirmPassword;

    if (!oldPwd) {
      setError("Kata sandi saat ini wajib diisi.");
      return;
    }

    if (!newPwd) {
      setError("Kata sandi baru wajib diisi.");
      return;
    }

    if (newPwd.length < 8) {
      setError("Kata sandi baru minimal 8 karakter.");
      return;
    }

    if (newPwd === oldPwd) {
      setError("Kata sandi baru harus berbeda dari kata sandi saat ini.");
      return;
    }

    if (!confirmPwd) {
      setError("Konfirmasi kata sandi baru wajib diisi.");
      return;
    }

    if (newPwd !== confirmPwd) {
      setError("Konfirmasi kata sandi tidak cocok dengan kata sandi baru.");
      return;
    }

    const token = localStorage.getItem("access_token");
    if (!token) {
      setError("Sesi login Anda tidak ditemukan atau telah kedaluwarsa. Silakan masuk kembali.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await changePassword(
        {
          old_password: oldPwd,
          new_password: newPwd,
        },
        token,
      );

      if (!res.success) {
        if (res.error.code === "INVALID_OLD_PASSWORD") {
          setError("Kata sandi saat ini yang Anda masukkan salah.");
        } else if (res.error.code === "SAME_PASSWORD") {
          setError("Kata sandi baru harus berbeda dari kata sandi saat ini.");
        } else if (res.error.code === "WEAK_PASSWORD") {
          setError("Kata sandi baru minimal 8 karakter.");
        } else {
          setError(
            res.error.message ||
              "Gagal mengubah kata sandi. Silakan periksa kembali data Anda.",
          );
        }
        setIsSubmitting(false);
        return;
      }

      // Backend telah me-revoke semua sesi aktif di Redis
      localStorage.removeItem("access_token");
      localStorage.removeItem("refresh_token");

      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSuccessMessage(
        res.message || "Kata sandi berhasil diubah! Seluruh sesi aktif telah diakhiri demi keamanan.",
      );
      setCountdown(3);
    } catch (err) {
      console.error("Error ubah kata sandi:", err);
      setError("Terjadi kesalahan jaringan atau server saat mengubah kata sandi.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetForm = () => {
    setOldPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setError(null);
  };

  const namaLengkap =
    user?.nama ??
    (user?.individu
      ? `${user.individu.nama_depan} ${user.individu.nama_belakang || ""}`.trim()
      : null);

  return (
    <div className="space-y-6">
      {/* Informasi Akun */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs space-y-6">
        <div className="border-b border-slate-100 pb-4">
          <h2 className="text-lg font-semibold text-slate-900">
            Informasi Akun Pengguna
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Rincian kredensial dan status verifikasi akun Anda pada sistem Core Koperasi.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-lg bg-slate-50/70 border border-slate-200/80">
            <p className="text-[11px] font-medium text-slate-500">Nama Lengkap</p>
            <p
              className="text-sm font-semibold text-slate-900 mt-0.5 truncate"
              title={namaLengkap ?? "Belum dilengkapi"}
            >
              {namaLengkap || "Belum dilengkapi"}
            </p>
          </div>
          <div className="p-4 rounded-lg bg-slate-50/70 border border-slate-200/80">
            <p className="text-[11px] font-medium text-slate-500">
              Alamat Email
            </p>
            <p className="text-sm font-semibold text-slate-900 mt-0.5 break-all">
              {user?.email ?? "—"}
            </p>
          </div>
          <div className="p-4 rounded-lg bg-slate-50/70 border border-slate-200/80">
            <p className="text-[11px] font-medium text-slate-500">Username</p>
            <p className="text-sm font-semibold text-slate-900 mt-0.5">
              {user?.username ?? "Belum diatur"}
            </p>
          </div>
          <div className="p-4 rounded-lg bg-slate-50/70 border border-slate-200/80">
            <p className="text-[11px] font-medium text-slate-500">
              Status Verifikasi Email
            </p>
            <p className="text-sm font-semibold text-slate-900 mt-0.5">
              {user?.email_terverifikasi
                ? `Terverifikasi (${user.status})`
                : "Belum Terverifikasi"}
            </p>
          </div>
        </div>
      </div>

      {/* Form Ubah Kata Sandi */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs space-y-6">
        <div className="border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <svg
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                />
              </svg>
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Ubah Kata Sandi
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Perbarui kata sandi akun Anda secara berkala. Setelah berhasil, Anda akan diminta login ulang.
              </p>
            </div>
          </div>
        </div>

        {/* Notifikasi Sukses */}
        {successMessage && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 sm:p-5 text-emerald-900">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white font-bold text-xs">
                ✓
              </div>
              <div className="space-y-2 flex-1">
                <p className="text-sm font-semibold">{successMessage}</p>
                <p className="text-xs text-emerald-800">
                  Mengalihkan ke halaman login dalam{" "}
                  <span className="font-bold underline">{countdown}</span> detik...
                </p>
                <button
                  type="button"
                  onClick={() => router.push("/login")}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-800 transition cursor-pointer"
                >
                  Masuk Sekarang
                  <span>→</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Notifikasi Error */}
        {error && !successMessage && (
          <div className="flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50/70 px-4 py-3 text-xs text-red-700">
            <span className="font-bold">⚠️</span>
            <span>{error}</span>
          </div>
        )}

        {/* Form Input */}
        {!successMessage && (
          <form onSubmit={handleSubmit} className="space-y-5 max-w-xl">
            {/* Kata Sandi Lama */}
            <div>
              <label
                htmlFor="old_password"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Kata Sandi Saat Ini <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="old_password"
                  name="old_password"
                  type={showOldPassword ? "text" : "password"}
                  disabled={isSubmitting}
                  autoComplete="current-password"
                  placeholder="Masukkan kata sandi lama Anda"
                  value={oldPassword}
                  onChange={(e) => {
                    setOldPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white pl-3.5 pr-20 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-hidden focus:ring-2 focus:ring-slate-900/10 disabled:bg-slate-50 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowOldPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded px-2 py-1 text-xs font-medium text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer"
                >
                  {showOldPassword ? "Sembunyi" : "Lihat"}
                </button>
              </div>
            </div>

            {/* Kata Sandi Baru */}
            <div>
              <label
                htmlFor="new_password"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Kata Sandi Baru <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="new_password"
                  name="new_password"
                  type={showNewPassword ? "text" : "password"}
                  disabled={isSubmitting}
                  autoComplete="new-password"
                  placeholder="Minimal 8 karakter"
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white pl-3.5 pr-20 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-hidden focus:ring-2 focus:ring-slate-900/10 disabled:bg-slate-50 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded px-2 py-1 text-xs font-medium text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer"
                >
                  {showNewPassword ? "Sembunyi" : "Lihat"}
                </button>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Gunakan minimal 8 karakter dengan kombinasi angka dan huruf untuk keamanan lebih baik.
              </p>
            </div>

            {/* Konfirmasi Kata Sandi Baru */}
            <div>
              <label
                htmlFor="confirm_password"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Konfirmasi Kata Sandi Baru <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="confirm_password"
                  name="confirm_password"
                  type={showConfirmPassword ? "text" : "password"}
                  disabled={isSubmitting}
                  autoComplete="new-password"
                  placeholder="Ulangi kata sandi baru"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white pl-3.5 pr-20 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-hidden focus:ring-2 focus:ring-slate-900/10 disabled:bg-slate-50 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded px-2 py-1 text-xs font-medium text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer"
                >
                  {showConfirmPassword ? "Sembunyi" : "Lihat"}
                </button>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-slate-800 disabled:opacity-50 transition cursor-pointer"
              >
                {isSubmitting ? "Menyimpan Perubahan..." : "Simpan Kata Sandi"}
              </button>
              {(oldPassword || newPassword || confirmPassword) && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleResetForm}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                >
                  Batal
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
