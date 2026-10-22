"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

import BarisBerkas from "../../_components/BarisBerkas";
import PengurusShell from "../../_components/PengurusShell";
import {
  AlertBox,
  BukanPengurusCard,
  FullPageSpinner,
  InlineSpinner,
  KeanggotaanBadge,
} from "../../_components/PengurusStates";
import { usePengurusSession } from "../../_hooks/usePengurusSession";
import {
  formatPeriode,
  formatTanggal,
  hariIni,
} from "../../_utils/format";
import {
  fetchDetailAnggota,
  fetchOpsiJabatan,
  fetchOpsiJenisAnggota,
  fetchOpsiUnitKerja,
  tambahJabatan,
  ubahJabatan,
  ubahKeanggotaan,
} from "@/lib/anggota";
import type {
  AnggotaDetail,
  AnggotaIndividu,
  JabatanAnggota,
  OpsiJabatan,
  OpsiJenisAnggota,
  OpsiUnitKerja,
  StatusJabatanAnggota,
  StatusKeanggotaan,
  TambahJabatanPayload,
} from "@/types/anggota";

const STATUS_KEANGGOTAAN: StatusKeanggotaan[] = [
  "Aktif",
  "Tidak Aktif",
  "Calon",
  "Keluar",
];

const STATUS_JABATAN: StatusJabatanAnggota[] = [
  "Aktif",
  "Selesai",
  "Dibatalkan",
];

/* ============================================================
 * Seksi 2 — Data Keanggotaan (editable)
 * ============================================================ */

interface ErrorKeanggotaan {
  no_anggota?: string;
  tanggal_keluar?: string;
  tanggal_masuk?: string;
}

