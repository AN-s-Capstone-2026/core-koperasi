"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import type { VerifyEmailApiResponse } from "@/types/auth";
import { API_BASE_URL, verifyUserEmail } from "@/lib/auth";

function VerifyEmailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const token = searchParams.get("token");
  const email = searchParams.get("email");

  const [status, setStatus] = useState<
    "waiting" | "verifying" | "success" | "error"
  >(token ? "verifying" : "waiting");
  const [message, setMessage] = useState<string>("");
  const [errorCode, setErrorCode] = useState<string | null>(null);

  // Guard agar React StrictMode tidak memanggil endpoint 2x (karena token hanya bisa dipakai 1x)
  const hasTriggeredRef = useRef(false);

  useEffect(() => {
    if (!token || hasTriggeredRef.current) return;
    hasTriggeredRef.current = true;

    const verifyToken = async () => {
      setStatus("verifying");
      setErrorCode(null);

      try {
        const result = await verifyUserEmail(token);

        if (!result.success) {
          setErrorCode(result.error.code);
          setMessage(
            result.error.message ||
              "Tautan verifikasi tidak valid atau sudah kadaluarsa.",
          );
          setStatus("error");
          return;
        }

        setMessage(result.message ?? "Email Anda berhasil diverifikasi.");
        setStatus("success");

        setTimeout(() => {
          router.push("/login");
        }, 1800);
      } catch {
        setErrorCode("NETWORK_ERROR");
        setMessage(
          `Tidak dapat terhubung ke server API (${API_BASE_URL}). Pastikan backend sedang berjalan.`,
        );
        setStatus("error");
      }
    };

    void verifyToken();
  }, [token, router]);

  // 1. Tampilan saat menunggu pengguna membuka email dan klik link verifikasi
  if (status === "waiting") {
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
            Kami telah mengirimkan tautan verifikasi ke{" "}
            {email ? (
              <span className="font-semibold text-slate-900">{email}</span>
            ) : (
              "alamat email Anda"
            )}
            .
          </p>
          <p className="text-xs text-slate-500 leading-relaxed">
            Silakan buka kotak masuk (atau folder spam) email Anda, lalu klik
            tautan verifikasi yang dikirimkan. Akun Anda akan otomatis
            terverifikasi saat tautan tersebut dibuka.
          </p>
        </div>

        <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 text-left text-xs text-slate-600 space-y-1">
          <p className="font-semibold text-slate-800">Langkah selanjutnya:</p>
          <p>1. Buka email dari Core Koperasi.</p>
          <p>2. Klik tautan verifikasi (berlaku 24 jam).</p>
          <p>
            3. Anda akan diarahkan ke halaman Login untuk masuk ke akun Anda.
          </p>
        </div>

        <div className="pt-2 border-t border-slate-100 flex flex-col gap-2.5">
          <Link
            href="/login"
            className="w-full inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 transition"
          >
            Ke Halaman Login
          </Link>
          <Link
            href="/register"
            className="w-full inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
          >
            Gunakan Email Lain
          </Link>
        </div>
      </div>
    );
  }

  // 2. Tampilan saat token sedang diverifikasi otomatis ke backend
  if (status === "verifying") {
    return (
      <div className="w-full max-w-md bg-white rounded-xl border border-slate-200/90 shadow-xs p-6 sm:p-8 text-center space-y-4">
        <div className="mx-auto h-10 w-10 rounded-full border-2 border-slate-300 border-t-slate-900 animate-spin" />
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-slate-900">
            Memverifikasi Email...
          </h2>
          <p className="text-xs text-slate-500">
            Mohon tunggu sebentar, kami sedang memvalidasi tautan verifikasi
            Anda.
          </p>
        </div>
      </div>
    );
  }

  // 3. Tampilan saat verifikasi berhasil
  if (status === "success") {
    return (
      <div className="w-full max-w-md bg-white rounded-xl border border-slate-200/90 shadow-xs p-6 sm:p-8 text-center space-y-5">
        <div className="mx-auto h-12 w-12 rounded-full bg-emerald-500 text-white flex items-center justify-center font-bold text-lg shadow-xs">
          ✓
        </div>

        <div className="space-y-1.5">
          <h2 className="text-xl font-semibold text-slate-900">
            Email Berhasil Diverifikasi
          </h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            {message} Status akun Anda kini{" "}
            <span className="font-semibold text-emerald-700">Aktif</span>.
            Mengalihkan ke halaman Login...
          </p>
        </div>

        <div className="pt-1 flex flex-col gap-2.5">
          <Link
            href="/login"
            className="w-full inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition"
          >
            Masuk ke Halaman Login Sekarang
          </Link>
        </div>
      </div>
    );
  }

  // 4. Tampilan saat verifikasi gagal (token invalid / expired)
  return (
    <div className="w-full max-w-md bg-white rounded-xl border border-slate-200/90 shadow-xs p-6 sm:p-8 text-center space-y-5">
      <div className="mx-auto h-12 w-12 rounded-full bg-red-600 text-white flex items-center justify-center font-bold text-lg shadow-xs">
        ✕
      </div>

      <div className="space-y-1.5">
        <h2 className="text-xl font-semibold text-slate-900">
          Verifikasi Email Gagal
        </h2>
        {errorCode && (
          <span className="inline-block rounded bg-red-600 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
            {errorCode}
          </span>
        )}
        <p className="text-xs text-slate-600 leading-relaxed">{message}</p>
      </div>

      <div className="pt-2 flex flex-col gap-2.5">
        <Link
          href="/register"
          className="w-full inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 transition"
        >
          Kembali ke Halaman Register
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

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="w-full max-w-md bg-white rounded-xl border border-slate-200/90 shadow-xs p-8 text-center text-xs text-slate-500">
          Memuat halaman verifikasi...
        </div>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
