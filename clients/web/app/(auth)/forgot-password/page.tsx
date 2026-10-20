"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { API_BASE_URL, forgotPassword } from "@/lib/auth";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    const trimmed = email.trim().toLowerCase();

    if (!trimmed) {
      setError("Silakan masukkan Email Anda.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError("Format alamat email tidak valid.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await forgotPassword(trimmed);

      if (!result.success) {
        if (result.error.code === "RATE_LIMIT_EXCEEDED") {
          // Pesan dari server sudah memuat sisa waktu tunggu
          setError(result.error.message);
        } else {
          setError(
            result.error.message || "Gagal mengirim permintaan. Coba lagi.",
          );
        }
        return;
      }

      // Backend selalu sukses (anti email enumeration), jadi pesan dibuat netral
      setSentTo(trimmed);
    } catch {
      setError(
        `Tidak dapat terhubung ke server API (${API_BASE_URL}). Pastikan backend sedang berjalan.`,
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Tampilan setelah permintaan terkirim
  if (sentTo) {
    return (
      <div className="w-full max-w-md bg-white rounded-xl border border-slate-200/90 shadow-xs p-6 sm:p-8 text-center space-y-5">
        <div className="mx-auto h-12 w-12 rounded-full bg-slate-100 text-slate-900 flex items-center justify-center font-semibold text-lg">
          ✉
        </div>

        <div className="space-y-2">
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Cek Email Anda
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Jika{" "}
            <span className="font-semibold text-slate-900">{sentTo}</span>{" "}
            terdaftar, kami telah mengirimkan tautan untuk mengatur ulang
            password.
          </p>
          <p className="text-xs text-slate-500 leading-relaxed">
            Tautan berlaku 30 menit. Jika email tidak muncul, periksa folder
            spam.
          </p>
        </div>

        <div className="pt-2 border-t border-slate-100 flex flex-col gap-2.5">
          <Link
            href="/login"
            className="w-full inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 transition"
          >
            Kembali ke Halaman Login
          </Link>
          <button
            type="button"
            onClick={() => setSentTo(null)}
            className="w-full inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition cursor-pointer"
          >
            Gunakan Email Lain
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md">
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs p-6 sm:p-8">
        <div className="mb-6">
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Lupa Password
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">
            Masukkan email akun Anda. Kami akan mengirimkan tautan untuk
            membuat password baru.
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
              disabled={isSubmitting}
              placeholder="nama@gmail.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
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
            {isSubmitting ? "Mengirim..." : "Kirim Tautan Reset"}
          </button>
        </form>

        <div className="mt-6 pt-6 border-t border-slate-100 text-center">
          <p className="text-xs text-slate-600">
            Ingat password Anda?{" "}
            <Link
              href="/login"
              className="font-semibold text-slate-900 hover:underline"
            >
              Kembali ke Login
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
