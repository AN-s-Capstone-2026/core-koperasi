"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { RegisterApiResponse, RegisterUserFormData } from "@/types/auth";
import { API_BASE_URL, registerUser } from "@/lib/auth";

export default function RegisterPage() {
  const router = useRouter();

  const [formData, setFormData] = useState<RegisterUserFormData>({
    email: "",
    password: "",
    confirmPassword: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validateForm = (): string | null => {
    const email = formData.email.trim();

    if (!email) {
      return "Email wajib diisi.";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return "Format alamat email tidak valid.";
    }
    if (!formData.password) {
      return "Password wajib diisi.";
    }
    if (formData.password.length < 8) {
      return "Password minimal 8 karakter.";
    }
    if (formData.password !== formData.confirmPassword) {
      return "Konfirmasi Password tidak cocok.";
    }
    return null;
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      setErrorCode(null);
      return;
    }

    setError(null);
    setErrorCode(null);
    setIsSubmitting(true);

    try {
      const result = await registerUser({
        email: formData.email.trim(),
        password: formData.password,
      });

      if (!result.success) {
        setErrorCode(result.error.code);
        setError(
          result.error.message || "Gagal mendaftarkan akun. Silakan coba lagi.",
        );
        setIsSubmitting(false);
        return;
      }

      router.push(
        `/verify-email?email=${encodeURIComponent(result.data.email)}`,
      );
    } catch {
      setErrorCode("NETWORK_ERROR");
      setError(
        `Tidak dapat terhubung ke server API (${API_BASE_URL}). Pastikan container backend sedang berjalan.`,
      );
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-md">
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs p-6 sm:p-8">
        {/* Header */}
        <div className="mb-5">
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Buat Akun Baru
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">
            Daftarkan email dan password Anda untuk membuat akun{" "}
            <span className="font-medium text-slate-700">User</span> koperasi.
          </p>
        </div>

        {/* Info Alur Pendaftaran */}
        <div className="mb-5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 leading-relaxed">
          <span className="font-semibold text-slate-800">Info:</span> Setelah
          mendaftar, tautan aktivasi akan dikirim ke email Anda untuk
          memverifikasi akun secara otomatis.
        </div>

        {/* Alert Error */}
        {error && (
          <div className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 space-y-1">
            {errorCode && (
              <span className="inline-block rounded bg-red-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-red-800">
                {errorCode}
              </span>
            )}
            <p>{error}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {/* Email */}
          <div>
            <label
              htmlFor="email"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Email <span className="text-red-500">*</span>
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="nama@gmail.com"
              value={formData.email}
              onChange={(e) => {
                setFormData({ ...formData, email: e.target.value });
                if (error) setError(null);
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-hidden focus:ring-2 focus:ring-slate-900/10 transition"
            />
          </div>

          {/* Password */}
          <div>
            <label
              htmlFor="password"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Password <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Minimal 8 karakter"
                value={formData.password}
                onChange={(e) => {
                  setFormData({ ...formData, password: e.target.value });
                  if (error) setError(null);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white pl-3.5 pr-16 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-hidden focus:ring-2 focus:ring-slate-900/10 transition"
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

          {/* Konfirmasi Password */}
          <div>
            <label
              htmlFor="confirmPassword"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Konfirmasi Password <span className="text-red-500">*</span>
            </label>
            <input
              id="confirmPassword"
              name="confirmPassword"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Ulangi password Anda"
              value={formData.confirmPassword}
              onChange={(e) => {
                setFormData({ ...formData, confirmPassword: e.target.value });
                if (error) setError(null);
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-hidden focus:ring-2 focus:ring-slate-900/10 transition"
            />
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full mt-2 inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-slate-900 focus:ring-offset-2 disabled:opacity-60 transition cursor-pointer"
          >
            {isSubmitting ? "Membuat Akun..." : "Daftar Sekarang"}
          </button>
        </form>

        {/* Footer Link ke Login */}
        <div className="mt-6 pt-6 border-t border-slate-100 text-center">
          <p className="text-xs text-slate-600">
            Sudah memiliki akun?{" "}
            <Link
              href="/login"
              className="font-semibold text-slate-900 hover:underline"
            >
              Masuk di sini
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
