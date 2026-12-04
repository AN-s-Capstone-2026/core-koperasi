"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { loginUser } from "@/lib/auth";
import type { LoginFormData } from "@/types/auth";
import { berandaRoleUtama, turunkanRoleDariUser } from "@/lib/roles";

export default function LoginPage() {
  const router = useRouter();
  const [formData, setFormData] = useState<LoginFormData>({
    identifier: "",
    password: "",
    rememberMe: false,
  });

  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    identifier?: string;
    password?: string;
  }>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loginSuccess, setLoginSuccess] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    const email = formData.identifier.trim();

    if (!email) {
      setFieldErrors({ identifier: "Silakan masukkan Email Anda." });
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFieldErrors({ identifier: "Format alamat email tidak valid." });
      return;
    }

    if (!formData.password) {
      setFieldErrors({ password: "Silakan masukkan Password Anda." });
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await loginUser({
        identity: email.toLowerCase(),
        password: formData.password,
      });

      if (!result.success) {
        if (result.error.code === "EMAIL_NOT_VERIFIED") {
          setError(
            "Email belum diverifikasi. Silakan cek inbox/spam email Anda dan klik link verifikasi terlebih dahulu.",
          );
        } else if (result.error.code === "INVALID_CREDENTIALS") {
          setError("Email atau Password salah");
        } else {
          setError(
            result.error.message ||
              "Gagal masuk. Silakan periksa kembali kredensial Anda.",
          );
        }
        setIsSubmitting(false);
        return;
      }
      localStorage.setItem("access_token", result.data.access_token);
      localStorage.setItem("refresh_token", result.data.refresh_token);

      setLoginSuccess(true);

      router.push(berandaRoleUtama(turunkanRoleDariUser(result.data.user)));
    } catch {
      setError("Tidak dapat terhubung ke server");
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-[480px]">
      <div className="rounded-[24px] border border-blue-100/80 bg-white p-7 shadow-[0_24px_60px_-15px_rgba(59,130,246,0.18),0_12px_30px_-12px_rgba(11,17,32,0.08)] sm:p-10">
        {/* Header Form */}
        <div className="mb-7">
          <h2 className="text-[26px] font-extrabold tracking-[-0.02em] text-[#0B1120] sm:text-[28px]">
            Masuk ke Akun
          </h2>
          <p className="mt-1.5 text-[14px] text-slate-500">
            Masukkan kredensial Anda untuk melanjutkan.
          </p>
        </div>

        {/* Alert Error */}
        {error && (
          <div
            role="alert"
            className="mb-5 rounded-[12px] border border-red-200 bg-red-50 px-3.5 py-3 text-[12px] leading-relaxed text-red-700"
          >
            {error}
          </div>
        )}

        {/* Alert Sukses */}
        {loginSuccess && (
          <div
            role="status"
            className="mb-5 rounded-[12px] border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-[12px] font-medium text-emerald-800"
          >
            Login berhasil! Mengalihkan ke dashboard...
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          {/* Email atau Username */}
          <div>
            <label
              htmlFor="identifier"
              className="mb-1.5 block text-[12px] font-semibold text-[#0B1120]"
            >
              Email atau Username <span className="text-red-500">*</span>
            </label>
            <input
              id="identifier"
              name="identifier"
              type="email"
              autoComplete="username"
              disabled={isSubmitting}
              placeholder="nama@gmail.com atau username"
              aria-invalid={Boolean(fieldErrors.identifier)}
              aria-describedby={
                fieldErrors.identifier ? "identifier-error" : undefined
              }
              value={formData.identifier}
              onChange={(e) => {
                setFormData({ ...formData, identifier: e.target.value });
                if (error) setError(null);
                if (fieldErrors.identifier) {
                  setFieldErrors((prev) => ({ ...prev, identifier: undefined }));
                }
              }}
              className={`h-[48px] w-full rounded-[10px] border bg-white px-4 text-sm text-[#0B1120] placeholder:text-slate-400 transition duration-200 focus:outline-none focus:ring-[3px] disabled:bg-slate-50 ${
                fieldErrors.identifier
                  ? "border-red-400 focus:border-red-500 focus:ring-red-500/15"
                  : "border-[#E2E8F0] focus:border-[#0B1120] focus:ring-blue-500/15"
              }`}
            />
            {fieldErrors.identifier && (
              <p
                id="identifier-error"
                role="alert"
                className="mt-1.5 text-[12px] text-red-600"
              >
                {fieldErrors.identifier}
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
                autoComplete="current-password"
                disabled={isSubmitting}
                placeholder="Masukkan password Anda"
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={
                  fieldErrors.password ? "password-error" : undefined
                }
                value={formData.password}
                onChange={(e) => {
                  setFormData({ ...formData, password: e.target.value });
                  if (error) setError(null);
                  if (fieldErrors.password) {
                    setFieldErrors((prev) => ({ ...prev, password: undefined }));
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
                id="password-error"
                role="alert"
                className="mt-1.5 text-[12px] text-red-600"
              >
                {fieldErrors.password}
              </p>
            )}

            {/* Lupa password? rata kanan */}
            <div className="mt-2 flex justify-end">
              <Link
                href="/forgot-password"
                className="rounded text-[12px] font-semibold text-[#0B1120] transition-colors duration-200 hover:text-slate-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1120]"
              >
                Lupa password?
              </Link>
            </div>
          </div>

          {/* Tombol Masuk */}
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
            <span>{isSubmitting ? "Memverifikasi..." : "Masuk"}</span>
          </button>
        </form>

        {/* Tautan ke Sign Up */}
        <div className="mt-6 border-t border-slate-100 pt-5 text-center">
          <p className="text-[13px] text-slate-500">
            Belum memiliki akun?{" "}
            <Link
              href="/register"
              className="rounded font-bold text-[#0B1120] transition-colors duration-200 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1120]"
            >
              Daftar di sini
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
