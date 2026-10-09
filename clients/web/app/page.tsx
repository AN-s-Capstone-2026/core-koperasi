import Link from "next/link";

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Navbar */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-slate-900 text-white flex items-center justify-center font-bold text-sm">
              KP
            </div>
            <div>
              <span className="block font-semibold text-sm text-slate-900">
                Core Koperasi
              </span>
              <span className="block text-[11px] text-slate-500">
                Sistem Informasi &amp; Manajemen Koperasi
              </span>
            </div>
          </div>

          <nav className="flex items-center gap-3">
            <Link
              href="/login"
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              Masuk
            </Link>
            <Link
              href="/register"
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition"
            >
              Daftar Akun
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1 flex items-center">
        <div className="mx-auto max-w-6xl px-6 py-16 grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Modul User Management &amp; Keanggotaan (ERD v0.1 Terbaru)
            </div>

            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 leading-tight">
              Portal Layanan Anggota, Pengelola, dan Organisasi Koperasi.
            </h1>

            <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
              Buat akun <span className="font-medium text-slate-800">User</span>{" "}
              dengan cepat menggunakan Gmail dan Username, lalu lengkapi profil{" "}
              <span className="font-medium text-slate-800">Individu</span> untuk
              terhubung dengan keanggotaan dan kepengurusan koperasi.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href="/login"
                className="rounded-lg bg-slate-900 px-6 py-3 text-sm font-medium text-white hover:bg-slate-800 transition"
              >
                Masuk ke Akun
              </Link>
              <Link
                href="/register"
                className="rounded-lg border border-slate-300 bg-white px-6 py-3 text-sm font-medium text-slate-800 hover:bg-slate-100 transition"
              >
                Daftar Akun User Baru
              </Link>
            </div>
          </div>
          =
        </div>
      </main>
    </div>
  );
}
