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

          {/* Ringkasan Modul Berdasarkan ERD Terbaru */}
          <div className="lg:col-span-5">
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  Alur Akun &amp; Entitas (ERD v0.1)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Struktur relasi pengguna dan koperasi saat ini:
                </p>
              </div>

              <ul className="space-y-3 text-xs text-slate-600">
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-100 font-semibold text-slate-800">
                    1
                  </span>
                  <div>
                    <span className="font-semibold text-slate-900">
                      Registrasi Akun (User):
                    </span>{" "}
                    Cukup menggunakan Gmail, Username, dan Password untuk
                    membuat akun login.
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-100 font-semibold text-slate-800">
                    2
                  </span>
                  <div>
                    <span className="font-semibold text-slate-900">
                      Profil Individu &amp; Afiliasi Koperasi:
                    </span>{" "}
                    Setelah login, User melengkapi data{" "}
                    <span className="font-medium">Individu</span> yang berelasi
                    dengan <span className="font-medium">Anggota</span>{" "}
                    (beserta <span className="font-medium">Jenis Anggota</span>)
                    maupun <span className="font-medium">Pengelola</span>.
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-100 font-semibold text-slate-800">
                    3
                  </span>
                  <div>
                    <span className="font-semibold text-slate-900">
                      Otorisasi &amp; Hak Akses:
                    </span>{" "}
                    Pengaturan izin melalui{" "}
                    <span className="font-medium">Hak Jabatan</span>,{" "}
                    <span className="font-medium">
                      Hak Akses Anggota Khusus
                    </span>
                    , dan{" "}
                    <span className="font-medium">Hak User Istimewa</span>.
                  </div>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