function SeksiKeanggotaan({
  detail,
  idKoperasi,
  opsiJenis,
  opsiUnit,
  onSaved,
}: {
  detail: AnggotaDetail;
  idKoperasi: number;
  opsiJenis: OpsiJenisAnggota[];
  opsiUnit: OpsiUnitKerja[];
  onSaved: (terbaru: AnggotaDetail) => void;
}) {
  const bolehUbah = detail.dapat_mengubah !== false;

  const [noAnggota, setNoAnggota] = useState(detail.no_anggota);
  const [idJenis, setIdJenis] = useState(String(detail.id_jenis_anggota));
  const [status, setStatus] = useState<StatusKeanggotaan>(
    detail.status_keanggotaan,
  );
  const [tanggalMasuk, setTanggalMasuk] = useState(detail.tanggal_masuk);
  const [tanggalKeluar, setTanggalKeluar] = useState(
    detail.tanggal_keluar ?? "",
  );
  const [idUnit, setIdUnit] = useState(
    detail.id_unit_kerja === null ? "" : String(detail.id_unit_kerja),
  );

  const [menyimpan, setMenyimpan] = useState(false);
  const [error, setError] = useState<ErrorKeanggotaan>({});
  const [pesan, setPesan] = useState<string | null>(null);
  const [pesanError, setPesanError] = useState<string | null>(null);

  const validasi = (): boolean => {
    const e: ErrorKeanggotaan = {};

    if (!noAnggota.trim()) {
      e.no_anggota = "Nomor anggota wajib diisi.";
    } else if (noAnggota.trim().length > 50) {
      e.no_anggota = "Nomor anggota maksimal 50 karakter.";
    }

    if (!tanggalMasuk) {
      e.tanggal_masuk = "Tanggal masuk wajib diisi.";
    }

    if (status === "Keluar" && !tanggalKeluar) {
      e.tanggal_keluar = "Tanggal keluar wajib diisi untuk status Keluar.";
    } else if (
      tanggalKeluar &&
      tanggalMasuk &&
      tanggalKeluar < tanggalMasuk
    ) {
      e.tanggal_keluar = "Tanggal keluar tidak boleh sebelum tanggal masuk.";
    }

    setError(e);
    return Object.keys(e).length === 0;
  };

  const simpan = async () => {
    setPesan(null);
    setPesanError(null);

    if (!validasi()) return;

    const token = localStorage.getItem("access_token");
    if (!token) return;

    setMenyimpan(true);

    const hasil = await ubahKeanggotaan(token, idKoperasi, detail.id_anggota, {
      no_anggota: noAnggota.trim(),
      id_jenis_anggota: Number(idJenis),
      status_keanggotaan: status,
      tanggal_masuk: tanggalMasuk,
      tanggal_keluar: tanggalKeluar || null,
      id_unit_kerja: idUnit === "" ? null : Number(idUnit),
    });

    if (!hasil.success) {
      setPesanError(
        hasil.error.code === "NO_ANGGOTA_DUPLICATE"
          ? "Nomor anggota sudah dipakai anggota lain."
          : hasil.error.code === "FORBIDDEN"
            ? "Anda tidak berwenang mengubah data ini."
            : hasil.error.message,
      );
      setMenyimpan(false);
      return;
    }

    onSaved(hasil.data);
    setPesan("Data keanggotaan berhasil disimpan.");
    setMenyimpan(false);
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
      <div className="border-b border-slate-100 pb-4">
        <h2 className="text-sm font-semibold text-slate-900">
          Data Keanggotaan
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Data pada tabel keanggotaan koperasi ini.
        </p>
      </div>

      {pesanError && <AlertBox tone="error">{pesanError}</AlertBox>}
      {pesan && <AlertBox tone="success">{pesan}</AlertBox>}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* No. Anggota */}
        <div>
          <label
            htmlFor="no-anggota"
            className="block text-[11px] font-medium text-slate-600 mb-1"
          >
            Nomor Anggota <span className="text-red-500">*</span>
          </label>
          <input
            id="no-anggota"
            type="text"
            value={noAnggota}
            onChange={(e) => setNoAnggota(e.target.value)}
            disabled={!bolehUbah}
            className={`w-full rounded-lg border bg-white px-3 py-2 text-xs font-mono text-slate-900 outline-none focus:ring-2 disabled:bg-slate-50 disabled:text-slate-500 ${
              error.no_anggota
                ? "border-red-300 focus:ring-red-100"
                : "border-slate-200 focus:ring-slate-200"
            }`}
          />
          {error.no_anggota && (
            <p className="mt-1 text-[11px] text-red-600">{error.no_anggota}</p>
          )}
        </div>

        {/* Jenis anggota */}
        <div>
          <label
            htmlFor="jenis-anggota"
            className="block text-[11px] font-medium text-slate-600 mb-1"
          >
            Jenis Anggota <span className="text-red-500">*</span>
          </label>
          <select
            id="jenis-anggota"
            value={idJenis}
            onChange={(e) => setIdJenis(e.target.value)}
            disabled={!bolehUbah}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:ring-2 focus:ring-slate-200 disabled:bg-slate-50 disabled:text-slate-500"
          >
            {opsiJenis.length === 0 && (
              <option value={String(detail.id_jenis_anggota)}>
                {detail.nama_jenis}
              </option>
            )}
            {opsiJenis.map((o) => (
              <option key={o.id_jenis_anggota} value={o.id_jenis_anggota}>
                {o.nama_jenis}
              </option>
            ))}
          </select>
        </div>

        {/* Status */}
        <div>
          <label
            htmlFor="status-keanggotaan"
            className="block text-[11px] font-medium text-slate-600 mb-1"
          >
            Status Keanggotaan <span className="text-red-500">*</span>
          </label>
          <select
            id="status-keanggotaan"
            value={status}
            onChange={(e) => setStatus(e.target.value as StatusKeanggotaan)}
            disabled={!bolehUbah}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:ring-2 focus:ring-slate-200 disabled:bg-slate-50 disabled:text-slate-500"
          >
            {STATUS_KEANGGOTAAN.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        {/* Unit kerja */}
        <div>
          <label
            htmlFor="unit-kerja"
            className="block text-[11px] font-medium text-slate-600 mb-1"
          >
            Unit Kerja
          </label>
          <select
            id="unit-kerja"
            value={idUnit}
            onChange={(e) => setIdUnit(e.target.value)}
            disabled={!bolehUbah}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:ring-2 focus:ring-slate-200 disabled:bg-slate-50 disabled:text-slate-500"
          >
            <option value="">Tanpa unit kerja</option>
            {opsiUnit.map((o) => (
              <option key={o.id_unit_kerja} value={o.id_unit_kerja}>
                {o.nama_unit}
              </option>
            ))}
          </select>
        </div>

        {/* Tanggal masuk */}
        <div>
          <label
            htmlFor="tanggal-masuk"
            className="block text-[11px] font-medium text-slate-600 mb-1"
          >
            Tanggal Masuk <span className="text-red-500">*</span>
          </label>
          <input
            id="tanggal-masuk"
            type="date"
            value={tanggalMasuk}
            onChange={(e) => setTanggalMasuk(e.target.value)}
            disabled={!bolehUbah}
            className={`w-full rounded-lg border bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:ring-2 disabled:bg-slate-50 disabled:text-slate-500 ${
              error.tanggal_masuk
                ? "border-red-300 focus:ring-red-100"
                : "border-slate-200 focus:ring-slate-200"
            }`}
          />
          {error.tanggal_masuk && (
            <p className="mt-1 text-[11px] text-red-600">
              {error.tanggal_masuk}
            </p>
          )}
        </div>

        {/* Tanggal keluar */}
        <div>
          <label
            htmlFor="tanggal-keluar"
            className="block text-[11px] font-medium text-slate-600 mb-1"
          >
            Tanggal Keluar
            {status === "Keluar" && <span className="text-red-500"> *</span>}
          </label>
          <input
            id="tanggal-keluar"
            type="date"
            value={tanggalKeluar}
            onChange={(e) => setTanggalKeluar(e.target.value)}
            disabled={!bolehUbah}
            className={`w-full rounded-lg border bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:ring-2 disabled:bg-slate-50 disabled:text-slate-500 ${
              error.tanggal_keluar
                ? "border-red-300 focus:ring-red-100"
                : "border-slate-200 focus:ring-slate-200"
            }`}
          />
          {error.tanggal_keluar && (
            <p className="mt-1 text-[11px] text-red-600">
              {error.tanggal_keluar}
            </p>
          )}
        </div>
      </div>

      {bolehUbah ? (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => void simpan()}
            disabled={menyimpan}
            className="rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 transition"
          >
            {menyimpan ? "Menyimpan..." : "Simpan Data Keanggotaan"}
          </button>
        </div>
      ) : (
        <AlertBox tone="info">
          Anda tidak memiliki izin mengubah data keanggotaan ini.
        </AlertBox>
      )}
    </section>
  );
}

