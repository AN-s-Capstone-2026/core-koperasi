"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { createIndividu } from "@/lib/auth";
import type { CreateIndividuPayload } from "@/types/auth";

export default function FormIndividuPage() {
  const router = useRouter();

  const [checkingAuth, setCheckingAuth] = useState(true);
  const [formData, setFormData] = useState<CreateIndividuPayload>({
    nama_depan: "",
    nama_belakang: "",
    nik: "",
    jenis_kelamin: "",
    tempat_lahir: "",
    tanggal_lahir: "",
    kota: "",
    kecamatan: "",
    desa: "",
    rt_rw: "",
  });

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem("access_token");
    if (!token) {
      router.replace("/login");
    } else {
      setCheckingAuth(false);
    }
  }, [router]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    const token = localStorage.getItem("access_token");
    if (!token) {
      setError("Sesi Anda tidak ditemukan. Silakan login kembali.");
      router.replace("/login");
      return;
    }

    // Validasi Client-side
    if (!formData.nama_depan.trim()) {
      setError("Nama depan wajib diisi.");
      return;
    }

    const cleanNIK = formData.nik.trim();
    if (!cleanNIK) {
      setError("NIK wajib diisi.");
      return;
    }
    if (!/^\d{16}$/.test(cleanNIK)) {
      setError("NIK harus berupa 16 digit angka sesuai KTP.");
      return;
    }

    if (formData.jenis_kelamin !== "L" && formData.jenis_kelamin !== "P") {
      setError("Silakan pilih jenis kelamin Anda (Laki-laki atau Perempuan).");
      return;
    }

    if (!formData.tanggal_lahir) {
      setError("Tanggal lahir wajib diisi.");
      return;
    }

    if (!formData.kota.trim()) {
      setError("Kota / Kabupaten domisili wajib diisi.");
      return;
    }

    setIsSubmitting(true);

    try {
      const payload: CreateIndividuPayload = {
        nama_depan: formData.nama_depan.trim(),
        nama_belakang: formData.nama_belakang?.trim() || undefined,
        nik: cleanNIK,
        jenis_kelamin: formData.jenis_kelamin,
        tempat_lahir: formData.tempat_lahir?.trim() || undefined,
        tanggal_lahir: formData.tanggal_lahir,
        kota: formData.kota.trim(),
        kecamatan: formData.kecamatan?.trim() || undefined,
        desa: formData.desa?.trim() || undefined,
        rt_rw: formData.rt_rw?.trim() || undefined,
      };

      const result = await createIndividu(payload, token);

      if (!result.success) {
        if (result.error.code === "INDIVIDU_EXISTS") {
          setError(
            "Data individu sudah pernah dibuat untuk akun ini. Anda tidak dapat membuat data baru."
          );
        } else if (result.error.code === "NIK_TAKEN") {
          setError("NIK tersebut sudah terdaftar pada akun lain. Periksa kembali NIK Anda.");
        } else if (result.error.code === "INVALID_NIK") {
          setError("NIK harus 16 digit angka.");
        } else if (result.error.code === "UNAUTHORIZED") {
          setError("Sesi telah berakhir. Silakan login kembali.");
          localStorage.removeItem("access_token");
          router.replace("/login");
        } else {
          setError(result.error.message || "Gagal menyimpan data individu. Silakan coba lagi.");
        }
        setIsSubmitting(false);
        return;
      }

      setSuccess(true);
      setTimeout(() => {
        router.push("/dashboard");
      }, 1500);
    } catch (err) {
      console.error("Error submit individu:", err);
      setError("Gagal terhubung ke server. Pastikan backend aktif.");
      setIsSubmitting(false);
    }
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center space-y-2">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-900 border-t-transparent mx-auto" />
          <p className="text-xs text-slate-500">Memeriksa sesi...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Navbar */}
      <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <Link href="/dashboard" className="flex items-center gap-2.5">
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
          <span className="text-slate-300 hidden sm:inline">/</span>
          <span className="text-xs font-medium text-slate-600 hidden sm:inline">
            Data Individu
          </span>
        </div>

        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors"
        >
          <span>← Kembali ke Dashboard</span>
        </Link>
      </header>

      {/* Main Content Form */}
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-8">
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs p-6 sm:p-8">
          {/* Header Card */}
          <div className="mb-6 pb-6 border-b border-slate-100">
            <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 mb-2">
              Langkah 3: Kelengkapan Profil
            </span>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              Formulir Data Individu
            </h1>
            <p className="mt-1.5 text-xs sm:text-sm text-slate-500 leading-relaxed">
              Silakan lengkapi informasi identitas kependudukan Anda sesuai dengan KTP untuk keperluan verifikasi keanggotaan koperasi.
            </p>
          </div>

          {/* Alert Error */}
          {error && (
            <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-700 leading-relaxed flex items-start gap-2.5">
              <span className="font-bold text-red-600">⚠</span>
              <span>{error}</span>
            </div>
          )}

          {/* Alert Success */}
          {success && (
            <div className="mb-6 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-800 leading-relaxed flex items-start gap-2.5">
              <span className="font-bold text-emerald-600">✓</span>
              <div>
                <p className="font-semibold text-emerald-900">
                  Data Individu Berhasil Disimpan!
                </p>
                <p className="mt-0.5 text-emerald-700">
                  Profil Anda telah berhasil ditautkan. Mengalihkan kembali ke dashboard...
                </p>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6" noValidate>
            {/* Bagian 1: Data Identitas Kependudukan */}
            <div className="space-y-4">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                1. Data Identitas Kependudukan
              </h2>

              {/* Nama Depan & Belakang */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="nama_depan"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Nama Depan <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="nama_depan"
                    type="text"
                    disabled={isSubmitting || success}
                    placeholder="Contoh: Budi"
                    value={formData.nama_depan}
                    onChange={(e) => {
                      setFormData({ ...formData, nama_depan: e.target.value });
                      if (error) setError(null);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-hidden focus:ring-2 focus:ring-slate-900/10 disabled:bg-slate-50 transition"
                  />
                </div>

                <div>
                  <label
                    htmlFor="nama_belakang"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Nama Belakang{" "}
                    <span className="text-slate-400 font-normal">(Opsional)</span>
                  </label>
                  <input
                    id="nama_belakang"
                    type="text"
                    disabled={isSubmitting || success}
                    placeholder="Contoh: Santoso"
                    value={formData.nama_belakang}
                    onChange={(e) => {
                      setFormData({ ...formData, nama_belakang: e.target.value });
                      if (error) setError(null);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-hidden focus:ring-2 focus:ring-slate-900/10 disabled:bg-slate-50 transition"
                  />
                </div>
              </div>

              {/* NIK */}
              <div>
                <label
                  htmlFor="nik"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Nomor Induk Kependudukan (NIK) <span className="text-red-500">*</span>
                </label>
                <input
                  id="nik"
                  type="text"
                  maxLength={16}
                  disabled={isSubmitting || success}
                  placeholder="16 digit NIK sesuai KTP"
                  value={formData.nik}
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, ""); // hanya angka
                    setFormData({ ...formData, nik: val });
                    if (error) setError(null);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-hidden focus:ring-2 focus:ring-slate-900/10 disabled:bg-slate-50 transition"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  {formData.nik.length}/16 digit angka
                </p>
              </div>

              {/* Jenis Kelamin */}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-2">
                  Jenis Kelamin <span className="text-red-500">*</span>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label
                    className={`flex items-center justify-center gap-2 p-3 rounded-lg border text-xs font-medium cursor-pointer transition select-none ${
                      formData.jenis_kelamin === "L"
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="jenis_kelamin"
                      value="L"
                      disabled={isSubmitting || success}
                      checked={formData.jenis_kelamin === "L"}
                      onChange={() => {
                        setFormData({ ...formData, jenis_kelamin: "L" });
                        if (error) setError(null);
                      }}
                      className="sr-only"
                    />
                    <span>Laki-laki</span>
                  </label>

                  <label
                    className={`flex items-center justify-center gap-2 p-3 rounded-lg border text-xs font-medium cursor-pointer transition select-none ${
                      formData.jenis_kelamin === "P"
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="jenis_kelamin"
                      value="P"
                      disabled={isSubmitting || success}
                      checked={formData.jenis_kelamin === "P"}
                      onChange={() => {
                        setFormData({ ...formData, jenis_kelamin: "P" });
                        if (error) setError(null);
                      }}
                      className="sr-only"
                    />
                    <span>Perempuan</span>
                  </label>
                </div>
              </div>

              {/* Tempat Lahir & Tanggal Lahir */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="tempat_lahir"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Tempat Lahir{" "}
                    <span className="text-slate-400 font-normal">(Opsional)</span>
                  </label>
                  <input
                    id="tempat_lahir"
                    type="text"
                    disabled={isSubmitting || success}
                    placeholder="Contoh: Bandung"
                    value={formData.tempat_lahir}
                    onChange={(e) => {
                      setFormData({ ...formData, tempat_lahir: e.target.value });
                      if (error) setError(null);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-hidden focus:ring-2 focus:ring-slate-900/10 disabled:bg-slate-50 transition"
                  />
                </div>

                <div>
                  <label
                    htmlFor="tanggal_lahir"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Tanggal Lahir <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="tanggal_lahir"
                    type="date"
                    disabled={isSubmitting || success}
                    value={formData.tanggal_lahir}
                    onChange={(e) => {
                      setFormData({ ...formData, tanggal_lahir: e.target.value });
                      if (error) setError(null);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-hidden focus:ring-2 focus:ring-slate-900/10 disabled:bg-slate-50 transition"
                  />
                </div>
              </div>
            </div>

            <hr className="border-slate-100" />

            {/* Bagian 2: Alamat & Domisili */}
            <div className="space-y-4">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                2. Alamat & Domisili
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="kota"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Kota / Kabupaten <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="kota"
                    type="text"
                    disabled={isSubmitting || success}
                    placeholder="Contoh: Kota Bandung"
                    value={formData.kota}
                    onChange={(e) => {
                      setFormData({ ...formData, kota: e.target.value });
                      if (error) setError(null);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-hidden focus:ring-2 focus:ring-slate-900/10 disabled:bg-slate-50 transition"
                  />
                </div>

                <div>
                  <label
                    htmlFor="kecamatan"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Kecamatan{" "}
                    <span className="text-slate-400 font-normal">(Opsional)</span>
                  </label>
                  <input
                    id="kecamatan"
                    type="text"
                    disabled={isSubmitting || success}
                    placeholder="Contoh: Coblong"
                    value={formData.kecamatan}
                    onChange={(e) => {
                      setFormData({ ...formData, kecamatan: e.target.value });
                      if (error) setError(null);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-hidden focus:ring-2 focus:ring-slate-900/10 disabled:bg-slate-50 transition"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="desa"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Desa / Kelurahan{" "}
                    <span className="text-slate-400 font-normal">(Opsional)</span>
                  </label>
                  <input
                    id="desa"
                    type="text"
                    disabled={isSubmitting || success}
                    placeholder="Contoh: Dago"
                    value={formData.desa}
                    onChange={(e) => {
                      setFormData({ ...formData, desa: e.target.value });
                      if (error) setError(null);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-hidden focus:ring-2 focus:ring-slate-900/10 disabled:bg-slate-50 transition"
                  />
                </div>

                <div>
                  <label
                    htmlFor="rt_rw"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    RT / RW{" "}
                    <span className="text-slate-400 font-normal">(Opsional)</span>
                  </label>
                  <input
                    id="rt_rw"
                    type="text"
                    disabled={isSubmitting || success}
                    placeholder="Contoh: 002/005"
                    value={formData.rt_rw}
                    onChange={(e) => {
                      setFormData({ ...formData, rt_rw: e.target.value });
                      if (error) setError(null);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-hidden focus:ring-2 focus:ring-slate-900/10 disabled:bg-slate-50 transition"
                  />
                </div>
              </div>
            </div>

            {/* Tombol Simpan & Batal */}
            <div className="pt-4 flex flex-col sm:flex-row items-center gap-3">
              <button
                type="submit"
                disabled={isSubmitting || success}
                className="w-full sm:w-auto flex-1 inline-flex items-center justify-center rounded-lg bg-slate-900 px-6 py-2.5 text-sm font-medium text-white hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-slate-900 focus:ring-offset-2 disabled:opacity-60 transition cursor-pointer"
              >
                {isSubmitting ? (
                  <span className="inline-flex items-center gap-2">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    Menyimpan Data...
                  </span>
                ) : (
                  "Simpan Data Individu"
                )}
              </button>

              <Link
                href="/dashboard"
                className="w-full sm:w-auto inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
              >
                Batal
              </Link>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}

