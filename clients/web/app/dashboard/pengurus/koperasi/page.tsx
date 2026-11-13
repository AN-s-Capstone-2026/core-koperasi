"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import PengurusShell from "../_components/PengurusShell";
import {
  AlertBox,
  BukanPengurusCard,
  FullPageSpinner,
  InlineSpinner,
} from "../_components/PengurusStates";
import { usePengurusSession } from "../_hooks/usePengurusSession";
import { formatTanggal } from "../_utils/format";
import { fetchDetailKoperasi, updateProfilKoperasi } from "@/lib/koperasi";
import type {
  KoperasiPublicData,
  UpdateKoperasiPayload,
} from "@/types/koperasi";

const SARAN_JENIS_KOPERASI = [
  "Serba Usaha",
  "Konsumen",
  "Produsen",
  "Jasa",
  "Simpan Pinjam",
] as const;

interface FormState {
  nama_koperasi: string;
  jenis: string;
  nomor_telpon: string;
  email: string;
  kota: string;
  kecamatan: string;
  desa: string;
  rt_rw: string;
  koordinat_x: string;
  koordinat_y: string;
}

type FieldErrors = Partial<Record<keyof FormState, string>>;

interface SavedKoordinat {
  x: string;
  y: string;
}

function StatusKoperasiBadge({ status }: { status: string }) {
  const gaya: Record<string, string> = {
    Aktif: "bg-emerald-50 border-emerald-200 text-emerald-800",
    "Tidak Aktif": "bg-slate-100 border-slate-200 text-slate-600",
    Dibubarkan: "bg-red-50 border-red-200 text-red-800",
  };
  const titik: Record<string, string> = {
    Aktif: "bg-emerald-500",
    "Tidak Aktif": "bg-slate-400",
    Dibubarkan: "bg-red-500",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-medium ${
        gaya[status] ?? "bg-slate-100 border-slate-200 text-slate-600"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${titik[status] ?? "bg-slate-400"}`}
      />
      {status}
    </span>
  );
}

function FieldTerkunci({
  label,
  nilai,
  mono,
}: {
  label: string;
  nilai: string;
  mono?: boolean;
}) {
  return (
    <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-medium text-slate-500">{label}</p>
        <span className="shrink-0 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-400">
          Tetap
        </span>
      </div>
      <p
        className={`mt-1 text-xs font-semibold text-slate-800 truncate ${
          mono ? "font-mono" : ""
        }`}
        title={nilai}
      >
        {nilai || "—"}
      </p>
    </div>
  );
}

function parseDesimal(nilai: string): number | null {
  const bersih = nilai.trim().replace(",", ".");
  if (!/^-?\d+(?:\.\d+)?$/.test(bersih)) return null;
  const angka = Number(bersih);
  if (!Number.isFinite(angka)) return null;
  return Number(angka.toFixed(8));
}

function awalFormDariKoperasi(
  koperasi: KoperasiPublicData,
  savedKoord: SavedKoordinat,
): FormState {
  return {
    nama_koperasi: koperasi.nama_koperasi ?? "",
    jenis: koperasi.jenis ?? "",
    nomor_telpon: koperasi.nomor_telpon ?? "",
    email: koperasi.email ?? "",
    kota: koperasi.kota ?? "",
    kecamatan: koperasi.kecamatan ?? "",
    desa: koperasi.desa ?? "",
    rt_rw: koperasi.rt_rw ?? "",
    koordinat_x:
      koperasi.koordinat_x !== null && koperasi.koordinat_x !== undefined
        ? String(koperasi.koordinat_x)
        : savedKoord.x,
    koordinat_y:
      koperasi.koordinat_y !== null && koperasi.koordinat_y !== undefined
        ? String(koperasi.koordinat_y)
        : savedKoord.y,
  };
}

function FormProfilKoperasi({
  koperasi,
  bolehUbah,
  savedKoordinat,
  onSaved,
}: {
  koperasi: KoperasiPublicData;
  bolehUbah: boolean;
  savedKoordinat: SavedKoordinat;
  onSaved: (terbaru: KoperasiPublicData, koord: SavedKoordinat) => void;
}) {
  const router = useRouter();
  const nilaiAwal = useMemo(
    () => awalFormDariKoperasi(koperasi, savedKoordinat),
    [koperasi, savedKoordinat],
  );

  const [form, setForm] = useState<FormState>(nilaiAwal);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [menyimpan, setMenyimpan] = useState(false);
  const [pesanSukses, setPesanSukses] = useState<string | null>(null);
  const [pesanError, setPesanError] = useState<string | null>(null);

  const adaPerubahan = useMemo(() => {
    return (
      form.nama_koperasi.trim() !== nilaiAwal.nama_koperasi.trim() ||
      form.jenis.trim() !== nilaiAwal.jenis.trim() ||
      form.nomor_telpon.trim() !== nilaiAwal.nomor_telpon.trim() ||
      form.email.trim() !== nilaiAwal.email.trim() ||
      form.kota.trim() !== nilaiAwal.kota.trim() ||
      form.kecamatan.trim() !== nilaiAwal.kecamatan.trim() ||
      form.desa.trim() !== nilaiAwal.desa.trim() ||
      form.rt_rw.trim() !== nilaiAwal.rt_rw.trim() ||
      (form.koordinat_x.trim() !== "" &&
        form.koordinat_x.trim() !== nilaiAwal.koordinat_x.trim()) ||
      (form.koordinat_y.trim() !== "" &&
        form.koordinat_y.trim() !== nilaiAwal.koordinat_y.trim())
    );
  }, [form, nilaiAwal]);

  const ubahField = (field: keyof FormState, nilai: string) => {
    setForm((prev) => ({ ...prev, [field]: nilai }));
    if (errors[field]) {
      setErrors((prev) => {
        const salin = { ...prev };
        delete salin[field];
        return salin;
      });
    }
    if (pesanError) setPesanError(null);
    if (pesanSukses) setPesanSukses(null);
  };

  const resetForm = () => {
    setForm(nilaiAwal);
    setErrors({});
    setPesanError(null);
    setPesanSukses(null);
  };

  const validasi = (): boolean => {
    const e: FieldErrors = {};

    const nama = form.nama_koperasi.trim();
    if (!nama) {
      e.nama_koperasi = "Nama koperasi wajib diisi.";
    } else if (nama.length > 100) {
      e.nama_koperasi = "Nama koperasi maksimal 100 karakter.";
    }

    const jenis = form.jenis.trim();
    if (!jenis) {
      e.jenis = "Jenis koperasi wajib diisi.";
    } else if (jenis.length > 50) {
      e.jenis = "Jenis koperasi maksimal 50 karakter.";
    }

    const telp = form.nomor_telpon.trim();
    const digitTelp = telp.replace(/\D/g, "");
    if (!telp) {
      e.nomor_telpon = "Nomor telepon wajib diisi.";
    } else if (telp.length > 20) {
      e.nomor_telpon = "Nomor telepon maksimal 20 karakter.";
    } else if (digitTelp.length < 6) {
      e.nomor_telpon = "Nomor telepon minimal berisi 6 digit angka.";
    } else if (!/^[0-9+\-()\s]+$/.test(telp)) {
      e.nomor_telpon =
        "Nomor telepon hanya boleh berisi angka, spasi, +, -, atau tanda kurung.";
    }

    const email = form.email.trim();
    if (!email) {
      e.email = "Email resmi koperasi wajib diisi.";
    } else if (email.length > 100) {
      e.email = "Email maksimal 100 karakter.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      e.email = "Format alamat email tidak valid.";
    }

    const kota = form.kota.trim();
    if (!kota) {
      e.kota = "Kota / Kabupaten wajib diisi.";
    } else if (kota.length > 50) {
      e.kota = "Kota / Kabupaten maksimal 50 karakter.";
    }

    const kecamatan = form.kecamatan.trim();
    if (!kecamatan) {
      e.kecamatan = "Kecamatan wajib diisi.";
    } else if (kecamatan.length > 50) {
      e.kecamatan = "Kecamatan maksimal 50 karakter.";
    }

    const desa = form.desa.trim();
    if (!desa) {
      e.desa = "Desa / Kelurahan wajib diisi.";
    } else if (desa.length > 50) {
      e.desa = "Desa / Kelurahan maksimal 50 karakter.";
    }

    const rtRw = form.rt_rw.trim();
    if (!rtRw) {
      e.rt_rw = "RT / RW wajib diisi.";
    } else if (rtRw.length > 50) {
      e.rt_rw = "RT / RW maksimal 50 karakter.";
    }

    const rawX = form.koordinat_x.trim();
    if (rawX !== "") {
      const x = parseDesimal(rawX);
      if (x === null) {
        e.koordinat_x = "Latitude harus berupa angka desimal yang valid.";
      } else if (x < -90 || x > 90) {
        e.koordinat_x = "Latitude harus berada di antara -90 dan 90.";
      }
    }

    const rawY = form.koordinat_y.trim();
    if (rawY !== "") {
      const y = parseDesimal(rawY);
      if (y === null) {
        e.koordinat_y = "Longitude harus berupa angka desimal yang valid.";
      } else if (y < -180 || y > 180) {
        e.koordinat_y = "Longitude harus berada di antara -180 dan 180.";
      }
    }

    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    if (!bolehUbah || menyimpan) return;

    setPesanSukses(null);
    setPesanError(null);

    if (!validasi()) return;

    const payload: UpdateKoperasiPayload = {};
    const nama = form.nama_koperasi.trim();
    const jenis = form.jenis.trim();
    const telp = form.nomor_telpon.trim();
    const email = form.email.trim();
    const kota = form.kota.trim();
    const kecamatan = form.kecamatan.trim();
    const desa = form.desa.trim();
    const rtRw = form.rt_rw.trim();

    if (nama !== nilaiAwal.nama_koperasi.trim()) payload.nama_koperasi = nama;
    if (jenis !== nilaiAwal.jenis.trim()) payload.jenis = jenis;
    if (telp !== nilaiAwal.nomor_telpon.trim()) payload.nomor_telpon = telp;
    if (email !== nilaiAwal.email.trim()) payload.email = email;
    if (kota !== nilaiAwal.kota.trim()) payload.kota = kota;
    if (kecamatan !== nilaiAwal.kecamatan.trim()) payload.kecamatan = kecamatan;
    if (desa !== nilaiAwal.desa.trim()) payload.desa = desa;
    if (rtRw !== nilaiAwal.rt_rw.trim()) payload.rt_rw = rtRw;

    const rawX = form.koordinat_x.trim();
    const rawY = form.koordinat_y.trim();
    let koordXBaru = savedKoordinat.x;
    let koordYBaru = savedKoordinat.y;

    if (rawX !== "" && rawX !== nilaiAwal.koordinat_x.trim()) {
      const parsedX = parseDesimal(rawX);
      if (parsedX !== null) {
        payload.koordinat_x = parsedX;
        koordXBaru = String(parsedX);
      }
    }
    if (rawY !== "" && rawY !== nilaiAwal.koordinat_y.trim()) {
      const parsedY = parseDesimal(rawY);
      if (parsedY !== null) {
        payload.koordinat_y = parsedY;
        koordYBaru = String(parsedY);
      }
    }

    if (Object.keys(payload).length === 0) {
      setPesanError("Tidak ada perubahan data untuk disimpan.");
      return;
    }

    const token = localStorage.getItem("access_token");
    if (!token) {
      router.replace("/login");
      return;
    }

    setMenyimpan(true);
    const hasil = await updateProfilKoperasi(token, payload);
    setMenyimpan(false);

    if (!hasil.success) {
      if (hasil.error.code === "UNAUTHORIZED") {
        localStorage.removeItem("access_token");
        localStorage.removeItem("refresh_token");
        router.replace("/login");
        return;
      }

      setPesanError(
        hasil.error.code === "FORBIDDEN"
          ? "Anda tidak memiliki izin (koperasi.update) untuk memperbarui profil koperasi."
          : hasil.error.code === "NO_FIELD"
            ? "Tidak ada perubahan data yang diterima oleh server."
            : hasil.error.code === "INVALID_BODY"
              ? "Format data yang dikirim tidak valid."
              : hasil.error.message,
      );
      return;
    }

    const koordBaru = { x: koordXBaru, y: koordYBaru };
    setForm(awalFormDariKoperasi(hasil.data, koordBaru));
    onSaved(hasil.data, koordBaru);
    setPesanSukses(
      payload.koordinat_x !== undefined || payload.koordinat_y !== undefined
        ? "Profil dan koordinat lokasi koperasi berhasil diperbarui."
        : "Profil koperasi berhasil diperbarui.",
    );
  };

  const latPratinjau = parseDesimal(form.koordinat_x);
  const lngPratinjau = parseDesimal(form.koordinat_y);
  const koordinatSiapPratinjau =
    latPratinjau !== null &&
    lngPratinjau !== null &&
    latPratinjau >= -90 &&
    latPratinjau <= 90 &&
    lngPratinjau >= -180 &&
    lngPratinjau <= 180;

  return (
    <form onSubmit={(ev) => void handleSubmit(ev)} className="space-y-6">
      {!bolehUbah && (
        <AlertBox tone="info">
          Akun Anda belum memiliki izin{" "}
          <code className="font-mono font-semibold">koperasi.update</code>,
          sehingga profil koperasi ditampilkan dalam mode baca-saja. Hubungi
          pengurus berwenang apabila perlu memperbarui data resmi koperasi.
        </AlertBox>
      )}

      {pesanError && <AlertBox tone="error">{pesanError}</AlertBox>}
      {pesanSukses && <AlertBox tone="success">{pesanSukses}</AlertBox>}

      {/* Seksi 2 — Informasi Umum Koperasi */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
        <div className="border-b border-slate-100 pb-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Informasi Umum Koperasi
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Nama resmi dan klasifikasi bidang usaha yang ditampilkan pada
            halaman anggota dan portal koperasi.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="nama-koperasi"
              className="block text-[11px] font-medium text-slate-600 mb-1"
            >
              Nama Koperasi <span className="text-red-500">*</span>
            </label>
            <input
              id="nama-koperasi"
              type="text"
              maxLength={100}
              value={form.nama_koperasi}
              onChange={(e) => ubahField("nama_koperasi", e.target.value)}
              disabled={!bolehUbah || menyimpan}
              placeholder="mis. Koperasi Sejahtera Bersama"
              className={`w-full rounded-lg border bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:ring-2 disabled:bg-slate-50 disabled:text-slate-500 ${
                errors.nama_koperasi
                  ? "border-red-300 focus:ring-red-100"
                  : "border-slate-200 focus:ring-slate-200"
              }`}
            />
            {errors.nama_koperasi ? (
              <p className="mt-1 text-[11px] text-red-600">
                {errors.nama_koperasi}
              </p>
            ) : (
              <p className="mt-1 text-[10px] text-slate-400">
                Maksimal 100 karakter.
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="jenis-koperasi"
              className="block text-[11px] font-medium text-slate-600 mb-1"
            >
              Jenis Koperasi <span className="text-red-500">*</span>
            </label>
            <input
              id="jenis-koperasi"
              type="text"
              maxLength={50}
              value={form.jenis}
              onChange={(e) => ubahField("jenis", e.target.value)}
              disabled={!bolehUbah || menyimpan}
              placeholder="mis. Serba Usaha"
              className={`w-full rounded-lg border bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:ring-2 disabled:bg-slate-50 disabled:text-slate-500 ${
                errors.jenis
                  ? "border-red-300 focus:ring-red-100"
                  : "border-slate-200 focus:ring-slate-200"
              }`}
            />
            {errors.jenis && (
              <p className="mt-1 text-[11px] text-red-600">{errors.jenis}</p>
            )}
            {bolehUbah && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] text-slate-400">Pilihan umum:</span>
                {SARAN_JENIS_KOPERASI.map((saran) => {
                  const aktif =
                    form.jenis.trim().toLowerCase() === saran.toLowerCase();
                  return (
                    <button
                      key={saran}
                      type="button"
                      disabled={menyimpan}
                      onClick={() => ubahField("jenis", saran)}
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-medium transition ${
                        aktif
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {saran}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Seksi 3 — Kontak & Alamat Kantor Resmi */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
        <div className="border-b border-slate-100 pb-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Kontak &amp; Alamat Kantor Resmi
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Saluran komunikasi resmi serta domisili kantor pusat koperasi.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="telepon-koperasi"
              className="block text-[11px] font-medium text-slate-600 mb-1"
            >
              Nomor Telepon Kantor <span className="text-red-500">*</span>
            </label>
            <input
              id="telepon-koperasi"
              type="text"
              maxLength={20}
              value={form.nomor_telpon}
              onChange={(e) => ubahField("nomor_telpon", e.target.value)}
              disabled={!bolehUbah || menyimpan}
              placeholder="mis. 02112345678"
              className={`w-full rounded-lg border bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:ring-2 disabled:bg-slate-50 disabled:text-slate-500 ${
                errors.nomor_telpon
                  ? "border-red-300 focus:ring-red-100"
                  : "border-slate-200 focus:ring-slate-200"
              }`}
            />
            {errors.nomor_telpon ? (
              <p className="mt-1 text-[11px] text-red-600">
                {errors.nomor_telpon}
              </p>
            ) : (
              <p className="mt-1 text-[10px] text-slate-400">
                Maksimal 20 karakter.
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="email-koperasi"
              className="block text-[11px] font-medium text-slate-600 mb-1"
            >
              Email Resmi Koperasi <span className="text-red-500">*</span>
            </label>
            <input
              id="email-koperasi"
              type="email"
              maxLength={100}
              value={form.email}
              onChange={(e) => ubahField("email", e.target.value)}
              disabled={!bolehUbah || menyimpan}
              placeholder="mis. sekretariat@koperasi.co.id"
              className={`w-full rounded-lg border bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:ring-2 disabled:bg-slate-50 disabled:text-slate-500 ${
                errors.email
                  ? "border-red-300 focus:ring-red-100"
                  : "border-slate-200 focus:ring-slate-200"
              }`}
            />
            {errors.email && (
              <p className="mt-1 text-[11px] text-red-600">{errors.email}</p>
            )}
          </div>
        </div>

        <div className="border-t border-slate-100 pt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label
              htmlFor="kota-koperasi"
              className="block text-[11px] font-medium text-slate-600 mb-1"
            >
              Kota / Kabupaten <span className="text-red-500">*</span>
            </label>
            <input
              id="kota-koperasi"
              type="text"
              maxLength={50}
              value={form.kota}
              onChange={(e) => ubahField("kota", e.target.value)}
              disabled={!bolehUbah || menyimpan}
              placeholder="mis. Jakarta Selatan"
              className={`w-full rounded-lg border bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:ring-2 disabled:bg-slate-50 disabled:text-slate-500 ${
                errors.kota
                  ? "border-red-300 focus:ring-red-100"
                  : "border-slate-200 focus:ring-slate-200"
              }`}
            />
            {errors.kota && (
              <p className="mt-1 text-[11px] text-red-600">{errors.kota}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="kecamatan-koperasi"
              className="block text-[11px] font-medium text-slate-600 mb-1"
            >
              Kecamatan <span className="text-red-500">*</span>
            </label>
            <input
              id="kecamatan-koperasi"
              type="text"
              maxLength={50}
              value={form.kecamatan}
              onChange={(e) => ubahField("kecamatan", e.target.value)}
              disabled={!bolehUbah || menyimpan}
              placeholder="mis. Kebayoran Baru"
              className={`w-full rounded-lg border bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:ring-2 disabled:bg-slate-50 disabled:text-slate-500 ${
                errors.kecamatan
                  ? "border-red-300 focus:ring-red-100"
                  : "border-slate-200 focus:ring-slate-200"
              }`}
            />
            {errors.kecamatan && (
              <p className="mt-1 text-[11px] text-red-600">
                {errors.kecamatan}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="desa-koperasi"
              className="block text-[11px] font-medium text-slate-600 mb-1"
            >
              Desa / Kelurahan <span className="text-red-500">*</span>
            </label>
            <input
              id="desa-koperasi"
              type="text"
              maxLength={50}
              value={form.desa}
              onChange={(e) => ubahField("desa", e.target.value)}
              disabled={!bolehUbah || menyimpan}
              placeholder="mis. Senayan"
              className={`w-full rounded-lg border bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:ring-2 disabled:bg-slate-50 disabled:text-slate-500 ${
                errors.desa
                  ? "border-red-300 focus:ring-red-100"
                  : "border-slate-200 focus:ring-slate-200"
              }`}
            />
            {errors.desa && (
              <p className="mt-1 text-[11px] text-red-600">{errors.desa}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="rtrw-koperasi"
              className="block text-[11px] font-medium text-slate-600 mb-1"
            >
              RT / RW <span className="text-red-500">*</span>
            </label>
            <input
              id="rtrw-koperasi"
              type="text"
              maxLength={50}
              value={form.rt_rw}
              onChange={(e) => ubahField("rt_rw", e.target.value)}
              disabled={!bolehUbah || menyimpan}
              placeholder="mis. 001/002"
              className={`w-full rounded-lg border bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:ring-2 disabled:bg-slate-50 disabled:text-slate-500 ${
                errors.rt_rw
                  ? "border-red-300 focus:ring-red-100"
                  : "border-slate-200 focus:ring-slate-200"
              }`}
            />
            {errors.rt_rw && (
              <p className="mt-1 text-[11px] text-red-600">{errors.rt_rw}</p>
            )}
          </div>
        </div>

        {/* Koordinat Lokasi (Opsional) */}
        <div className="border-t border-slate-100 pt-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-slate-800">
                Koordinat Lokasi Kantor (Opsional)
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Kosongkan jika tidak ingin mengubah titik koordinat yang saat
                ini tersimpan di server.
              </p>
            </div>
            {koordinatSiapPratinjau && (
              <a
                href={`https://www.google.com/maps?q=${latPratinjau},${lngPratinjau}`}
                target="_blank"
                rel="noopener noreferrer"
                className="self-start sm:self-auto shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 transition"
              >
                Pratinjau di Google Maps ↗
              </a>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="koordinat-x"
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                Latitude (Garis Lintang)
              </label>
              <input
                id="koordinat-x"
                type="text"
                inputMode="decimal"
                value={form.koordinat_x}
                onChange={(e) => ubahField("koordinat_x", e.target.value)}
                disabled={!bolehUbah || menyimpan}
                placeholder="mis. -6.20876340"
                className={`w-full rounded-lg border bg-white px-3 py-2 text-xs font-mono text-slate-900 outline-none focus:ring-2 disabled:bg-slate-50 disabled:text-slate-500 ${
                  errors.koordinat_x
                    ? "border-red-300 focus:ring-red-100"
                    : "border-slate-200 focus:ring-slate-200"
                }`}
              />
              {errors.koordinat_x ? (
                <p className="mt-1 text-[11px] text-red-600">
                  {errors.koordinat_x}
                </p>
              ) : (
                <p className="mt-1 text-[10px] text-slate-400">
                  Rentang valid: -90 sampai 90.
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="koordinat-y"
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                Longitude (Garis Bujur)
              </label>
              <input
                id="koordinat-y"
                type="text"
                inputMode="decimal"
                value={form.koordinat_y}
                onChange={(e) => ubahField("koordinat_y", e.target.value)}
                disabled={!bolehUbah || menyimpan}
                placeholder="mis. 106.84559900"
                className={`w-full rounded-lg border bg-white px-3 py-2 text-xs font-mono text-slate-900 outline-none focus:ring-2 disabled:bg-slate-50 disabled:text-slate-500 ${
                  errors.koordinat_y
                    ? "border-red-300 focus:ring-red-100"
                    : "border-slate-200 focus:ring-slate-200"
                }`}
              />
              {errors.koordinat_y ? (
                <p className="mt-1 text-[11px] text-red-600">
                  {errors.koordinat_y}
                </p>
              ) : (
                <p className="mt-1 text-[10px] text-slate-400">
                  Rentang valid: -180 sampai 180.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Footer aksi simpan */}
        {bolehUbah && (
          <div className="border-t border-slate-100 pt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="text-[11px] text-slate-500">
              {adaPerubahan
                ? "Terdapat perubahan yang belum disimpan."
                : "Semua informasi profil saat ini sudah tersimpan."}
            </p>
            <div className="flex items-center gap-2 self-end sm:self-auto">
              <button
                type="button"
                onClick={resetForm}
                disabled={!adaPerubahan || menyimpan}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
              >
                Reset Perubahan
              </button>
              <button
                type="submit"
                disabled={!adaPerubahan || menyimpan}
                className="rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition"
              >
                {menyimpan ? "Menyimpan..." : "Simpan Profil Koperasi"}
              </button>
            </div>
          </div>
        )}
      </section>
    </form>
  );
}

export default function ProfilKoperasiPengurusPage() {
  const session = usePengurusSession();
  const idKoperasi = session.koperasiAktif?.id_koperasi ?? null;

  const [koperasi, setKoperasi] = useState<KoperasiPublicData | null>(null);
  const [loading, setLoading] = useState(true);
  const [galat, setGalat] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [versiForm, setVersiForm] = useState(0);
  const [savedKoordinat, setSavedKoordinat] = useState<SavedKoordinat>({
    x: "",
    y: "",
  });

  useEffect(() => {
    if (session.loading || idKoperasi === null) return;
    let batal = false;

    void (async () => {
      const hasil = await fetchDetailKoperasi();
      if (batal) return;

      setGalat(null);
      if (!hasil.success) {
        setGalat(
          hasil.error.code === "KOPERASI_NOT_FOUND"
            ? "Data koperasi belum tersedia di server."
            : hasil.error.message,
        );
        setKoperasi(null);
        setLoading(false);
        return;
      }

      setKoperasi(hasil.data);
      setLoading(false);
    })();

    return () => {
      batal = true;
    };
  }, [session.loading, idKoperasi, reloadKey]);

  const muatUlang = () => {
    setLoading(true);
    setSavedKoordinat({ x: "", y: "" });
    setReloadKey((k) => k + 1);
    setVersiForm((v) => v + 1);
  };

  if (session.loading) {
    return <FullPageSpinner />;
  }

  if (!session.koperasiAktif || idKoperasi === null) {
    return (
      <PengurusShell
        session={session}
        activeId="koperasi"
        title="Profil Koperasi"
      >
        <BukanPengurusCard
          judul="Tidak Ada Koperasi yang Dikelola"
          deskripsi="Pengaturan profil koperasi hanya tersedia bagi pengurus dengan jabatan aktif pada suatu koperasi."
          tautanLabel="Kembali ke Ringkasan Pengurus"
          tautanHref="/dashboard/pengurus"
        />
      </PengurusShell>
    );
  }

  const bolehUbah =
    session.user?.permissions !== undefined
      ? session.user.permissions.includes("koperasi.update")
      : true;

  const alamatRingkas = koperasi
    ? [
        koperasi.rt_rw ? `RT/RW ${koperasi.rt_rw}` : null,
        koperasi.desa ? `Desa/Kel. ${koperasi.desa}` : null,
        koperasi.kecamatan ? `Kec. ${koperasi.kecamatan}` : null,
        koperasi.kota || null,
      ]
        .filter((v): v is string => Boolean(v && v.trim()))
        .join(", ")
    : "—";

  return (
    <PengurusShell
      session={session}
      activeId="koperasi"
      title="Profil Koperasi"
      subtitle={
        koperasi?.nama_koperasi ?? session.koperasiAktif.koperasi.nama_koperasi
      }
      topbarBadge={koperasi?.status}
    >
      {/* Header Aksi */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Pengaturan Profil &amp; Identitas Koperasi
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Kelola informasi operasional, alamat kantor pusat, dan kontak resmi
            koperasi yang terlihat oleh seluruh anggota.
          </p>
        </div>
        <button
          type="button"
          onClick={muatUlang}
          disabled={loading}
          className="self-start sm:self-auto shrink-0 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition"
        >
          Muat ulang
        </button>
      </div>

      {loading ? (
        <InlineSpinner label="Memuat data profil koperasi..." />
      ) : galat ? (
        <AlertBox tone="error">
          <p className="font-medium">Gagal memuat profil koperasi</p>
          <p className="mt-1">{galat}</p>
          <button
            type="button"
            onClick={muatUlang}
            className="mt-3 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-[11px] font-medium text-red-700 hover:bg-red-50"
          >
            Coba lagi
          </button>
        </AlertBox>
      ) : !koperasi ? (
        <AlertBox tone="info">Data profil koperasi tidak ditemukan.</AlertBox>
      ) : (
        <>
          {/* Seksi 1 — Ringkasan & Identitas Badan Hukum (Read-Only) */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Identitas Badan Hukum
                </p>
                <h2 className="mt-1 text-lg font-semibold text-slate-900">
                  {koperasi.nama_koperasi}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {alamatRingkas}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <StatusKoperasiBadge status={koperasi.status} />
                <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                  {koperasi.bentuk} · {koperasi.jenis}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <FieldTerkunci
                label="Nomor Induk Koperasi (NIK)"
                nilai={koperasi.nomor_induk_koperasi}
                mono
              />
              <FieldTerkunci
                label="Nomor Badan Hukum"
                nilai={koperasi.no_badan_hukum}
                mono
              />
              <FieldTerkunci
                label="Bentuk Koperasi"
                nilai={koperasi.bentuk}
              />
              <FieldTerkunci
                label="Tanggal Pendirian"
                nilai={formatTanggal(koperasi.tanggal_pendirian)}
              />
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed">
              Atribut legalitas di atas (NIK, nomor badan hukum, bentuk, tanggal
              pendirian, serta status koperasi) ditetapkan oleh sistem dan tidak
              dapat diubah melalui formulir ini.
            </p>
          </section>

          {/* Seksi 2 & 3 — Form Edit Profil Koperasi */}
          <FormProfilKoperasi
            key={`${koperasi.id_koperasi}-${versiForm}`}
            koperasi={koperasi}
            bolehUbah={bolehUbah}
            savedKoordinat={savedKoordinat}
            onSaved={(terbaru, koord) => {
              setKoperasi(terbaru);
              setSavedKoordinat(koord);
            }}
          />
        </>
      )}
    </PengurusShell>
  );
}