/* ============================================================
 * Seksi 3 — Data Pribadi (read-only)
 * ============================================================ */

function SeksiPribadi({ individu }: { individu: AnggotaIndividu }) {
  const baris: { label: string; nilai: string; mono?: boolean }[] = [
    {
      label: "Nama Lengkap",
      nilai:
        [individu.nama_depan, individu.nama_belakang]
          .filter((b): b is string => Boolean(b && b.trim()))
          .join(" ") || "—",
    },
    { label: "NIK", nilai: individu.nik ?? "—", mono: true },
    {
      label: "Tempat, Tanggal Lahir",
      nilai: `${individu.tempat_lahir}, ${formatTanggal(individu.tanggal_lahir)}`,
    },
    {
      label: "Jenis Kelamin",
      nilai: individu.jenis_kelamin === "L" ? "Laki-laki" : "Perempuan",
    },
    { label: "Status Hidup", nilai: individu.status_hidup },
    {
      label: "Alamat",
      nilai: `${individu.desa}, ${individu.kecamatan}, ${individu.kota}`,
    },
    { label: "RT/RW", nilai: individu.rt_rw, mono: true },
    {
      label: "No. Telepon",
      nilai:
        individu.no_telepon.length > 0
          ? individu.no_telepon.join(", ")
          : "—",
      mono: true,
    },
  ];

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
      <div className="border-b border-slate-100 pb-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Data Pribadi
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Data ini berlaku di seluruh koperasi tempat anggota terdaftar.
          </p>
        </div>
        <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600">
          <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
          Hanya baca
        </span>
      </div>

      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {baris.map((item) => (
          <div key={item.label}>
            <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              {item.label}
            </dt>
            <dd
              className={`mt-1 text-sm text-slate-800 ${
                item.mono ? "font-mono" : ""
              }`}
            >
              {item.nilai}
            </dd>
          </div>
        ))}
      </dl>

      <p className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-[11px] leading-relaxed text-slate-600">
        Data pribadi hanya dapat diubah oleh pemilik akun melalui halaman
        profil masing-masing. Pengurus tidak memiliki akses tulis ke data ini.
      </p>
    </section>
  );
}

