"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { RegisterUserFormData } from "@/types/auth";
import { API_BASE_URL, registerUser } from "@/lib/auth";

function IconInfoCircle({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4" />
      <path d="M12 8h.01" />
    </svg>
  );
}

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
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
    confirmPassword?: string;
  }>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validateForm = (): {
    valid: boolean;
    errors: { email?: string; password?: string; confirmPassword?: string };
  } => {
    const email = formData.email.trim();
    const errors: {
      email?: string;
      password?: string;
      confirmPassword?: string;
    } = {};

    if (!email) {
      errors.email = "Email wajib diisi.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.email = "Format alamat email tidak valid.";
    }

    if (!formData.password) {
      errors.password = "Password wajib diisi.";
    } else if (formData.password.length < 8) {
      errors.password = "Password minimal 8 karakter.";
    }

    if (formData.password !== formData.confirmPassword) {
      errors.confirmPassword = "Konfirmasi Password tidak cocok.";
    }

    return {
      valid: Object.keys(errors).length === 0,
      errors,
    };
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const validation = validateForm();
    if (!validation.valid) {
      setFieldErrors(validation.errors);
      setError(null);
      setErrorCode(null);
      return;
    }

    setFieldErrors({});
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
    <div className="w-full max-w-[480px]">
      <div className="rounded-[24px] border border-blue-100/80 bg-white p-7 shadow-[0_24px_60px_-15px_rgba(59,130,246,0.18),0_12px_30px_-12px_rgba(11,17,32,0.08)] sm:p-10">
        {/* Header */}
        <div className="mb-6">
          <h2 className="text-[26px] font-extrabold tracking-[-0.02em] text-[#0B1120] sm:text-[28px]">
            Buat Akun Baru
          </h2>
          <p className="mt-1.5 text-[14px] text-slate-500">
            Masukkan email dan password Anda.
          </p>
        </div>

        {/* Kotak Info */}
        <div className="mb-5 flex items-center gap-2.5 rounded-[12px] border border-blue-200/75 bg-[#F0F7FF] p-3 text-[12px] text-slate-700">
          <IconInfoCircle className="h-4 w-4 shrink-0 text-blue-600" />
          <span>Tautan aktivasi akan dikirim ke email Anda.</span>
        </div>

        {/* Alert Error Server */}
        {error && (
          <div
            role="alert"
            className="mb-5 space-y-1 rounded-[12px] border border-red-200 bg-red-50 px-3.5 py-3 text-[12px] text-red-700"
          >
            {errorCode && (
              <span className="inline-block rounded bg-red-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-red-800">
                {errorCode}
              </span>
            )}
            <p>{error}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          {/* Email */}
          <div>
            <label
              htmlFor="email"
              className="mb-1.5 block text-[12px] font-semibold text-[#0B1120]"
            >
              Email <span className="text-red-500">*</span>
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              disabled={isSubmitting}
              placeholder="nama@gmail.com"
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? "email-error" : undefined}
              value={formData.email}
              onChange={(e) => {
                setFormData({ ...formData, email: e.target.value });
                if (error) setError(null);
                if (fieldErrors.email) {
                  setFieldErrors((prev) => ({ ...prev, email: undefined }));
                }
              }}
              className={`h-[48px] w-full rounded-[10px] border bg-white px-4 text-sm text-[#0B1120] placeholder:text-slate-400 transition duration-200 focus:outline-none focus:ring-[3px] disabled:bg-slate-50 ${
                fieldErrors.email
                  ? "border-red-400 focus:border-red-500 focus:ring-red-500/15"
                  : "border-[#E2E8F0] focus:border-[#0B1120] focus:ring-blue-500/15"
              }`}
            />
            {fieldErrors.email && (
              <p
                id="email-error"
                role="alert"
                className="mt-1.5 text-[12px] text-red-600"
              >
                {fieldErrors.email}
              </p>
            )}
          </div>

          {/* Password */}
          <div>
            <label
              htmlFor="password"
              className="mb-1.5 block text-[12px] font-semibold text-[#0B1120]"
            >
              Password <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                disabled={isSubmitting}
                placeholder="Minimal 8 karakter"
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={
                  fieldErrors.password ? "register-password-error" : undefined
                }
                value={formData.password}
                onChange={(e) => {
                  setFormData({ ...formData, password: e.target.value });
                  if (error) setError(null);
                  if (fieldErrors.password) {
                    setFieldErrors((prev) => ({
                      ...prev,
                      password: undefined,
                    }));
                  }
                }}
                className={`h-[48px] w-full rounded-[10px] border bg-white pl-4 pr-24 text-sm text-[#0B1120] placeholder:text-slate-400 transition duration-200 focus:outline-none focus:ring-[3px] disabled:bg-slate-50 ${
                  fieldErrors.password
                    ? "border-red-400 focus:border-red-500 focus:ring-red-500/15"
                    : "border-[#E2E8F0] focus:border-[#0B1120] focus:ring-blue-500/15"
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={
                  showPassword ? "Sembunyikan password" : "Lihat password"
                }
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md px-2 py-1 text-[12px] font-semibold text-slate-500 transition-colors duration-200 hover:bg-slate-100 hover:text-[#0B1120] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1120] cursor-pointer"
              >
                {showPassword ? "Sembunyikan" : "Lihat"}
              </button>
            </div>
            {fieldErrors.password && (
              <p
                id="register-password-error"
                role="alert"
                className="mt-1.5 text-[12px] text-red-600"
              >
                {fieldErrors.password}
              </p>
            )}
          </div>

          {/* Konfirmasi Password */}
          <div>
            <label
              htmlFor="confirmPassword"
              className="mb-1.5 block text-[12px] font-semibold text-[#0B1120]"
            >
              Konfirmasi Password <span className="text-red-500">*</span>
            </label>
            <input
              id="confirmPassword"
              name="confirmPassword"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              disabled={isSubmitting}
              placeholder="Ulangi password Anda"
              aria-invalid={Boolean(fieldErrors.confirmPassword)}
              aria-describedby={
                fieldErrors.confirmPassword ? "confirm-password-error" : undefined
              }
              value={formData.confirmPassword}
              onChange={(e) => {
                setFormData({ ...formData, confirmPassword: e.target.value });
                if (error) setError(null);
                if (fieldErrors.confirmPassword) {
                  setFieldErrors((prev) => ({
                    ...prev,
                    confirmPassword: undefined,
                  }));
                }
              }}
              className={`h-[48px] w-full rounded-[10px] border bg-white px-4 text-sm text-[#0B1120] placeholder:text-slate-400 transition duration-200 focus:outline-none focus:ring-[3px] disabled:bg-slate-50 ${
                fieldErrors.confirmPassword
                  ? "border-red-400 focus:border-red-500 focus:ring-red-500/15"
                  : "border-[#E2E8F0] focus:border-[#0B1120] focus:ring-blue-500/15"
              }`}
            />
            {fieldErrors.confirmPassword && (
              <p
                id="confirm-password-error"
                role="alert"
                className="mt-1.5 text-[12px] text-red-600"
              >
                {fieldErrors.confirmPassword}
              </p>
            )}
          </div>

          {/* Tombol Daftar */}
          <button
            type="submit"
            disabled={isSubmitting}
            className="mt-2 inline-flex h-[50px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#0B1120] px-4 text-sm font-semibold text-white shadow-[0_8px_20px_-8px_rgba(11,17,32,0.45)] transition-all duration-200 hover:bg-[#172038] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1120] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
          >
            {isSubmitting && (
              <span
                aria-hidden="true"
                className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white"
              />
            )}
            <span>{isSubmitting ? "Membuat Akun..." : "Daftar Sekarang"}</span>
          </button>
        </form>

        {/* Tautan ke Login */}
        <div className="mt-6 border-t border-slate-100 pt-5 text-center">
          <p className="text-[13px] text-slate-500">
            Sudah memiliki akun?{" "}
            <Link
              href="/login"
              className="rounded font-bold text-[#0B1120] transition-colors duration-200 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1120]"
            >
              Masuk di sini
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
