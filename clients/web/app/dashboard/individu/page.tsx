"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { createIndividu, updateIndividu, fetchCurrentUser } from "@/lib/auth";
import type {
  CreateIndividuPayload,
  UpdateIndividuPayload,
} from "@/types/auth";

function FormIndividuContent() {
  const router = useRouter();
  const params = useSearchParams();

  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isEditMode, setIsEditMode] = useState(false);

  const [formData, setFormData] = useState({
    nama_depan: "",
    nama_belakang: "",
    nik: "",
    jenis_kelamin: "" as "L" | "P" | "",
    tempat_lahir: "",
    tanggal_lahir: "",
    kota: "",
    kecamatan: "",
    desa: "",
    rt_rw: "",
  });

  const [teleponList, setTeleponList] = useState<string[]>([""]);
  const [initialTeleponList, setInitialTeleponList] = useState<string[]>([]);

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Validasi kolom wajib backend
  const requiredFieldsMissing: string[] = [];
  if (isEditMode) {
    if (!formData.kota.trim()) requiredFieldsMissing.push("Kota/Kabupaten");
    if (!formData.kecamatan.trim()) requiredFieldsMissing.push("Kecamatan");
    if (!formData.desa.trim()) requiredFieldsMissing.push("Desa/Kelurahan");
    if (!formData.rt_rw.trim()) requiredFieldsMissing.push("RT/RW");
    const hasValidPhone = teleponList.some((t) => t.trim().length >= 8);
    if (!hasValidPhone)
      requiredFieldsMissing.push("Nomor Telepon Utama (min 8 digit)");
  } else {
    if (!formData.nama_depan.trim()) requiredFieldsMissing.push("Nama Depan");
    if (formData.nik.trim().length !== 16)
      requiredFieldsMissing.push("NIK (16 digit angka)");
    if (!formData.jenis_kelamin) requiredFieldsMissing.push("Jenis Kelamin");
    if (!formData.tempat_lahir.trim())
      requiredFieldsMissing.push("Tempat Lahir");
    if (!formData.tanggal_lahir) requiredFieldsMissing.push("Tanggal Lahir");
    const hasValidPhone = teleponList.some((t) => t.trim().length >= 8);
    if (!hasValidPhone)
      requiredFieldsMissing.push("Nomor Telepon Utama (min 8 digit)");
    if (!formData.kota.trim()) requiredFieldsMissing.push("Kota/Kabupaten");
    if (!formData.kecamatan.trim()) requiredFieldsMissing.push("Kecamatan");
    if (!formData.desa.trim()) requiredFieldsMissing.push("Desa/Kelurahan");
    if (!formData.rt_rw.trim()) requiredFieldsMissing.push("RT/RW");
  }

  const isFormValid = requiredFieldsMissing.length === 0;
  const backHref =
    params.get("from") === "anggota"
      ? "/dashboard/anggota/data-individu"
      : "/dashboard/data-individu";

  useEffect(() => {
    const token = localStorage.getItem("access_token");
    if (!token) {
      router.replace("/login");
      return;
    }

    fetchCurrentUser(token)
      .then((user) => {
        if (user.individu) {
          setIsEditMode(true);
          setFormData({
            nama_depan: user.individu.nama_depan || "",
            nama_belakang: user.individu.nama_belakang || "",
            nik: user.individu.nik || "",
            jenis_kelamin: (user.individu.jenis_kelamin as "L" | "P") || "",
            tempat_lahir: user.individu.tempat_lahir || "",
            tanggal_lahir: user.individu.tanggal_lahir || "",
            kota: user.individu.kota || "",
            kecamatan: user.individu.kecamatan || "",
            desa: user.individu.desa || "",
            rt_rw: user.individu.rt_rw || "",
          });

          if (user.individu.no_telepon && user.individu.no_telepon.length > 0) {
            setTeleponList(user.individu.no_telepon);
            setInitialTeleponList(user.individu.no_telepon);
          }
        } else {
          setIsEditMode(false);
        }
        setCheckingAuth(false);
      })
      .catch((err) => {
        console.error("Gagal mengambil data profil:", err);
        setCheckingAuth(false);
      });
  }, [router]);

  const handleTeleponChange = (index: number, val: string) => {
    // Memperbolehkan angka dan tanda plus di depan jika ada, atau bintang sensor jika belum diubah
    const cleanVal = val.replace(/[^\d+*]/g, "");
    const updated = [...teleponList];
    updated[index] = cleanVal;
    setTeleponList(updated);
    if (error) setError(null);
  };

  const addTelepon = () => {
    if (teleponList.length < 5) {
      setTeleponList([...teleponList, ""]);
    }
  };

  const removeTelepon = (index: number) => {
    if (teleponList.length > 1) {
      setTeleponList(teleponList.filter((_, i) => i !== index));
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    const token = localStorage.getItem("access_token");
    if (!token) {
      setError("Sesi Anda tidak ditemukan. Silakan login kembali.");
      router.replace("/login");
      return;
    }

    // ==========================================
    // 1. ALUR SUBMIT MODE EDIT (PATCH /me/individu)
    // ==========================================
    if (isEditMode) {
      if (!formData.kota.trim()) {
        setError("Kota / Kabupaten domisili wajib diisi.");
        return;
      }
      if (!formData.kecamatan.trim()) {
        setError("Kecamatan domisili wajib diisi.");
        return;
      }
      if (!formData.desa.trim()) {
        setError("Desa / Kelurahan domisili wajib diisi.");
        return;
      }
      if (!formData.rt_rw.trim()) {
        setError("RT / RW domisili wajib diisi.");
        return;
      }
      const cleanTelepons = teleponList
        .map((t) => t.trim())
        .filter((t) => t.length > 0);

      if (cleanTelepons.length === 0) {
        setError("Minimal 1 nomor telepon / WhatsApp wajib diisi.");
        return;
      }

      // Deteksi apakah nomor telepon telah diubah dari nilai awal
      const isTeleponChanged =
        JSON.stringify(cleanTelepons) !== JSON.stringify(initialTeleponList);

      let finalTeleponPayload: string[] | undefined = undefined;

      if (isTeleponChanged) {
        const hasMasked = cleanTelepons.some((t) => t.includes("*"));
        if (hasMasked) {
          setError(
            "Nomor telepon mengandung tanda bintang sensor (*). Silakan ketik nomor telepon lengkap untuk memperbaruinya.",
          );
          return;
        }

        for (const tel of cleanTelepons) {
          const digitsOnly = tel.replace(/\D/g, "");
          if (digitsOnly.length < 8 || digitsOnly.length > 16) {
            setError(
              `Nomor telepon "${tel}" tidak valid. Pastikan panjangnya antara 8-16 digit angka.`,
            );
            return;
          }
        }
        finalTeleponPayload = cleanTelepons;
      }

      setIsSubmitting(true);

      try {
        const payload: UpdateIndividuPayload = {
          kota: formData.kota.trim(),
          kecamatan: formData.kecamatan.trim() || undefined,
          desa: formData.desa.trim() || undefined,
          rt_rw: formData.rt_rw.trim() || undefined,
          ...(finalTeleponPayload ? { no_telepon: finalTeleponPayload } : {}),
        };

        const result = await updateIndividu(payload, token);

        if (!result.success) {
          if (result.error.code === "NO_FIELD") {
            setError("Tidak ada perubahan data yang disimpan.");
          } else if (result.error.code === "EMPTY_KOTA") {
            setError("Kota / Kabupaten tidak boleh kosong.");
          } else if (result.error.code === "EMPTY_KECAMATAN") {
            setError("Kecamatan tidak boleh kosong.");
          } else if (result.error.code === "EMPTY_DESA") {
            setError("Desa tidak boleh kosong.");
          } else if (result.error.code === "EMPTY_RTRW") {
            setError("RT/RW tidak boleh kosong.");
          } else if (result.error.code === "INVALID_TELEPON") {
            setError(result.error.message || "Nomor telepon tidak valid.");
          } else if (result.error.code === "INDIVIDU_NOT_FOUND") {
            setError(
              "Data individu belum ditemukan. Silakan lengkapi profil baru.",
            );
          } else if (result.error.code === "UNAUTHORIZED") {
            setError("Sesi telah berakhir. Silakan login kembali.");
            localStorage.removeItem("access_token");
            router.replace("/login");
          } else {
            setError(
              result.error.message || "Gagal memperbarui data individu.",
            );
          }
          setIsSubmitting(false);
          return;
        }

        setSuccess(true);
        setTimeout(() => {
          router.push(backHref);
        }, 1500);
      } catch (err) {
        console.error("Error update individu:", err);
        setError("Gagal terhubung ke server. Pastikan backend aktif.");
        setIsSubmitting(false);
      }
      return;
    }

    // ==========================================
    // 2. ALUR SUBMIT MODE CREATE (POST /me/individu)
    // ==========================================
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

    if (!formData.tempat_lahir.trim()) {
      setError("Tempat lahir wajib diisi sesuai KTP.");
      return;
    }

    const cleanTelepons = teleponList
      .map((t) => t.trim())
      .filter((t) => t.length > 0);

    if (cleanTelepons.length === 0) {
      setError("Minimal 1 nomor telepon / WhatsApp wajib diisi.");
      return;
    }

    for (const tel of cleanTelepons) {
      const digitsOnly = tel.replace(/\D/g, "");
      if (digitsOnly.length < 8 || digitsOnly.length > 16) {
        setError(
          `Nomor telepon "${tel}" tidak valid. Pastikan panjangnya antara 8-16 digit angka.`,
        );
        return;
      }
    }

    if (cleanTelepons.length > 5) {
      setError("Maksimal 5 nomor telepon yang diperbolehkan.");
      return;
    }

    if (!formData.kota.trim()) {
      setError("Kota / Kabupaten domisili wajib diisi.");
      return;
    }

    if (!formData.kecamatan.trim()) {
      setError("Kecamatan domisili wajib diisi.");
      return;
    }

    if (!formData.desa.trim()) {
      setError("Desa / Kelurahan domisili wajib diisi.");
      return;
    }

    if (!formData.rt_rw.trim()) {
      setError("RT / RW domisili wajib diisi.");
      return;
    }

    setIsSubmitting(true);

    try {
      const payload: CreateIndividuPayload = {
        nama_depan: formData.nama_depan.trim(),
        nama_belakang: formData.nama_belakang.trim() || undefined,
        nik: cleanNIK,
        jenis_kelamin: formData.jenis_kelamin,
        tempat_lahir: formData.tempat_lahir.trim() || undefined,
        tanggal_lahir: formData.tanggal_lahir,
        kota: formData.kota.trim(),
        kecamatan: formData.kecamatan.trim() || undefined,
        desa: formData.desa.trim() || undefined,
        rt_rw: formData.rt_rw.trim() || undefined,
        no_telepon: cleanTelepons,
      };

      const result = await createIndividu(payload, token);

      if (!result.success) {
        if (result.error.code === "INDIVIDU_EXISTS") {
          setError(
            "Data individu sudah pernah dibuat untuk akun ini. Gunakan mode perbarui data.",
          );
        } else if (result.error.code === "NIK_TAKEN") {
          setError(
            "NIK tersebut sudah terdaftar pada akun lain. Periksa kembali NIK Anda.",
          );
        } else if (result.error.code === "INVALID_NIK") {
          setError("NIK harus 16 digit angka.");
        } else if (result.error.code === "INVALID_TELEPON") {
          setError(
            result.error.message ||
              "Nomor telepon tidak valid. Minimal 1 nomor telepon wajib diisi.",
          );
        } else if (result.error.code === "INVALID_DATE") {
          setError("Format tanggal lahir harus YYYY-MM-DD.");
        } else if (result.error.code === "INVALID_GENDER") {
          setError(
            "Silakan pilih jenis kelamin Anda (Laki-laki atau Perempuan).",
          );
        } else if (result.error.code === "MISSING_FIELD") {
          setError(
            "Mohon lengkapi seluruh field wajib (Nama Depan, NIK, Kota, dan No. Telepon).",
          );
        } else if (result.error.code === "UNAUTHORIZED") {
          setError("Sesi telah berakhir. Silakan login kembali.");
          localStorage.removeItem("access_token");
          router.replace("/login");
        } else {
          setError(
            result.error.message ||
              "Gagal menyimpan data individu. Silakan coba lagi.",
          );
        }
        setIsSubmitting(false);
        return;
      }

      setSuccess(true);
      setTimeout(() => {
        router.push(backHref);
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
          <p className="text-xs text-slate-500">Memeriksa data profil...</p>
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
          href={backHref}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors"
        >
          <span>← Kembali ke Data Individu</span>
        </Link>
      </header>

      {/* Main Content Form */}
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-8">
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs p-6 sm:p-8">
          {/* Header Card */}
          <div className="mb-6 pb-6 border-b border-slate-100">
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold mb-2 ${
                isEditMode
                  ? "bg-blue-600 text-white border border-blue-700"
                  : "bg-slate-200 text-slate-800 border border-slate-300"
              }`}
            >
              {isEditMode
                ? "Mode Pembaruan: Domisili & Kontak"
                : "Langkah 3: Kelengkapan Profil"}
            </span>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              {isEditMode ? "Perbarui Data Individu" : "Formulir Data Individu"}
            </h1>
            <p className="mt-1.5 text-xs sm:text-sm text-slate-500 leading-relaxed">
              {isEditMode
                ? "Anda dapat memperbarui informasi alamat domisili dan kontak telepon Anda. Data identitas kependudukan (KTP) terkunci untuk menjaga keabsahan data keanggotaan."
                : "Silakan lengkapi informasi identitas kependudukan, nomor telepon, dan domisili Anda sesuai dengan KTP untuk verifikasi keanggotaan koperasi."}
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
                  {isEditMode
                    ? "Perubahan Data Individu Berhasil Disimpan!"
                    : "Data Individu Berhasil Disimpan!"}
                </p>
                <p className="mt-0.5 text-emerald-700">
                  Profil Anda telah berhasil diperbarui. Mengalihkan kembali ke
                  dashboard...
                </p>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Bagian 1: Data Identitas Kependudukan */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  1. Data Identitas Kependudukan
                </h2>
                {isEditMode && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                    <span>🔒</span> Terkunci (Sesuai KTP)
                  </span>
                )}
              </div>

              {isEditMode && (
                <div className="rounded-lg border border-slate-200/90 bg-slate-50/70 px-3.5 py-2.5 text-[11px] text-slate-500 leading-relaxed">
                  Identitas kependudukan bersifat permanen. Jika ada kekeliruan
                  pada NIK, nama, atau tanggal lahir, silakan hubungi pengurus
                  koperasi.
                </div>
              )}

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
                    required
                    disabled={isEditMode || isSubmitting || success}
                    placeholder="Contoh: Budi"
                    value={formData.nama_depan}
                    onChange={(e) => {
                      setFormData({ ...formData, nama_depan: e.target.value });
                      if (error) setError(null);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-hidden focus:ring-2 focus:ring-slate-900/10 disabled:bg-slate-100/80 disabled:text-slate-600 disabled:cursor-not-allowed transition"
                  />
                </div>

                <div>
                  <label
                    htmlFor="nama_belakang"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Nama Belakang{" "}
                    <span className="text-slate-400 font-normal">
                      (Opsional)
                    </span>
                  </label>
                  <input
                    id="nama_belakang"
                    type="text"
                    disabled={isEditMode || isSubmitting || success}
                    placeholder="Contoh: Santoso"
                    value={formData.nama_belakang}
                    onChange={(e) => {
                      setFormData({
                        ...formData,
                        nama_belakang: e.target.value,
                      });
                      if (error) setError(null);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-hidden focus:ring-2 focus:ring-slate-900/10 disabled:bg-slate-100/80 disabled:text-slate-600 disabled:cursor-not-allowed transition"
                  />
                </div>
              </div>

              {/* NIK */}
              <div>
                <label
                  htmlFor="nik"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Nomor Induk Kependudukan (NIK){" "}
                  <span className="text-red-500">*</span>
                </label>
                <input
                  id="nik"
                  type="text"
                  required
                  maxLength={16}
                  disabled={isEditMode || isSubmitting || success}
                  placeholder="16 digit NIK sesuai KTP"
                  value={formData.nik}
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D/g, ""); // hanya angka
                    setFormData({ ...formData, nik: val });
                    if (error) setError(null);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-hidden focus:ring-2 focus:ring-slate-900/10 disabled:bg-slate-100/80 disabled:text-slate-600 disabled:cursor-not-allowed transition"
                />
                {!isEditMode && (
                  <p className="mt-1 text-[11px] text-slate-400">
                    {formData.nik.length}/16 digit angka
                  </p>
                )}
              </div>

              {/* Jenis Kelamin */}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-2">
                  Jenis Kelamin <span className="text-red-500">*</span>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label
                    className={`flex items-center justify-center gap-2 p-3 rounded-lg border text-xs font-medium select-none ${
                      isEditMode
                        ? "cursor-not-allowed opacity-80"
                        : "cursor-pointer"
                    } transition ${
                      formData.jenis_kelamin === "L"
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="jenis_kelamin"
                      value="L"
                      disabled={isEditMode || isSubmitting || success}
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
                    className={`flex items-center justify-center gap-2 p-3 rounded-lg border text-xs font-medium select-none ${
                      isEditMode
                        ? "cursor-not-allowed opacity-80"
                        : "cursor-pointer"
                    } transition ${
                      formData.jenis_kelamin === "P"
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="jenis_kelamin"
                      value="P"
                      disabled={isEditMode || isSubmitting || success}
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
                    Tempat Lahir <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="tempat_lahir"
                    type="text"
                    required
                    disabled={isEditMode || isSubmitting || success}
                    placeholder="Contoh: Bandung"
                    value={formData.tempat_lahir}
                    onChange={(e) => {
                      setFormData({
                        ...formData,
                        tempat_lahir: e.target.value,
                      });
                      if (error) setError(null);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-hidden focus:ring-2 focus:ring-slate-900/10 disabled:bg-slate-100/80 disabled:text-slate-600 disabled:cursor-not-allowed transition"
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
                    required
                    disabled={isEditMode || isSubmitting || success}
                    value={formData.tanggal_lahir}
                    onChange={(e) => {
                      setFormData({
                        ...formData,
                        tanggal_lahir: e.target.value,
                      });
                      if (error) setError(null);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-hidden focus:ring-2 focus:ring-slate-900/10 disabled:bg-slate-100/80 disabled:text-slate-600 disabled:cursor-not-allowed transition"
                  />
                </div>
              </div>
            </div>

            <hr className="border-slate-100" />

            {/* Bagian 2: Kontak & Nomor Telepon */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    2. Kontak & Nomor Telepon
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Minimal 1 nomor telepon / WhatsApp wajib diisi (maksimal 5
                    nomor).
                  </p>
                </div>
              </div>

              {isEditMode && (
                <div className="rounded-lg border border-amber-200 bg-amber-50/80 p-3 text-[11px] text-amber-800 leading-relaxed">
                  Nomor telepon saat ini sebagian disamarkan (*). Jika Anda
                  tidak ingin mengubah nomor telepon, biarkan apa adanya. Jika
                  ingin memperbarui, silakan ketik ulang nomor telepon baru
                  secara lengkap.
                </div>
              )}

              <div className="space-y-3">
                {teleponList.map((tel, idx) => (
                  <div key={idx} className="flex items-start gap-2">
                    <div className="flex-1">
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">
                        {idx === 0 ? (
                          <>
                            Nomor Telepon / WhatsApp Utama{" "}
                            <span className="text-red-500">*</span>
                          </>
                        ) : (
                          <>
                            Nomor Cadangan #{idx + 1}{" "}
                            <span className="text-slate-400 font-normal">
                              (Opsional)
                            </span>
                          </>
                        )}
                      </label>
                      <input
                        type="tel"
                        required={idx === 0}
                        disabled={isSubmitting || success}
                        placeholder={
                          idx === 0
                            ? "Contoh: 081234567890"
                            : "Nomor telepon cadangan"
                        }
                        value={tel}
                        onChange={(e) =>
                          handleTeleponChange(idx, e.target.value)
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-hidden focus:ring-2 focus:ring-slate-900/10 disabled:bg-slate-50 transition"
                      />
                    </div>

                    {idx > 0 && (
                      <div className="pt-6">
                        <button
                          type="button"
                          disabled={isSubmitting || success}
                          onClick={() => removeTelepon(idx)}
                          className="p-2.5 rounded-lg border border-red-700 bg-red-600 text-white hover:bg-red-700 transition text-xs font-bold inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
                          title="Hapus nomor ini"
                        >
                          <svg
                            className="w-4 h-4"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth={2}
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                            />
                          </svg>
                        </button>
                      </div>
                    )}
                  </div>
                ))}

                {teleponList.length < 5 && (
                  <button
                    type="button"
                    disabled={isSubmitting || success}
                    onClick={addTelepon}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-md transition cursor-pointer mt-1"
                  >
                    <span className="font-bold text-sm leading-none">+</span>
                    <span>Tambah Nomor Cadangan ({teleponList.length}/5)</span>
                  </button>
                )}
              </div>
            </div>

            <hr className="border-slate-100" />

            {/* Bagian 3: Alamat & Domisili */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  3. Alamat & Domisili
                </h2>
                {isEditMode && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-white bg-blue-600 border border-blue-700 px-2.5 py-0.5 rounded-full">
                    Dapat Diperbarui
                  </span>
                )}
              </div>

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
                    required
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
                    Kecamatan <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="kecamatan"
                    type="text"
                    required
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
                    Desa / Kelurahan <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="desa"
                    type="text"
                    required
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
                    RT / RW <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="rt_rw"
                    type="text"
                    required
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

            <div className="pt-2 flex flex-col sm:flex-row items-center gap-3">
              <button
                type="submit"
                disabled={!isFormValid || isSubmitting || success}
                className="w-full sm:w-auto flex-1 inline-flex items-center justify-center rounded-lg bg-slate-900 px-6 py-2.5 text-sm font-medium text-white hover:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-slate-900 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition"
              >
                {isSubmitting ? (
                  <span className="inline-flex items-center gap-2">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    {isEditMode ? "Memperbarui Data..." : "Menyimpan Data..."}
                  </span>
                ) : isEditMode ? (
                  "Simpan Perubahan Data"
                ) : (
                  "Simpan Data Individu"
                )}
              </button>

              <Link
                href={backHref}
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

export default function FormIndividuPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500 shadow-xs">
          Memuat halaman…
        </div>
      }
    >
      <FormIndividuContent />
    </Suspense>
  );
}