/* ============================================================
 * Seksi 4 — Jabatan (editable)
 * ============================================================ */

interface FormJabatan {
  id_jabatan: string;
  periode_mulai: string;
  periode_selesai: string;
  no_sk: string;
  tanggal_sk: string;
  status: StatusJabatanAnggota;
}

const FORM_JABATAN_KOSONG: FormJabatan = {
  id_jabatan: "",
  periode_mulai: "",
  periode_selesai: "",
  no_sk: "",
  tanggal_sk: "",
  status: "Aktif",
};

interface ErrorJabatan {
  id_jabatan?: string;
  periode_mulai?: string;
  periode_selesai?: string;
  no_sk?: string;
  tanggal_sk?: string;
}

function validasiJabatan(form: FormJabatan, mode: "tambah" | "ubah"): ErrorJabatan {
  const e: ErrorJabatan = {};

  if (mode === "tambah" && !form.id_jabatan) {
    e.id_jabatan = "Jabatan wajib dipilih.";
  }
  if (!form.periode_mulai) {
    e.periode_mulai = "Periode mulai wajib diisi.";
  }
  if (
    form.periode_selesai &&
    form.periode_mulai &&
    form.periode_selesai < form.periode_mulai
  ) {
    e.periode_selesai = "Periode selesai tidak boleh sebelum periode mulai.";
  }
  if (!form.no_sk.trim()) {
    e.no_sk = "Nomor SK wajib diisi.";
  }
  if (!form.tanggal_sk) {
    e.tanggal_sk = "Tanggal SK wajib diisi.";
  } else if (form.tanggal_sk > hariIni()) {
    e.tanggal_sk = "Tanggal SK tidak boleh di masa depan.";
  }

  return e;
}

