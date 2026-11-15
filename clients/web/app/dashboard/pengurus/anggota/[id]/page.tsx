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
import { RiwayatKeputusanList } from "../../_components/RiwayatKeputusanList";
import PeranSelector from "../_components/PeranSelector";
import SeksiPengelola from "../../pengelola/_components/SeksiPengelola";
import { usePengurusSession } from "../../_hooks/usePengurusSession";
import {
  copotJabatanAnggota,
  fetchRiwayatAnggota,
  keluarkanAnggota,
} from "@/lib/audit-keputusan";
import type { AnggotaHistoryItem } from "@/types/audit-keputusan";
import {
  formatPeriode,
  formatTanggal,
  formatUkuran,
  hariIni,
} from "../../_utils/format";
import {
  fetchDetailAnggota,
  fetchIdentitasMentahAnggota,
  fetchOpsiJabatan,
  fetchOpsiJenisAnggota,
  fetchOpsiPeran,
  tambahJabatan,
  ubahJabatan,
  ubahKeanggotaan,
  type IdentitasMentahAnggota,
} from "@/lib/anggota";
import type {
  AnggotaDetail,
  JabatanAnggota,
  OpsiJabatan,
  OpsiJenisAnggota,
  OpsiPeran,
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

/** Normalisasi timestamp/tanggal ISO backend (`YYYY-MM-DDTHH:mm:ssZ`) ke `YYYY-MM-DD`. */
function toDateInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const cocok = /^(\d{4}-\d{2}-\d{2})/.exec(iso.trim());
  return cocok ? cocok[1] : "";
}

/* ============================================================
 * Seksi 2 — Data Keanggotaan (editable)
 * ============================================================ */

interface ErrorKeanggotaan {
  tanggal_keluar?: string;
}

/**
 * Field yang nilainya ditetapkan sistem (mis. nomor anggota, tanggal masuk).
 * Ditampilkan terkunci agar pengurus tahu field ini bukan wewenangnya; nilai
 * tetap dikirim apa adanya pada PATCH supaya data tidak berubah.
 */
function FieldTerkunci({
  id,
  label,
  nilai,
  mono,
}: {
  id: string;
  label: string;
  nilai: string;
  mono?: boolean;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="block text-[11px] font-medium text-slate-600"
        >
          {label}
        </label>
        <span className="shrink-0 inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
          <span className="h-1 w-1 rounded-full bg-slate-400" />
          Tidak dapat diubah
        </span>
      </div>
      <input
        id={id}
        type="text"
        value={nilai}
        readOnly
        aria-readonly="true"
        aria-describedby={`${id}-catatan`}
        className={`w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500 outline-none focus:ring-2 focus:ring-slate-200 ${
          mono ? "font-mono" : ""
        }`}
      />
      <p id={`${id}-catatan`} className="mt-1 text-[10px] text-slate-400">
        Ditetapkan sistem saat pendaftaran disetujui — pengurus tidak dapat
        mengubahnya.
      </p>
    </div>
  );
}

