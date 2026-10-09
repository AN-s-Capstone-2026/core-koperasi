"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import type { RegisterUserFormData } from "@/types/auth";

export default function RegisterPage() {
  const [formData, setFormData] = useState<RegisterUserFormData>({
    email: "",
    username: "",
    password: "",
    confirmPassword: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const validateForm = (): string | null => {
    const email = formData.email.trim();
    const username = formData.username.trim();

    if (!email) {
      return "Alamat Gmail wajib diisi.";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return "Format alamat email / Gmail tidak valid.";
    }
    if (!username || username.length < 3) {
      return "Username wajib diisi (minimal 3 karakter).";
    }
    if (/\s/.test(username)) {
      return "Username tidak boleh mengandung spasi.";
    }
    if (formData.password.length < 8) {
      return "Password minimal harus 8 karakter.";
    }
    if (formData.password !== formData.confirmPassword) {
      return "Konfirmasi Password tidak cocok.";
    }
    return null;
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setError(null);
    setIsSubmitting(true);
    setTimeout(() => {
      setIsSubmitting(false);
      setIsSubmitted(true);
    }, 600);
  };

  if (isSubmitted) {
    return (
      <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-xs p-6 sm:p-8 text-center space-y-5">
        <div className="mx-auto h-11 w-11 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-base">
          ✓
        </div>

        <div className="space-y-1.5">
          <h2 className="text-xl font-semibold text-slate-900">
            Akun User Berhasil Dibuat
          </h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            Kredensial akun pada tabel{" "}
            <span className="font-medium text-slate-700">Users</span> telah
            terdaftar. Anda dapat melengkapi biodata pada tabel{" "}
            <span className="font-medium text-slate-700">Individu</span> setelah
            masuk ke sistem.
          </p>
        </div>

        <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 text-left text-xs space-y-2 text-slate-700">
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Gmail:</span>
            <span className="font-mono font-medium">{formData.email}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Username:</span>
            <span className="font-mono font-medium">{formData.username}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Status User:</span>
            <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
              Aktif
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Data Individu:</span>
            <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
              Belum Dilengkapi
            </span>
          </div>
        </div>

        <div className="pt-1 flex flex-col gap-2.5">
          <Link
            href="/login"
            className="w-full inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition"
          >
            Masuk &amp; Lengkapi Data Individu
          </Link>
          <button
            type="button"
            onClick={() => setIsSubmitted(false)}
            className="w-full inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition cursor-pointer"
          >
            Kembali ke Form Register
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md">
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs p-6 sm:p-8">
        {/* Header */}
        <div className="mb-5">
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Buat Akun Baru
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">
            Daftarkan akun{" "}
            <span className="font-medium text-slate-700">User</span> Anda
            terlebih dahulu untuk mengakses layanan koperasi.
          </p>
        </div>

        {/* Info Alur Pendaftaran Sesuai ERD Baru */}
        <div className="mb-5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 leading-relaxed">
          <span className="font-semibold text-slate-800">Info:</span> Pengisian
          biodata lengkap (<span className="font-medium">Data Individu</span>)
          dilakukan setelah Anda berhasil membuat akun dan login.
        </div>

        {/* Alert Error */}
        {error && (
          <div className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {/* Gmail */}
          <div>
            <label
              htmlFor="email"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Gmail <span className="text-red-500">*</span>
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

          {/* Username */}
          <div>
            <label
              htmlFor="username"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Username <span className="text-red-500">*</span>
            </label>
            <input
              id="username"
              name="username"
              type="text"
              autoComplete="username"
              placeholder="Contoh: budi_santoso"
              value={formData.username}
              onChange={(e) => {
                setFormData({ ...formData, username: e.target.value });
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
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded px-2 py-1 text-xs font-medium text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition"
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
