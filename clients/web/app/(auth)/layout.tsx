import Link from "next/link";
import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-slate-50 text-slate-900">
      {/* Panel Kiri: Informasi & Branding Koperasi */}
      <aside className="hidden lg:flex lg:col-span-5 xl:col-span-4 flex-col justify-between bg-slate-900 text-white p-10 xl:p-12 border-r border-slate-800">
        <div>
          <Link href="/" className="inline-flex items-center gap-3 group">
            <div className="h-10 w-10 rounded-lg bg-white text-slate-900 flex items-center justify-center font-bold text-lg tracking-tight shadow-sm">
              KP
            </div>
            <div>
              <span className="block font-semibold text-base tracking-tight text-white">
                Core Koperasi
              </span>
              <span className="block text-xs text-slate-400">
                Sistem Manajemen Terpadu
              </span>
            </div>
          </Link>

          <div className="mt-16 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full bg-slate-800/90 border border-slate-700 px-3 py-1 text-xs font-medium text-slate-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Portal Anggota &amp; Pengurus
            </div>
            <h1 className="text-2xl xl:text-3xl font-semibold tracking-tight leading-snug text-white">
              Pengelolaan Keanggotaan, Jabatan, dan Hak Akses yang Transparan.
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              Platform digital koperasi terintegrasi untuk administrasi akun
              User, profil Individu, keanggotaan, pengelola, serta otorisasi
              hak akses.
            </p>
          </div>
        </div>

        <div className="space-y-6 pt-8 border-t border-slate-800/80">
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div className="rounded-lg bg-slate-800/50 border border-slate-800 p-3.5">
              <p className="font-medium text-slate-200">Registrasi Ringkas</p>
              <p className="mt-1 text-slate-400 leading-relaxed">
                Buat akun User dengan cepat, lengkapi data Individu setelah
                masuk.
              </p>
            </div>
            <div className="rounded-lg bg-slate-800/50 border border-slate-800 p-3.5">
              <p className="font-medium text-slate-200">Otorisasi Terpadu</p>
              <p className="mt-1 text-slate-400 leading-relaxed">
                Hak akses berbasis Jabatan, Jenis Anggota, &amp; Hak Istimewa.
              </p>
            </div>
          </div>

          <p className="text-xs text-slate-500">
            &copy; {new Date().getFullYear()} Core Koperasi. Seluruh hak cipta
            dilindungi.
          </p>
        </div>
      </aside>

      {/* Panel Kanan: Area Konten Form */}
      <div className="lg:col-span-7 xl:col-span-8 flex flex-col min-h-screen">
        {/* Header Mobile / Top Bar */}
        <header className="flex items-center justify-between px-6 py-4 lg:px-10 border-b border-slate-200/80 bg-white/80 backdrop-blur-sm">
          <Link href="/" className="flex lg:hidden items-center gap-2.5">
            <div className="h-8 w-8 rounded-md bg-slate-900 text-white flex items-center justify-center font-bold text-sm">
              KP
            </div>
            <span className="font-semibold text-sm text-slate-900">
              Core Koperasi
            </span>
          </Link>
          <div className="hidden lg:block text-xs text-slate-500">
            Modul Autentikasi &amp; Registrasi Individu
          </div>
          <Link
            href="/"
            className="text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors"
          >
            &larr; Kembali ke Beranda
          </Link>
        </header>

        {/* Main Content */}
        <main className="flex-1 flex items-center justify-center p-6 sm:p-10">
          {children}
        </main>
      </div>
    </div>
  );
}
