"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { loginUser } from "@/lib/auth";
import { fetchMeAnggota } from "@/lib/koperasi";
import {
  adalahAkunPengurus,
  tujuanDashboardSetelahLogin,
} from "@/lib/roles";
import type { LoginFormData } from "@/types/auth";

export default function LoginPage() {
  const router = useRouter();
  const [formData, setFormData] = useState<LoginFormData>({
    identifier: "",
    password: "",
    rememberMe: false,
  });

  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loginSuccess, setLoginSuccess] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    const email = formData.identifier.trim();

    if (!email) {
      setError("Silakan masukkan Email Anda.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Format alamat email tidak valid.");
      return;
    }

    if (!formData.password) {
      setError("Silakan masukkan Password Anda.");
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

      // Prioritas: Pengurus -> /dashboard/pengurus; bila bukan pengurus, cek
      // status keanggotaan dari payload login / GET /me/anggota.
      if (adalahAkunPengurus(result.data.user ?? null)) {
        router.push("/dashboard/pengurus");
        return;
      }

      const meAnggota =
        result.data.user?.is_anggota === true
          ? null
          : await fetchMeAnggota(result.data.access_token);

      router.push(
        tujuanDashboardSetelahLogin(result.data.user ?? null, meAnggota),
      );
    } catch (err) {
      setError("Tidak dapat terhubung ke server");
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-md">
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs p-6 sm:p-8">
        {/* Header Form */}
        <div className="mb-6">
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Masuk ke Akun Koperasi
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">
            Gunakan <span className="font-medium text-slate-700">Gmail</span>{" "}
            yang terdaftar pada akun User Anda.
          </p>
        </div>
        {/* Alert Error */}
        {error && (
          <div className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 leading-relaxed">
            {error}
          </div>
        )}
        {/* Alert Sukses */}
        {loginSuccess && (
          <div className="mb-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 font-medium">
            Login berhasil! Mengalihkan ke dashboard...
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {/*  Gmail */}
          <div>
            <label
              htmlFor="identifier"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Email <span className="text-red-500">*</span>
            </label>
            <input
              id="identifier"
              name="identifier"
              type="email"
              autoComplete="email"
              disabled={isSubmitting}
              placeholder="nama@gmail.com"
              value={formData.identifier}
              onChange={(e) => {
                setFormData({ ...formData, identifier: e.target.value });
                if (error) setError(null);
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-hidden focus:ring-2 focus:ring-slate-900/10 disabled:bg-slate-50 transition"
            />
          </div>
          {/* Password */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="password"
                className="block text-xs font-medium text-slate-700"
              >
                Password <span className="text-red-500">*</span>
              </label>
              <Link
                href="/forgot-password"
                className="text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors"
              >
                Lupa password?
              </Link>
            </div>
            <div className="relative">
              <input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                disabled={isSubmitting}
                placeholder="Masukkan password"
                value={formData.password}
                onChange={(e) => {
                  setFormData({ ...formData, password: e.target.value });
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
          {/* Ingat sesi */}
          <div className="flex items-center justify-between pt-1">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={formData.rememberMe}
                onChange={(e) =>
                  setFormData({ ...formData, rememberMe: e.target.checked })
                }
                className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
              />
              <span className="text-xs text-slate-600">
                Ingat sesi saya di perangkat ini
              </span>
            </label>
          </div>
          {/* Tombol Masuk */}
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full mt-2 inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-slate-900 focus:ring-offset-2 disabled:opacity-60 transition cursor-pointer"
          >
            {isSubmitting ? "Memverifikasi..." : "Masuk"}
          </button>
        </form>
        {/* Link ke Register */}
        <div className="mt-6 pt-6 border-t border-slate-100 text-center">
          <p className="text-xs text-slate-600">
            Belum memiliki akun koperasi?{" "}
            <Link
              href="/register"
              className="font-semibold text-slate-900 hover:underline"
            >
              Daftar Sekarang
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
