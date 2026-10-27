"use client";

import type { MeResponseData } from "@/types/auth";

interface PengaturanAkunViewProps {
  user: MeResponseData | null;
}

export default function PengaturanAkunView({ user }: PengaturanAkunViewProps) {
  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs space-y-6">
        <div className="border-b border-slate-100 pb-4">
          <h2 className="text-lg font-semibold text-slate-900">
            Informasi Akun Pengguna
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Rincian kredensial dan status verifikasi akun Anda pada sistem Core Koperasi.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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

      <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-xs text-center">
        <h3 className="text-sm font-semibold text-slate-900">
          Keamanan & Ubah Kata Sandi
        </h3>
        <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
          Fitur perubahan kata sandi mandiri dan pengaturan keamanan lanjutan sedang dalam tahap pengembangan.
        </p>
      </div>
    </div>
  );
}