function SeksiKeanggotaan({
  detail,
  idKoperasi,
  opsiJenis,
  opsiPeran,
  onSaved,
  onDetailBerubah,
}: {
  detail: AnggotaDetail;
  idKoperasi: number;
  opsiJenis: OpsiJenisAnggota[];
  opsiPeran: OpsiPeran[];
  onSaved: (terbaru: AnggotaDetail) => void;
  /** Perubahan peran tidak lewat tombol Simpan seksi ini. */
  onDetailBerubah: (terbaru: AnggotaDetail) => void;
}) {
  const bolehUbah = detail.dapat_mengubah !== false;
  const tanggalMasukInput = toDateInput(detail.tanggal_masuk);

  const [idJenis, setIdJenis] = useState(String(detail.id_jenis_anggota));
  const [status, setStatus] = useState<StatusKeanggotaan>(
    detail.status_keanggotaan,
  );
  const [tanggalKeluar, setTanggalKeluar] = useState(
    toDateInput(detail.tanggal_keluar),
  );

  const [menyimpan, setMenyimpan] = useState(false);
  const [error, setError] = useState<ErrorKeanggotaan>({});
  const [pesan, setPesan] = useState<string | null>(null);
  const [pesanError, setPesanError] = useState<string | null>(null);

  const validasi = (): boolean => {
    const e: ErrorKeanggotaan = {};

    if (status === "Keluar" && !tanggalKeluar) {
      e.tanggal_keluar = "Tanggal keluar wajib diisi untuk status Keluar.";
    } else if (
      tanggalKeluar &&
      tanggalMasukInput &&
      tanggalKeluar < tanggalMasukInput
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
      // Nomor anggota, tanggal masuk, dan unit kerja tidak diedit di sini;
      // kirim balik nilai server agar PATCH tidak mengubahnya.
      no_anggota: detail.no_anggota,
      id_jenis_anggota: Number(idJenis),
      status_keanggotaan: status,
      tanggal_masuk: tanggalMasukInput || detail.tanggal_masuk,
      tanggal_keluar: tanggalKeluar || null,
      id_unit_kerja: detail.id_unit_kerja,
    });

    if (!hasil.success) {
      setPesanError(
        hasil.error.code === "NO_ANGGOTA_DUPLICATE"
          ? "Nomor anggota sudah dipakai anggota lain."
          : hasil.error.code === "FORBIDDEN"
            ? "Anda tidak berwenang mengubah data ini."
            : hasil.error.code === "HAS_ACTIVE_JABATAN"
              ? "Anggota masih memiliki jabatan aktif; akhiri jabatan terlebih dahulu."
              : hasil.error.code === "CANNOT_REMOVE_SELF"
                ? "Tidak dapat mengubah status keanggotaan sendiri menjadi Keluar."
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
          Data pada tabel keanggotaan koperasi ini. Nomor anggota dan tanggal
          masuk bersifat tetap.
        </p>
      </div>

      {pesanError && <AlertBox tone="error">{pesanError}</AlertBox>}
      {pesan && <AlertBox tone="success">{pesan}</AlertBox>}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* No. Anggota — ditetapkan sistem */}
        <FieldTerkunci
          id="no-anggota"
          label="Nomor Anggota"
          nilai={detail.no_anggota}
          mono
        />

        {/* Tanggal masuk — ditetapkan sistem */}
        <FieldTerkunci
          id="tanggal-masuk"
          label="Tanggal Masuk"
          nilai={formatTanggal(detail.tanggal_masuk)}
        />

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

        {/* Peran — kolom tersendiri, terpisah dari jabatan (docs/api/05 §D) */}
        <div className="sm:col-span-2">
          <PeranSelector
            detail={detail}
            idKoperasi={idKoperasi}
            opsi={opsiPeran}
            bolehUbah={bolehUbah}
            onSaved={onDetailBerubah}
          />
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

function SeksiPribadi({
  detail,
  idKoperasi,
}: {
  detail: AnggotaDetail;
  idKoperasi: number;
}) {
  const individu = detail.individu;
  const [tampilSensitif, setTampilSensitif] = useState(false);
  const [mentah, setMentah] = useState<IdentitasMentahAnggota | null>(null);
  const [memuatMentah, setMemuatMentah] = useState(false);
  const [galatMentah, setGalatMentah] = useState<string | null>(null);

  const namaLengkap =
    [individu.nama_depan, individu.nama_belakang]
      .filter((b): b is string => Boolean(b && b.trim()))
      .join(" ") || "";

  /**
   * NIK & telepon mentah tidak ada di endpoint detail anggota (#10, ter-masking).
   * Nilai aslinya diambil dari detail verifikasi pendaftaran (§B butir 5) —
   * satu-satunya endpoint kontrak yang mengirim identitas tanpa masking.
   */
  const alihkanSensitif = async () => {
    if (tampilSensitif) {
      setTampilSensitif(false);
      return;
    }

    if (mentah || galatMentah) {
      setTampilSensitif(true);
      return;
    }

    const token = localStorage.getItem("access_token");
    if (!token) return;

    setMemuatMentah(true);
    const hasil = await fetchIdentitasMentahAnggota(token, idKoperasi, {
      nama: namaLengkap,
      nikMasked: individu.nik,
      teleponMasked: individu.no_telepon ?? [],
      idPendaftaran: detail.id_pendaftaran ?? null,
    });
    setMemuatMentah(false);

    if (!hasil.success) {
      setGalatMentah(hasil.error.message);
      setTampilSensitif(true);
      return;
    }

    setMentah(hasil.data);
    setTampilSensitif(true);
  };

  const labelTombol = memuatMentah
    ? "Memuat data..."
    : tampilSensitif
      ? "Sembunyikan NIK & No. Telepon"
      : "Lihat NIK & No. Telepon";

  const teleponList = individu.no_telepon ?? [];
  const ttlTampil =
    [
      individu.tempat_lahir,
      individu.tanggal_lahir ? formatTanggal(individu.tanggal_lahir) : null,
    ]
      .filter((v): v is string => Boolean(v && v.trim() && v !== "—"))
      .join(", ") || "—";
  const alamatTampil =
    [individu.desa, individu.kecamatan, individu.kota]
      .filter((v): v is string => Boolean(v && v.trim()))
      .join(", ") || "—";

  const baris: {
    label: string;
    nilai: string;
    mono?: boolean;
    /** Nilai disamarkan sampai pengurus menekan tombol lihat. */
    sensitif?: boolean;
  }[] = [
    {
      label: "Nama Lengkap",
      nilai: namaLengkap || "—",
    },
    {
      label: "NIK",
      nilai: mentah?.nik ?? individu.nik ?? "—",
      mono: true,
      sensitif: true,
    },
    {
      label: "Tempat, Tanggal Lahir",
      nilai: ttlTampil,
    },
    {
      label: "Jenis Kelamin",
      nilai:
        individu.jenis_kelamin === "L"
          ? "Laki-laki"
          : individu.jenis_kelamin === "P"
            ? "Perempuan"
            : "—",
    },
    { label: "Status Hidup", nilai: individu.status_hidup || "—" },
    {
      label: "Alamat",
      nilai: alamatTampil,
    },
    { label: "RT/RW", nilai: individu.rt_rw ?? "—", mono: true },
    {
      label: "No. Telepon",
      nilai:
        mentah && mentah.no_telepon.length > 0
          ? mentah.no_telepon.join(", ")
          : teleponList.length > 0
            ? teleponList.join(", ")
            : "—",
      mono: true,
      sensitif: true,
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
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void alihkanSensitif()}
            disabled={memuatMentah}
            aria-pressed={tampilSensitif}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed transition"
          >
            {labelTombol}
          </button>
          {tampilSensitif && mentah && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Data mentah
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600">
            <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
            Hanya baca
          </span>
        </div>
      </div>

      {galatMentah && tampilSensitif && (
        <AlertBox tone="info">{galatMentah}</AlertBox>
      )}

      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {baris.map((item) => {
          const tersembunyi =
            item.sensitif === true && !tampilSensitif && item.nilai !== "—";

          return (
            <div key={item.label}>
              <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                {item.label}
              </dt>
              <dd
                className={`mt-1 text-sm text-slate-800 ${
                  item.mono ? "font-mono" : ""
                }`}
              >
                {tersembunyi ? (
                  <span
                    aria-label={`${item.label} disembunyikan`}
                    className="select-none tracking-[0.25em] text-slate-400"
                  >
                    ••••••••
                  </span>
                ) : (
                  item.nilai
                )}
              </dd>
            </div>
          );
        })}
      </dl>

      <p className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-[11px] leading-relaxed text-slate-600">
        NIK dan No. Telepon diambil mentah dari formulir pendaftaran asal anggota
        (endpoint detail verifikasi pendaftaran). Data pribadi hanya dapat diubah
        oleh pemilik akun melalui halaman profil masing-masing — pengurus tidak
        memiliki akses tulis ke data ini.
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
  bolehCopot,
  onSaved,
  onHistoryDirty,
}: {
  detail: AnggotaDetail;
  idKoperasi: number;
  opsiJabatan: OpsiJabatan[];
  bolehCopot: boolean;
  onSaved: (terbaru: AnggotaDetail) => void;
  onHistoryDirty?: () => void;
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
  const [confirmCopotId, setConfirmCopotId] = useState<number | null>(null);
  const [mencopotId, setMencopotId] = useState<number | null>(null);

  const handleCopotJabatan = async (idJabatan: number) => {
    const token = localStorage.getItem("access_token");
    if (!token) return;

    setMencopotId(idJabatan);
    setPesanError(null);
    setPesan(null);

    const hasil = await copotJabatanAnggota(token, detail.id_anggota, idJabatan);
    if (!hasil.success) {
      setPesanError(hasil.message);
      setMencopotId(null);
      return;
    }

    const segar = await fetchDetailAnggota(token, idKoperasi, detail.id_anggota);
    if (segar.success) {
      onSaved(segar.data);
    }
    setConfirmCopotId(null);
    setMencopotId(null);
    setPesan("Jabatan dicopot, menunggu ratifikasi rapat.");
    onHistoryDirty?.();
  };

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
      periode_mulai: toDateInput(jabatan.periode_mulai),
      periode_selesai: toDateInput(jabatan.periode_selesai),
      no_sk: jabatan.no_sk,
      tanggal_sk: toDateInput(jabatan.tanggal_sk),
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
          hasil.error.code === "JABATAN_AKTIF_DUPLICATE" ||
            hasil.error.code === "JABATAN_ALREADY_HELD"
            ? "Anggota sudah pernah memegang jabatan ini. Gunakan tombol Ubah pada baris jabatan tersebut."
            : hasil.error.code === "STRUKTURAL_NOT_ACTIVE"
              ? "Jabatan ini belum diaktifkan pada struktur organisasi koperasi."
              : hasil.error.code === "ANGGOTA_NOT_ACTIVE"
                ? "Hanya anggota berstatus Aktif yang dapat diberi jabatan."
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
      onHistoryDirty?.();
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
    onHistoryDirty?.();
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

      {(detail.jabatan ?? []).length === 0 ? (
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
              {(detail.jabatan ?? []).map((j) => (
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
                    <div className="inline-flex flex-wrap items-center justify-end gap-2">
                      {bolehUbah && (
                        <button
                          type="button"
                          onClick={() => bukaUbah(j)}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 transition"
                        >
                          Ubah
                        </button>
                      )}
                      {bolehUbah && bolehCopot && j.status === "Aktif" ? (
                        confirmCopotId === j.id_jabatan ? (
                          <>
                            <button
                              type="button"
                              disabled={mencopotId === j.id_jabatan}
                              onClick={() => void handleCopotJabatan(j.id_jabatan)}
                              className="rounded-lg border border-rose-300 bg-rose-600 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-rose-700 disabled:opacity-50 transition"
                            >
                              {mencopotId === j.id_jabatan
                                ? "Mencopot..."
                                : "Konfirmasi Copot"}
                            </button>
                            <button
                              type="button"
                              disabled={mencopotId === j.id_jabatan}
                              onClick={() => setConfirmCopotId(null)}
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                            >
                              Batal
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmCopotId(j.id_jabatan)}
                            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-medium text-rose-700 hover:bg-rose-100 transition"
                          >
                            Copot
                          </button>
                        )
                      ) : null}
                    </div>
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
 * Seksi 6 — Pemberhentian Anggota (DELETE /anggota/:id)
 * ============================================================ */

function SeksiPemberhentian({
  detail,
  idKoperasi,
  bolehKeluarkan,
  onRemoved,
  onHistoryDirty,
}: {
  detail: AnggotaDetail;
  idKoperasi: number;
  bolehKeluarkan: boolean;
  onRemoved: (terbaru: AnggotaDetail) => void;
  onHistoryDirty: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pesanSukses, setPesanSukses] = useState<string | null>(null);

  const sudahKeluar = detail.status_keanggotaan === "Keluar";
  const adaJabatanAktif = (detail.jabatan ?? []).some(
    (j) => j.status === "Aktif",
  );

  async function handleKeluarkan() {
    const token = localStorage.getItem("access_token");
    if (!token) return;

    setProcessing(true);
    setError(null);
    setPesanSukses(null);

    const res = await keluarkanAnggota(token, detail.id_anggota);
    if (!res.success) {
      setError(res.message);
      setProcessing(false);
      return;
    }

    const segar = await fetchDetailAnggota(token, idKoperasi, detail.id_anggota);
    if (segar.success) {
      onRemoved(segar.data);
    }
    setConfirming(false);
    setProcessing(false);
    setPesanSukses(
      "Anggota resmi diberhentikan (status Keluar), menunggu ratifikasi rapat anggota.",
    );
    onHistoryDirty();
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
      <div className="border-b border-slate-100 pb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Pemberhentian Keanggotaan
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Memberhentikan anggota secara formal melalui{" "}
            <code>DELETE /anggota/:id</code> dengan catatan keputusan rapat.
          </p>
        </div>

        {sudahKeluar ? (
          <span className="self-start sm:self-auto rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-[11px] font-medium text-rose-700">
            Sudah Berstatus Keluar
          </span>
        ) : null}
      </div>

      {error ? <AlertBox tone="error">{error}</AlertBox> : null}
      {pesanSukses ? <AlertBox tone="success">{pesanSukses}</AlertBox> : null}

      {sudahKeluar ? (
        <p className="text-xs text-slate-600">
          Keanggotaan anggota ini telah berstatus <strong>Keluar</strong> pada{" "}
          {formatTanggal(detail.tanggal_keluar)}.
        </p>
      ) : !bolehKeluarkan ? (
        <AlertBox tone="info">
          Anda memerlukan permission <code>anggota.keluarkan</code> untuk
          memberhentikan anggota dari koperasi.
        </AlertBox>
      ) : (
        <div className="space-y-3">
          {adaJabatanAktif ? (
            <AlertBox tone="info">
              Anggota ini masih memegang jabatan pengurus berstatus{" "}
              <strong>Aktif</strong>. Copot seluruh jabatan aktif pada seksi
              Jabatan di atas sebelum memberhentikan anggota.
            </AlertBox>
          ) : null}

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-lg border border-rose-200/80 bg-rose-50/40 p-4">
            <div className="text-xs text-slate-700 space-y-1">
              <p className="font-semibold text-rose-900">
                Keluarkan Anggota dari Koperasi
              </p>
              <p className="text-slate-600">
                Status keanggotaan akan diubah menjadi <strong>Keluar</strong>{" "}
                dan pencatatan keputusan pemberhentian menunggu ratifikasi rapat
                akan dibuat otomatis.
              </p>
            </div>

            {confirming ? (
              <div className="shrink-0 flex items-center gap-2">
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => void handleKeluarkan()}
                  className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  {processing ? "Memproses..." : "Ya, Keluarkan Anggota"}
                </button>
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => setConfirming(false)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={adaJabatanAktif}
                onClick={() => setConfirming(true)}
                className="shrink-0 rounded-lg border border-rose-300 bg-white px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50 disabled:cursor-not-allowed transition"
              >
                Keluarkan Anggota
              </button>
            )}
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

  const permissions = session.user?.permissions;
  const hasPermsList = Array.isArray(permissions);
  const bolehCopotJabatan =
    !hasPermsList || permissions.includes("jabatan_anggota.assign");
  const bolehKeluarkanAnggota =
    !hasPermsList || permissions.includes("anggota.keluarkan");

  const [detail, setDetail] = useState<AnggotaDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [galat, setGalat] = useState<string | null>(null);
  /** Naikkan nilainya untuk memicu muat ulang dari tombol. */
  const [reloadKey, setReloadKey] = useState(0);

  const [riwayat, setRiwayat] = useState<AnggotaHistoryItem[]>([]);
  const [loadingRiwayat, setLoadingRiwayat] = useState(true);
  const [galatRiwayat, setGalatRiwayat] = useState<string | null>(null);
  const [historyReloadKey, setHistoryReloadKey] = useState(0);

  const [opsiJenis, setOpsiJenis] = useState<OpsiJenisAnggota[]>([]);
  const [opsiJabatan, setOpsiJabatan] = useState<OpsiJabatan[]>([]);
  const [opsiPeran, setOpsiPeran] = useState<OpsiPeran[]>([]);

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

      const [jenis, jabatan, peran] = await Promise.all([
        fetchOpsiJenisAnggota(token, idKoperasi),
        fetchOpsiJabatan(token, idKoperasi),
        fetchOpsiPeran(token, idKoperasi),
      ]);

      if (batal) return;

      if (jenis.success) setOpsiJenis(jenis.data ?? []);
      if (jabatan.success) setOpsiJabatan(jabatan.data ?? []);
      if (peran.success) setOpsiPeran(peran.data ?? []);
    })();

    return () => {
      batal = true;
    };
  }, [session.loading, idKoperasi]);

  /* Riwayat & keputusan anggota. */
  useEffect(() => {
    if (session.loading || idKoperasi === null || !Number.isFinite(idAnggota)) {
      return;
    }

    let batal = false;
    void (async () => {
      const token = localStorage.getItem("access_token");
      if (!token) return;

      const res = await fetchRiwayatAnggota(token, idAnggota);
      if (batal) return;
      if (!res.success) {
        setGalatRiwayat(res.message);
        setRiwayat([]);
      } else {
        setGalatRiwayat(null);
        setRiwayat(res.data);
      }
      setLoadingRiwayat(false);
    })();

    return () => {
      batal = true;
    };
  }, [session.loading, idKoperasi, idAnggota, historyReloadKey]);

  const muatUlang = () => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  };

  const muatUlangRiwayat = () => {
    setLoadingRiwayat(true);
    setHistoryReloadKey((k) => k + 1);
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
                {detail.peran && (
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-800">
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-indigo-500"
                    />
                    {detail.peran.nama_peran}
                  </span>
                )}
              </div>
            </div>

            <div className="mt-5 border-t border-slate-100 pt-4 grid grid-cols-2 sm:grid-cols-3 gap-4">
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
                  Jabatan Aktif
                </p>
                <p className="mt-1 text-sm text-slate-800">
                  {(detail.jabatan ?? []).filter((j) => j.status === "Aktif").length}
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
            opsiPeran={opsiPeran}
            onSaved={(terbaru) => {
              setDetail(terbaru);
              muatUlangRiwayat();
            }}
            onDetailBerubah={setDetail}
          />

          {/* Peran Pengelola — Flow 7: jadikan anggota ini juga pengelola */}
          <SeksiPengelola
            key={`pengelola-${detail.id_anggota}`}
            idKoperasi={idKoperasi}
            idIndividu={detail.id_individu}
            nama={[detail.individu.nama_depan, detail.individu.nama_belakang]
              .filter(Boolean)
              .join(" ")}
            bolehUbah={detail.dapat_mengubah !== false}
          />

          {/* Seksi 3 — Data Pribadi */}
          <SeksiPribadi
            key={`pribadi-${detail.id_anggota}`}
            detail={detail}
            idKoperasi={idKoperasi}
          />

          {/* Seksi 4 — Jabatan */}
          <SeksiJabatan
            detail={detail}
            idKoperasi={idKoperasi}
            opsiJabatan={opsiJabatan}
            bolehCopot={bolehCopotJabatan}
            onSaved={setDetail}
            onHistoryDirty={muatUlangRiwayat}
          />

          {/* Seksi 5 — Dokumen / Berkas Pendaftaran */}
          {(() => {
            const dokumenList = detail.dokumen ?? [];
            const berkasList = detail.berkas ?? [];
            const totalDokumen =
              dokumenList.length > 0 ? dokumenList.length : berkasList.length;

            return (
              <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
                <div className="border-b border-slate-100 pb-4">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Berkas Pendaftaran
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {totalDokumen > 0
                      ? `${totalDokumen} berkas terunggah`
                      : "Tidak ada berkas terlampir"}
                  </p>
                </div>

                {dokumenList.length > 0 ? (
                  <div className="space-y-2">
                    {dokumenList.map((dok) => (
                      <div
                        key={dok.id_dokumen}
                        className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50/40 px-4 py-3"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-xs font-medium text-slate-900">
                              {dok.jenis}
                            </p>
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                                dok.status === "Diterima"
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                  : dok.status === "Ditolak"
                                    ? "border-rose-200 bg-rose-50 text-rose-800"
                                    : "border-amber-200 bg-amber-50 text-amber-800"
                              }`}
                            >
                              {dok.status}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-slate-500">
                            {dok.nama_file} · {formatUkuran(dok.ukuran_byte)}
                          </p>
                        </div>
                        {dok.url_preview ? (
                          <a
                            href={dok.url_preview}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 transition"
                          >
                            Lihat Berkas ↗
                          </a>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : berkasList.length > 0 ? (
                  <div className="space-y-2">
                    {berkasList.map((b) => (
                      <BarisBerkas key={b.id_berkas} berkas={b} />
                    ))}
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/50 p-8 text-center">
                    <p className="text-xs text-slate-500">
                      Anggota ini tidak memiliki berkas yang dapat ditampilkan.
                    </p>
                  </div>
                )}
              </section>
            );
          })()}

          {/* Seksi 6 — Pemberhentian Anggota */}
          <SeksiPemberhentian
            detail={detail}
            idKoperasi={idKoperasi}
            bolehKeluarkan={bolehKeluarkanAnggota}
            onRemoved={setDetail}
            onHistoryDirty={muatUlangRiwayat}
          />

          {/* Seksi 7 — Jejak Riwayat & Keputusan */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-sm font-semibold text-slate-900">
                Jejak Riwayat &amp; Keputusan
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Rekam jejak audit dan keputusan pengangkatan, pencopotan jabatan,
                serta pemberhentian anggota ini.
              </p>
            </div>
            <RiwayatKeputusanList
              items={riwayat}
              loading={loadingRiwayat}
              error={galatRiwayat}
              onRefresh={muatUlangRiwayat}
            />
          </section>
        </>
      )}
    </PengurusShell>
  );
}
