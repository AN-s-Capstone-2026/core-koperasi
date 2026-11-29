"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { API_BASE_URL, resetPassword } from "@/lib/auth";

const MIN_PASSWORD_LENGTH = 8;

function ResetPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tokenInvalid, setTokenInvalid] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    if (!token) return;

    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setError(`Password minimal ${MIN_PASSWORD_LENGTH} karakter.`);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Konfirmasi password tidak sama.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await resetPassword({
        token,
        new_password: newPassword,
      });

      if (!result.success) {
        if (result.error.code === "INVALID_TOKEN") {
          setTokenInvalid(true);
        } else if (result.error.code === "WEAK_PASSWORD") {
          setError(`Password minimal ${MIN_PASSWORD_LENGTH} karakter.`);
        } else {
          setError(
            result.error.message || "Gagal mengatur ulang password. Coba lagi.",
          );
        }
        return;
      }

      setSuccess(true);
      setTimeout(() => router.push("/login"), 1800);
    } catch {
      setError(
        `Tidak dapat terhubung ke server API (${API_BASE_URL}). Pastikan backend sedang berjalan.`,
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Link tanpa token, atau token ditolak server
  if (!token || tokenInvalid) {
    return (
      <div className="w-full max-w-md bg-white rounded-xl border border-slate-200/90 shadow-xs p-6 sm:p-8 text-center space-y-5">
        <div className="mx-auto h-12 w-12 rounded-full bg-red-600 text-white flex items-center justify-center font-bold text-lg shadow-xs">
          ✕
        </div>
        <div className="space-y-1.5">
          <h2 className="text-xl font-semibold text-slate-900">
            Tautan Tidak Valid
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            {tokenInvalid
              ? "Tautan reset sudah kadaluarsa atau sudah pernah dipakai."
              : "Tautan reset tidak lengkap."}{" "}
            Minta tautan baru untuk melanjutkan.
          </p>
        </div>
        <div className="pt-2 flex flex-col gap-2.5">
          <Link
            href="/forgot-password"
            className="w-full inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 transition"
          >
            Minta Tautan Baru
          </Link>
          <Link
            href="/login"
            className="w-full inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
          >
            Ke Halaman Login
          </Link>
        </div>
      </div>
    );
  }

  if (success) {
    return (
      <div className="w-full max-w-md bg-white rounded-xl border border-slate-200/90 shadow-xs p-6 sm:p-8 text-center space-y-5">
        <div className="mx-auto h-12 w-12 rounded-full bg-emerald-500 text-white flex items-center justify-center font-bold text-lg shadow-xs">
          ✓
        </div>
        <div className="space-y-1.5">
          <h2 className="text-xl font-semibold text-slate-900">
            Password Berhasil Diubah
          </h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            Silakan masuk dengan password baru Anda. Mengalihkan ke halaman
            Login...
          </p>
        </div>
        <Link
          href="/login"
          className="w-full inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition"
        >
          Masuk Sekarang
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md">
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs p-6 sm:p-8">
        <div className="mb-6">
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Buat Password Baru
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">
            Gunakan minimal {MIN_PASSWORD_LENGTH} karakter.
          </p>
        </div>

        {error && (
          <div className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 leading-relaxed">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="new-password"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Password Baru <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <input
                id="new-password"
                name="new-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                disabled={isSubmitting}
                placeholder="Masukkan password baru"
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (error) setError(null);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white pl-3.5 pr-16 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-hidden focus:ring-2 focus:ring-slate-900/10 disabled:bg-slate-50 transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded px-2 py-1 text-xs font-medium text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer"
              >
                {showPassword ? "Sembunyi" : "Lihat"}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="confirm-password"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Konfirmasi Password <span className="text-red-500">*</span>
            </label>
            <input
              id="confirm-password"
              name="confirm-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              disabled={isSubmitting}
              placeholder="Ulangi password baru"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (error) setError(null);
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-hidden focus:ring-2 focus:ring-slate-900/10 disabled:bg-slate-50 transition"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full mt-2 inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-slate-900 focus:ring-offset-2 disabled:opacity-60 transition cursor-pointer"
          >
            {isSubmitting ? "Menyimpan..." : "Simpan Password Baru"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="w-full max-w-md bg-white rounded-xl border border-slate-200/90 shadow-xs p-8 text-center text-xs text-slate-500">
          Memuat halaman reset password...
        </div>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
