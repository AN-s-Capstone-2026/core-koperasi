"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchCurrentUser, logoutUser } from "@/lib/auth";
import { MeResponseData } from "@/types/auth";
import { useRouter } from "next/navigation";
import RoleSwitcher from "./_components/RoleSwitcher";
import { useRoleTersedia } from "./_hooks/useRoleTersedia";

const NAV_ITEMS = [
  { id: "overview", label: "Ringkasan", badge: "Utama" },
  { id: "individu", label: "Data Individu", badge: "Segera" },
  { id: "koperasi", label: "Keanggotaan Koperasi", badge: "Segera" },
  { id: "jabatan", label: "Jabatan & Hak Akses", badge: "Segera" },
  { id: "pengaturan", label: "Pengaturan Akun", badge: null },
];

export default function DashboardPage() {
  const router = useRouter();
  const [activeNav, setActiveNav] = useState("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [user, setUser] = useState<MeResponseData | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const roles = useRoleTersedia();

  const handleLogout = async () => {
    setIsLoggingOut(true);
    const token = localStorage.getItem("access_token");
    if (token) {
      await logoutUser(token);
    }
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    router.replace("/login");
  };

  useEffect(() => {
    const token = localStorage.getItem("access_token");
    if (!token) {
      router.replace("/login");
      return;
    }

    fetchCurrentUser(token)
      .then((data) => {
        setUser(data);
        setLoadingUser(false);
      })
      .catch((err) => {
        console.error("Failed to fetch /me", err);
        localStorage.removeItem("access_token");
        localStorage.removeItem("refresh_token");
        router.replace("/login");
      });
  }, []);

  if (loadingUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center space-y-2">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-900 border-t-transparent mx-auto" />
          <p className="text-xs text-slate-500">Memeriksa sesi login...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200">
        {/* Brand */}
        <div className="h-16 px-6 flex items-center justify-between border-b border-slate-200">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-slate-900 text-white flex items-center justify-center font-bold text-xs">
              KP
            </div>
            <div>
              <span className="block font-semibold text-sm text-slate-900 leading-none">
                Core Koperasi
              </span>
              <span className="block text-[11px] text-slate-500 mt-1">
                Portal Pengguna
              </span>
            </div>
          </Link>
        </div>

        {/* Navigation List */}
        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
          <div className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Menu Navigasi
          </div>
          {NAV_ITEMS.map((item) => {
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                className={`w-full flex items-center justify-between rounded-lg px-3 py-2.5 text-xs font-medium transition cursor-pointer ${
                  isActive
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <span>{item.label}</span>
                {item.badge && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      isActive
                        ? "bg-slate-800 text-slate-200"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer */}
        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="flex items-center gap-2.5 px-1">
            <div className="h-8 w-8 shrink-0 rounded-full bg-slate-900 text-white flex items-center justify-center text-xs font-semibold">
              {(user?.email ?? "U").charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-slate-900">
                {user?.username ?? "Pengguna"}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {user?.email ?? "—"}
              </p>
            </div>
          </div>

          <RoleSwitcher roles={roles} aktif="Anggota" />

          <button
            type="button"
            onClick={handleLogout}
            disabled={isLoggingOut}
            className="w-full inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition cursor-pointer"
          >
            {isLoggingOut ? "Mengeluarkan Akun..." : "Logout"}
          </button>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex-1 flex flex-col lg:pl-64 min-h-screen">
        {/* Topbar */}
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between sticky top-0 z-10">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="lg:hidden rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Menu
            </button>
            <div>
              <h1 className="text-sm sm:text-base font-semibold text-slate-900">
                Dashboard
              </h1>
              <p className="text-[11px] text-slate-500 hidden sm:block">
                Ringkasan akun dan ruang kerja koperasi
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {user?.email_terverifikasi ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[11px] font-medium text-emerald-800">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Email Terverifikasi ({user.status})
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-1 text-[11px] font-medium text-amber-800">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                Status: Belum Terverifikasi
              </span>
            )}

            <div className="h-8 w-8 rounded-full bg-slate-900 text-white flex items-center justify-center text-xs font-semibold">
              U
            </div>
          </div>
        </header>

        {/* Mobile Menu Dropdown */}
        {mobileMenuOpen && (
          <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-3 space-y-1">
            {roles.length > 1 && (
              <div className="pb-2 mb-1 border-b border-slate-100">
                <RoleSwitcher roles={roles} aktif="Anggota" arah="bawah" />
              </div>
            )}
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveNav(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium ${
                  activeNav === item.id
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <span>{item.label}</span>
                {item.badge && (
                  <span className="text-[10px] opacity-75">{item.badge}</span>
                )}
              </button>
            ))}
          </div>
        )}

        {/* Content Area */}
        <main className="flex-1 p-6 sm:p-8 max-w-6xl w-full mx-auto space-y-6">
          {/* Welcome Banner */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-700">
                <span>✓ Akun User Berhasil Terdaftar</span>
              </div>
              <h2 className="text-lg font-semibold text-slate-900">
                Selamat Datang di Dashboard Core Koperasi
              </h2>
              <p className="text-xs text-slate-500 max-w-2xl leading-relaxed">
                Ini adalah kerangka dasar halaman dashboard. Konten, statistik
                simpanan/pinjaman, serta formulir kelengkapan{" "}
                <span className="font-medium text-slate-700">
                  Data Individu
                </span>{" "}
                akan ditempatkan pada area ini.
              </p>
            </div>
            <div className="shrink-0">
              <Link
                href="/dashboard/individu"
                className="inline-flex items-center rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800 transition cursor-pointer"
              >
                Lengkapi Data Individu
              </Link>
            </div>
          </section>

          {/* Placeholder Summary Cards (4 Kolom) */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                label: "Status Akun User",
                value: "Terdaftar",
                note: "Menunggu verifikasi email",
              },
              {
                label: "Profil Individu",
                value: "Belum Lengkap",
                note: "NIK & alamat belum diisi",
              },
              {
                label: "Afiliasi Koperasi",
                value: "-",
                note: "Belum terhubung ke koperasi",
              },
              {
                label: "Peran & Hak Akses",
                value: "Pengguna Baru",
                note: "Akses dasar portal",
              },
            ].map((card, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2"
              >
                <p className="text-xs font-medium text-slate-500">
                  {card.label}
                </p>
                <p className="text-base font-semibold text-slate-900">
                  {card.value}
                </p>
                <p className="text-[11px] text-slate-400">{card.note}</p>
              </div>
            ))}
          </section>

          {/* Main Grid Skeleton (2 Kolom) */}
          <section className="grid lg:grid-cols-12 gap-6">
            {/* Area Konten Utama */}
            <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col justify-between min-h-[280px]">
              <div className="border-b border-slate-100 pb-4 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Area Modul Utama (
                    {NAV_ITEMS.find((n) => n.id === activeNav)?.label})
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Placeholder untuk tabel atau komponen fitur yang akan
                    ditentukan selanjutnya
                  </p>
                </div>
                <span className="rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-mono text-slate-600">
                  Skeleton UI
                </span>
              </div>

              <div className="my-auto py-12 flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-lg bg-slate-50/50 p-6 mt-4">
                <p className="text-xs font-semibold text-slate-700">
                  Konten Modul Belum Ditentukan
                </p>
                <p className="text-xs text-slate-500 mt-1 max-w-md">
                  Bagian ini disiapkan untuk menampilkan data dinamis sesuai
                  kebutuhan fitur koperasi yang sedang dirancang.
                </p>
              </div>
            </div>

            {/* Panel Samping: Tahapan / Checklist Onboarding */}
            <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Langkah Selanjutnya
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Alur tahapan pengguna baru
                </p>
              </div>

              <ol className="space-y-3 text-xs">
                {/* Langkah 1: Registrasi Akun User */}
                <li className="flex items-start gap-3 p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200/70">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                    ✓
                  </span>
                  <div>
                    <p className="font-semibold text-slate-900">
                      1. Registrasi Akun User
                    </p>
                    <p className="text-slate-500 mt-0.5">
                      Email dan password telah didaftarkan.
                    </p>
                  </div>
                </li>

                {/* Langkah 2: Verifikasi Email (Otomatis hijau jika email_terverifikasi == true) */}
                <li
                  className={`flex items-start gap-3 p-2.5 rounded-lg border transition ${
                    user?.email_terverifikasi
                      ? "bg-emerald-50/70 border-emerald-200/70"
                      : "bg-slate-50 border-slate-200/80"
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                      user?.email_terverifikasi
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-900 text-white"
                    }`}
                  >
                    {user?.email_terverifikasi ? "✓" : "2"}
                  </span>
                  <div>
                    <p className="font-semibold text-slate-900">
                      2. Verifikasi Email
                    </p>
                    <p className="text-slate-500 mt-0.5">
                      {user?.email_terverifikasi
                        ? "Email telah berhasil diverifikasi."
                        : "Konfirmasi tautan verifikasi untuk mengaktifkan status akun."}
                    </p>
                  </div>
                </li>

                {/* Langkah 3: Isi Biodata Individu */}
                <li className="flex items-start gap-3 p-2.5 rounded-lg bg-slate-50 border border-slate-200/80">
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                      user?.email_terverifikasi
                        ? "bg-slate-900 text-white"
                        : "bg-slate-200 text-slate-700"
                    }`}
                  >
                    3
                  </span>
                  <div>
                    <p className="font-semibold text-slate-900">
                      3. Isi Biodata Individu
                    </p>
                    <p className="text-slate-500 mt-0.5">
                      Lengkapi NIK, Nama, TTL, No. Telepon, dan Alamat.
                    </p>
                  </div>
                </li>
              </ol>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