function SeksiJabatan({
  detail,
  idKoperasi,
  opsiJabatan,
  onSaved,
}: {
  detail: AnggotaDetail;
  idKoperasi: number;
  opsiJabatan: OpsiJabatan[];
  onSaved: (terbaru: AnggotaDetail) => void;
}) {
  const bolehUbah = detail.dapat_mengubah !== false;

  const [dialog, setDialog] = useState<"tambah" | "ubah" | null>(null);
  const [form, setForm] = useState<FormJabatan>(FORM_JABATAN_KOSONG);
  /** Baris yang sedang diubah saat `dialog === "ubah"`. */
  const [target, setTarget] = useState<JabatanAnggota | null>(null);
  const [error, setError] = useState<ErrorJabatan>({});
  const [menyimpan, setMenyimpan] = useState(false);
  const [pesanError, setPesanError] = useState<string | null>(null);
  const [pesan, setPesan] = useState<string | null>(null);

  const bukaTambah = () => {
    setDialog("tambah");
    setTarget(null);
    setForm({
      ...FORM_JABATAN_KOSONG,
      id_jabatan: opsiJabatan[0] ? String(opsiJabatan[0].id_jabatan) : "",
      tanggal_sk: hariIni(),
    });
    setError({});
    setPesanError(null);
    setPesan(null);
  };

  const bukaUbah = (jabatan: JabatanAnggota) => {
    setDialog("ubah");
    setTarget(jabatan);
    setForm({
      id_jabatan: String(jabatan.id_jabatan),
      periode_mulai: jabatan.periode_mulai,
      periode_selesai: jabatan.periode_selesai ?? "",
      no_sk: jabatan.no_sk,
      tanggal_sk: jabatan.tanggal_sk,
      status: jabatan.status,
    });
    setError({});
    setPesanError(null);
    setPesan(null);
  };

  const tutupDialog = () => {
    setDialog(null);
    setTarget(null);
    setError({});
    setPesanError(null);
  };

  const simpan = async () => {
    if (dialog === null) return;

    const mode = dialog;
    const e = validasiJabatan(form, mode);
    setError(e);
    if (Object.keys(e).length > 0) return;

    const token = localStorage.getItem("access_token");
    if (!token) return;

    setMenyimpan(true);
    setPesanError(null);

    if (mode === "tambah") {
      const payload: TambahJabatanPayload = {
        id_jabatan: Number(form.id_jabatan),
        periode_mulai: form.periode_mulai,
        periode_selesai: form.periode_selesai || null,
        no_sk: form.no_sk.trim(),
        tanggal_sk: form.tanggal_sk,
      };

      const hasil = await tambahJabatan(
        token,
        idKoperasi,
        detail.id_anggota,
        payload,
      );

      if (!hasil.success) {
        setPesanError(
          hasil.error.code === "JABATAN_AKTIF_DUPLICATE"
            ? "Anggota sudah memegang jabatan ini."
            : hasil.error.code === "FORBIDDEN"
              ? "Anda tidak berwenang menambah jabatan."
              : hasil.error.message,
        );
        setMenyimpan(false);
        return;
      }

      onSaved(hasil.data);
      setPesan("Jabatan berhasil ditambahkan.");
      setMenyimpan(false);
      tutupDialog();
      return;
    }

    if (!target) {
      setMenyimpan(false);
      return;
    }

    const hasil = await ubahJabatan(
      token,
      idKoperasi,
      detail.id_anggota,
      target.id_jabatan,
      {
        periode_mulai: form.periode_mulai,
        periode_selesai: form.periode_selesai || null,
        no_sk: form.no_sk.trim(),
        tanggal_sk: form.tanggal_sk,
        status: form.status,
      },
    );

    if (!hasil.success) {
      setPesanError(
        hasil.error.code === "FORBIDDEN"
          ? "Anda tidak berwenang mengubah jabatan."
          : hasil.error.message,
      );
      setMenyimpan(false);
      return;
    }

    onSaved(hasil.data);
    setPesan("Jabatan berhasil diperbarui.");
    setMenyimpan(false);
    tutupDialog();
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
      <div className="border-b border-slate-100 pb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Jabatan</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Riwayat jabatan anggota di koperasi ini.
          </p>
        </div>
        {bolehUbah && (
          <button
            type="button"
            onClick={bukaTambah}
            className="shrink-0 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 transition"
          >
            + Tambah Jabatan
          </button>
        )}
      </div>

      {pesanError && <AlertBox tone="error">{pesanError}</AlertBox>}
      {pesan && <AlertBox tone="success">{pesan}</AlertBox>}

      {detail.jabatan.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/50 p-8 text-center">
          <p className="text-xs font-semibold text-slate-700">
            Belum Ada Jabatan
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Anggota ini belum pernah memegang jabatan di koperasi ini.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60">
                {["Jabatan", "Periode", "No. SK", "Status", ""].map((judul) => (
                  <th
                    key={judul}
                    className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap"
                  >
                    {judul}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {detail.jabatan.map((j) => (
                <tr
                  key={`${j.id_jabatan}-${j.periode_mulai}`}
                  className="border-b border-slate-50 last:border-0"
                >
                  <td className="px-4 py-3 text-xs font-medium text-slate-900 whitespace-nowrap">
                    {j.nama_jabatan}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                    {formatPeriode(j.periode_mulai, j.periode_selesai)}
                  </td>
                  <td className="px-4 py-3 text-[11px] font-mono text-slate-600">
                    <p>{j.no_sk}</p>
                    <p className="text-slate-400">
                      {formatTanggal(j.tanggal_sk)}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                        j.status === "Aktif"
                          ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                          : j.status === "Dibatalkan"
                            ? "bg-red-50 border-red-200 text-red-800"
                            : "bg-slate-100 border-slate-200 text-slate-600"
                      }`}
                    >
                      {j.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {bolehUbah && (
                      <button
                        type="button"
                        onClick={() => bukaUbah(j)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 transition"
                      >
                        Ubah
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Dialog tambah / ubah */}
      {dialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-lg space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                {dialog === "tambah" ? "Tambah Jabatan" : "Ubah Jabatan"}
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                {dialog === "tambah"
                  ? "Catat periode jabatan baru untuk anggota ini."
                  : "Koreksi data atau akhiri periode jabatan."}
              </p>
            </div>

            {pesanError && <AlertBox tone="error">{pesanError}</AlertBox>}

            <div className="space-y-3">
              {/* Jabatan */}
              <div>
                <label
                  htmlFor="dialog-jabatan"
                  className="block text-[11px] font-medium text-slate-600 mb-1"
                >
                  Jabatan <span className="text-red-500">*</span>
                </label>
                <select
                  id="dialog-jabatan"
                  value={form.id_jabatan}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, id_jabatan: e.target.value }))
                  }
                  disabled={dialog === "ubah"}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:ring-2 focus:ring-slate-200 disabled:bg-slate-50 disabled:text-slate-500"
                >
                  <option value="">Pilih jabatan</option>
                  {dialog === "ubah" && target && (
                    <option value={String(target.id_jabatan)}>
                      {target.nama_jabatan}
                    </option>
                  )}
                  {dialog === "tambah" &&
                    opsiJabatan.map((o) => (
                      <option key={o.id_jabatan} value={o.id_jabatan}>
                        {o.nama_jabatan}
                      </option>
                    ))}
                </select>
                {error.id_jabatan && (
                  <p className="mt-1 text-[11px] text-red-600">
                    {error.id_jabatan}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="dialog-periode-mulai"
                    className="block text-[11px] font-medium text-slate-600 mb-1"
                  >
                    Periode Mulai <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="dialog-periode-mulai"
                    type="date"
                    value={form.periode_mulai}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        periode_mulai: e.target.value,
                      }))
                    }
                    className={`w-full rounded-lg border bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:ring-2 ${
                      error.periode_mulai
                        ? "border-red-300 focus:ring-red-100"
                        : "border-slate-200 focus:ring-slate-200"
                    }`}
                  />
                  {error.periode_mulai && (
                    <p className="mt-1 text-[11px] text-red-600">
                      {error.periode_mulai}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="dialog-periode-selesai"
                    className="block text-[11px] font-medium text-slate-600 mb-1"
                  >
                    Periode Selesai
                  </label>
                  <input
                    id="dialog-periode-selesai"
                    type="date"
                    value={form.periode_selesai}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        periode_selesai: e.target.value,
                      }))
                    }
                    className={`w-full rounded-lg border bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:ring-2 ${
                      error.periode_selesai
                        ? "border-red-300 focus:ring-red-100"
                        : "border-slate-200 focus:ring-slate-200"
                    }`}
                  />
                  {error.periode_selesai && (
                    <p className="mt-1 text-[11px] text-red-600">
                      {error.periode_selesai}
                    </p>
                  )}
                  <p className="mt-1 text-[10px] text-slate-400">
                    Kosongkan bila masih menjabat.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="dialog-no-sk"
                    className="block text-[11px] font-medium text-slate-600 mb-1"
                  >
                    Nomor SK <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="dialog-no-sk"
                    type="text"
                    value={form.no_sk}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, no_sk: e.target.value }))
                    }
                    placeholder="mis. 12/SK/KSP/2026"
                    className={`w-full rounded-lg border bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:ring-2 ${
                      error.no_sk
                        ? "border-red-300 focus:ring-red-100"
                        : "border-slate-200 focus:ring-slate-200"
                    }`}
                  />
                  {error.no_sk && (
                    <p className="mt-1 text-[11px] text-red-600">
                      {error.no_sk}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="dialog-tanggal-sk"
                    className="block text-[11px] font-medium text-slate-600 mb-1"
                  >
                    Tanggal SK <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="dialog-tanggal-sk"
                    type="date"
                    max={hariIni()}
                    value={form.tanggal_sk}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        tanggal_sk: e.target.value,
                      }))
                    }
                    className={`w-full rounded-lg border bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:ring-2 ${
                      error.tanggal_sk
                        ? "border-red-300 focus:ring-red-100"
                        : "border-slate-200 focus:ring-slate-200"
                    }`}
                  />
                  {error.tanggal_sk && (
                    <p className="mt-1 text-[11px] text-red-600">
                      {error.tanggal_sk}
                    </p>
                  )}
                </div>
              </div>

              {dialog === "ubah" && (
                <div>
                  <label
                    htmlFor="dialog-status-jabatan"
                    className="block text-[11px] font-medium text-slate-600 mb-1"
                  >
                    Status Jabatan
                  </label>
                  <select
                    id="dialog-status-jabatan"
                    value={form.status}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        status: e.target.value as StatusJabatanAnggota,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:ring-2 focus:ring-slate-200"
                  >
                    {STATUS_JABATAN.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-[10px] text-slate-400">
                    Mengisi periode selesai otomatis menandai jabatan sebagai
                    Selesai.
                  </p>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={tutupDialog}
                disabled={menyimpan}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void simpan()}
                disabled={menyimpan}
                className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {menyimpan ? "Menyimpan..." : "Simpan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/* ============================================================
 * Halaman detail
 * ============================================================ */

export default function DetailAnggotaPage() {
  const params = useParams();
  const idParam = params?.id;
  const idAnggota = Number(Array.isArray(idParam) ? idParam[0] : idParam);

  const session = usePengurusSession();
  const idKoperasi = session.koperasiAktif?.id_koperasi ?? null;

  const [detail, setDetail] = useState<AnggotaDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [galat, setGalat] = useState<string | null>(null);
  /** Naikkan nilainya untuk memicu muat ulang dari tombol. */
  const [reloadKey, setReloadKey] = useState(0);

  const [opsiJenis, setOpsiJenis] = useState<OpsiJenisAnggota[]>([]);
  const [opsiUnit, setOpsiUnit] = useState<OpsiUnitKerja[]>([]);
  const [opsiJabatan, setOpsiJabatan] = useState<OpsiJabatan[]>([]);

  /* Detail anggota. */
  useEffect(() => {
    if (session.loading || idKoperasi === null) return;

    let batal = false;

    void (async () => {
      if (!Number.isFinite(idAnggota)) {
        if (batal) return;
        setGalat("ID anggota tidak valid pada alamat halaman.");
        setDetail(null);
        setLoading(false);
        return;
      }

      const token = localStorage.getItem("access_token");
      if (!token) return;

      const hasil = await fetchDetailAnggota(token, idKoperasi, idAnggota);
      if (batal) return;

      setGalat(null);

      if (!hasil.success) {
        setGalat(
          hasil.error.code === "ANGGOTA_NOT_FOUND"
            ? "Anggota tidak ditemukan di koperasi ini."
            : hasil.error.message,
        );
        setDetail(null);
        setLoading(false);
        return;
      }

      setDetail(hasil.data);
      setLoading(false);
    })();

    return () => {
      batal = true;
    };
  }, [session.loading, idKoperasi, idAnggota, reloadKey]);

  /* Opsi dropdown — sekali per koperasi. */
  useEffect(() => {
    if (session.loading || idKoperasi === null) return;

    let batal = false;

    void (async () => {
      const token = localStorage.getItem("access_token");
      if (!token) return;

      const [jenis, unit, jabatan] = await Promise.all([
        fetchOpsiJenisAnggota(token, idKoperasi),
        fetchOpsiUnitKerja(token, idKoperasi),
        fetchOpsiJabatan(token, idKoperasi),
      ]);

      if (batal) return;

      if (jenis.success) setOpsiJenis(jenis.data ?? []);
      if (unit.success) setOpsiUnit(unit.data ?? []);
      if (jabatan.success) setOpsiJabatan(jabatan.data ?? []);
    })();

    return () => {
      batal = true;
    };
  }, [session.loading, idKoperasi]);

  const muatUlang = () => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  };

  /* ---------------- Render ---------------- */

  if (session.loading) {
    return <FullPageSpinner />;
  }

  if (!session.koperasiAktif || idKoperasi === null) {
    return (
      <PengurusShell session={session} activeId="anggota" title="Detail Anggota">
        <BukanPengurusCard
          judul="Tidak Ada Koperasi yang Dikelola"
          deskripsi="Buku anggota hanya tersedia bagi pengurus dengan jabatan aktif pada suatu koperasi."
          tautanLabel="Kembali ke Ringkasan Pengurus"
          tautanHref="/dashboard/pengurus"
        />
      </PengurusShell>
    );
  }

  const namaLengkap = detail
    ? [detail.individu.nama_depan, detail.individu.nama_belakang]
        .filter((b): b is string => Boolean(b && b.trim()))
        .join(" ")
    : "";

  return (
    <PengurusShell
      session={session}
      activeId="anggota"
      title="Detail Anggota"
      subtitle={session.koperasiAktif.koperasi.nama_koperasi}
      topbarBadge={detail ? detail.status_keanggotaan : undefined}
    >
      <Link
        href="/dashboard/pengurus/anggota"
        className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 hover:text-slate-800"
      >
        ← Kembali ke Buku Anggota
      </Link>

      {loading ? (
        <InlineSpinner label="Memuat detail anggota..." />
      ) : galat ? (
        <AlertBox tone="error">
          <p className="font-medium">Gagal memuat detail anggota</p>
          <p className="mt-1">{galat}</p>
          <button
            type="button"
            onClick={muatUlang}
            className="mt-3 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-[11px] font-medium text-red-700 hover:bg-red-50"
          >
            Coba lagi
          </button>
        </AlertBox>
      ) : !detail ? (
        <AlertBox tone="info">Data anggota tidak ditemukan.</AlertBox>
      ) : (
        <>
          {/* Seksi 1 — Ringkasan */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Anggota Koperasi
                </p>
                <h2 className="mt-1 text-lg font-semibold text-slate-900">
                  {namaLengkap || "—"}
                </h2>
                <p className="mt-0.5 text-xs font-mono text-slate-500">
                  {detail.no_anggota}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <KeanggotaanBadge status={detail.status_keanggotaan} />
                <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600">
                  {detail.nama_jenis}
                </span>
              </div>
            </div>

            <div className="mt-5 border-t border-slate-100 pt-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Tanggal Masuk
                </p>
                <p className="mt-1 text-sm text-slate-800">
                  {formatTanggal(detail.tanggal_masuk)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Tanggal Keluar
                </p>
                <p className="mt-1 text-sm text-slate-800">
                  {detail.tanggal_keluar
                    ? formatTanggal(detail.tanggal_keluar)
                    : "—"}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Unit Kerja
                </p>
                <p className="mt-1 text-sm text-slate-800">
                  {detail.nama_unit ?? "—"}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Jabatan Aktif
                </p>
                <p className="mt-1 text-sm text-slate-800">
                  {detail.jabatan.filter((j) => j.status === "Aktif").length}
                </p>
              </div>
            </div>
          </section>

          {/* Seksi 2 — Data Keanggotaan */}
          <SeksiKeanggotaan
            key={`keanggotaan-${detail.id_anggota}`}
            detail={detail}
            idKoperasi={idKoperasi}
            opsiJenis={opsiJenis}
            opsiUnit={opsiUnit}
            onSaved={setDetail}
          />

          {/* Seksi 3 — Data Pribadi */}
          <SeksiPribadi individu={detail.individu} />

          {/* Seksi 4 — Jabatan */}
          <SeksiJabatan
            detail={detail}
            idKoperasi={idKoperasi}
            opsiJabatan={opsiJabatan}
            onSaved={setDetail}
          />

          {/* Seksi 5 — Berkas.
              Relasi antara ANGGOTA dan formulir pendaftaran asal sengaja tidak
              diasumsikan di sini: backend menentukan berkas mana yang menempel
              pada anggota (lihat docs/api/02-pengurus-endpoints.md §f). Frontend
              hanya merender `berkas[]` apa adanya. */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-sm font-semibold text-slate-900">
                Berkas Pendaftaran
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {detail.berkas.length > 0
                  ? `${detail.berkas.length} berkas terunggah`
                  : "Tidak ada berkas terlampir"}
              </p>
            </div>

            {detail.berkas.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/50 p-8 text-center">
                <p className="text-xs text-slate-500">
                  Anggota ini tidak memiliki berkas yang dapat ditampilkan.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {detail.berkas.map((b) => (
                  <BarisBerkas key={b.id_berkas} berkas={b} />
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </PengurusShell>
  );
}
