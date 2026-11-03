"use client";

import { useMemo, useState, type FormEvent } from "react";

import { AlertBox } from "../../_components/PengurusStates";
import { formatTanggal, hariIni } from "../../_utils/format";
import DialogPengurus from "./DialogPengurus";
import { gantiPeran } from "@/lib/anggota";
import type {
  AnggotaDetail,
  GantiPeranPayload,
  OpsiPeran,
  PeranAnggota,
} from "@/types/anggota";

const KELAS_INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none transition focus:ring-2 focus:ring-slate-200 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500";

const LABEL_KELAS =
  "block text-[11px] font-medium uppercase tracking-wider text-slate-500";

/** Nilai sentinel untuk pilihan "Tanpa Peran" (kontrak #21 memakai `null`). */
const TANPA_PERAN = "tanpa-peran";

function pesanGalatPeran(code: string, message: string): string {
  switch (code) {
    case "FORBIDDEN":
      return "Anda tidak berwenang mengubah peran anggota ini.";
    case "PERAN_NOT_FOUND":
      return "Peran tidak ditemukan. Muat ulang halaman lalu coba lagi.";
    case "ANGGOTA_TIDAK_AKTIF":
      return "Anggota tidak aktif, sehingga tidak dapat diberi peran baru.";
    case "ANGGOTA_NOT_FOUND":
      return "Anggota tidak ditemukan di koperasi ini.";
    case "VALIDATION_ERROR":
      return message;
    case "NETWORK_ERROR":
      return "Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi.";
    case "UNAUTHORIZED":
      return "Sesi berakhir. Silakan login ulang.";
    default:
      return message;
  }
}

/**
 * Dropdown peran pada seksi Data Keanggotaan (docs/api/05 §D).
 *
 * Peran eksklusif — satu anggota hanya boleh memegang satu peran. Setiap item
 * diberi tanda centang bila anggota sudah memegang peran tersebut. Memilih
 * peran berbeda membuka dialog konfirmasi dulu karena efeknya besar:
 * mengganti peran **otomatis mengakhiri seluruh jabatan aktif** anggota.
 */
export default function PeranSelector({
  detail,
  idKoperasi,
  opsi,
  bolehUbah,
  onSaved,
}: {
  detail: AnggotaDetail;
  idKoperasi: number;
  opsi: readonly OpsiPeran[];
  /** `false` bila data keanggotaan tidak boleh diubah (mis. tanpa permission). */
  bolehUbah: boolean;
  /** Dipanggil dengan detail terbaru setelah peran berhasil diganti. */
  onSaved: (detail: AnggotaDetail) => void;
}) {
  const peranSekarang: PeranAnggota | null = detail.peran ?? null;

  const pilihan = useMemo(() => {
    const dasar = opsi.map((p) => ({
      nilai: String(p.id_peran),
      label: p.nama_peran,
      id_peran: p.id_peran,
    }));
    // Kontrak meminta "Tanpa Peran" selalu ada; bila backend belum mengirimnya
    // klien menambahkannya agar peran masih bisa dilepas.
    if (!dasar.some((p) => p.label.toLowerCase() === "tanpa peran")) {
      dasar.push({ nilai: TANPA_PERAN, label: "Tanpa Peran", id_peran: -1 });
    }
    return dasar;
  }, [opsi]);

  /**
   * Nilai awal dropdown.
   *
   * `opsiPeran` datang dari permintaan terpisah, sehingga bisa tiba **setelah**
   * `detail.peran`. Bila nilai peran aktif belum ada di daftar opsi, `<select>`
   * akan jatuh ke opsi pertama ("Tanpa Peran") walau anggota jelas berperan.
   * Karena itu peran aktif disisipkan sementara sampai daftar opsi menyusul.
   */
  const pilihanLengkap = useMemo(() => {
    if (
      !peranSekarang ||
      pilihan.some((p) => p.nilai === String(peranSekarang.id_peran))
    ) {
      return pilihan;
    }
    return [
      {
        nilai: String(peranSekarang.id_peran),
        label: peranSekarang.nama_peran,
        id_peran: peranSekarang.id_peran,
      },
      ...pilihan,
    ];
  }, [pilihan, peranSekarang]);

  const nilaiAwal = peranSekarang
    ? String(peranSekarang.id_peran)
    : TANPA_PERAN;

  /**
   * Pilihan dropdown tanpa effect penyelaras.
   *
   * `useState` hanya membaca nilai awal sekali, sehingga peran yang datang
   * belakangan (detail selesai dimuat, atau peran berubah dari luar) tidak
   * pernah tercermin. Pola resmi React untuk kasus ini: simpan nilai yang
   * sedang ditampilkan bersama sumbernya, lalu turunkan bila sumber berubah.
   */
  const [pilihanPengguna, setPilihanPengguna] = useState<{
    /** Nilai `nilaiAwal` saat pilihan ini dibuat. */
    sumber: string;
    nilai: string;
  } | null>(null);

  const terpilih =
    pilihanPengguna && pilihanPengguna.sumber === nilaiAwal
      ? pilihanPengguna.nilai
      : nilaiAwal;

  const ubahPilihan = (nilai: string) => {
    setPilihanPengguna({ sumber: nilaiAwal, nilai });
  };

  const [dialog, setDialog] = useState(false);
  const [menyimpan, setMenyimpan] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [pesan, setPesan] = useState<string | null>(null);
  /** Dasar SK untuk peran baru; wajib bila peran baru bukan "Tanpa Peran". */
  const [noSk, setNoSk] = useState("");
  const [tanggalSk, setTanggalSk] = useState(hariIni());
  const [errorSk, setErrorSk] = useState<string | null>(null);

  /** Nilai target sesuai pilihan dropdown; `null` = lepas peran. */
  const idPeranBaru =
    terpilih === TANPA_PERAN ? null : Number(terpilih);

  const berbeda = (peranSekarang?.id_peran ?? null) !== idPeranBaru;

  const labelTarget =
    pilihanLengkap.find((p) => p.nilai === terpilih)?.label ?? "Tanpa Peran";

  const simpan = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (menyimpan || !berbeda) return;

    // Peran baru wajib punya dasar SK (kontrak #21); melepas peran tidak.
    if (idPeranBaru !== null) {
      if (!noSk.trim()) {
        setErrorSk("Nomor SK wajib diisi.");
        return;
      }
      if (tanggalSk > hariIni()) {
        setErrorSk("Tanggal SK tidak boleh di masa depan.");
        return;
      }
    }
    setErrorSk(null);

    const token = localStorage.getItem("access_token");
    if (!token) {
      setGalat("Sesi berakhir. Silakan login ulang.");
      return;
    }

    const payload: GantiPeranPayload = {
      id_peran: idPeranBaru,
      periode_mulai: hariIni(),
      catatan: null,
      ...(idPeranBaru !== null
        ? { no_sk: noSk.trim(), tanggal_sk: tanggalSk }
        : {}),
    };

    setMenyimpan(true);
    const hasil = await gantiPeran(
      token,
      idKoperasi,
      detail.id_anggota,
      payload,
    );
    setMenyimpan(false);

    if (!hasil.success) {
      setGalat(pesanGalatPeran(hasil.error.code, hasil.error.message));
      return;
    }

    const data = hasil.data;
    setDialog(false);
    setGalat(null);
    setNoSk("");
    setTanggalSk(hariIni());
    // Buang pilihan sementara; setelah `onSaved`, `nilaiAwal` mengikuti peran
    // baru sehingga dropdown menampilkan keadaan server secara langsung.
    setPilihanPengguna(null);

    const jabatanAkhir = data.anggota.jabatan_diakhiri ?? [];
    setPesan(
      data.berubah
        ? `${detail.no_anggota} kini berperan ${labelTarget}.` +
            (jabatanAkhir.length > 0
              ? ` Jabatan aktif (${jabatanAkhir
                  .map((j) => j.nama_jabatan)
                  .join(", ")}) otomatis diakhiri.`
              : "")
        : "Peran tidak berubah.",
    );

    onSaved({
      ...detail,
      peran: data.anggota.peran,
      jabatan: detail.jabatan.map((j) =>
        j.periode_selesai === null
          ? {
              ...j,
              periode_selesai:
                jabatanAkhir.find((x) => x.id_jabatan === j.id_jabatan)
                  ?.periode_selesai ?? j.periode_selesai,
              status: jabatanAkhir.some((x) => x.id_jabatan === j.id_jabatan)
                ? "Selesai"
                : j.status,
            }
          : j,
      ),
    });
  };

  return (
    <div>
      <label htmlFor="peran-anggota" className={LABEL_KELAS}>
        Peran
      </label>

      <div className="mt-1.5 flex flex-col gap-2 sm:flex-row sm:items-center">
        <select
          id="peran-anggota"
          value={terpilih}
          disabled={!bolehUbah || menyimpan}
          onChange={(event) => {
            ubahPilihan(event.target.value);
            setPesan(null);
            setGalat(null);
          }}
          aria-describedby="peran-bantuan"
          className={KELAS_INPUT}
        >
          {pilihanLengkap.map((item) => (
            <option key={item.nilai} value={item.nilai}>
              {item.label}
            </option>
          ))}
        </select>

        <button
          type="button"
          disabled={!bolehUbah || menyimpan || !berbeda}
          onClick={() => {
            setGalat(null);
            setPesan(null);
            setDialog(true);
          }}
          className="shrink-0 rounded-lg bg-slate-900 px-3.5 py-2 text-[11px] font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Ganti peran
        </button>
      </div>

      <p id="peran-bantuan" className="mt-1 text-[10px] leading-relaxed text-slate-500">
        {peranSekarang
          ? `Peran saat ini: ${peranSekarang.nama_peran} (sejak ${formatTanggal(peranSekarang.periode_mulai)}). `
          : "Belum ada peran. "}
        Satu anggota hanya boleh memegang satu peran. Mengganti peran otomatis
        mengakhiri seluruh jabatan aktif anggota.
      </p>

      {!bolehUbah && (
        <p className="mt-1 text-[10px] text-slate-500">
          Peran anggota ini tidak dapat diubah dari akun Anda.
        </p>
      )}

      {galat && (
        <div role="alert" className="mt-2">
          <AlertBox tone="error">{galat}</AlertBox>
        </div>
      )}

      {pesan && (
        <div role="status" aria-live="polite" className="mt-2">
          <AlertBox tone="success">{pesan}</AlertBox>
        </div>
      )}

      {dialog && (
        <DialogPengurus
          judul="Ganti peran anggota"
          deskripsi={`${detail.no_anggota} akan berperan ${labelTarget}, menggantikan ${peranSekarang?.nama_peran ?? "tanpa peran"}.`}
          onTutup={() => setDialog(false)}
          terkunci={menyimpan}
          footer={
            <>
              <button
                type="button"
                onClick={() => setDialog(false)}
                disabled={menyimpan}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-[11px] font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="submit"
                form="form-ganti-peran"
                disabled={menyimpan}
                className="rounded-lg bg-slate-900 px-3.5 py-2 text-[11px] font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {menyimpan ? "Menyimpan…" : "Konfirmasi ganti peran"}
              </button>
            </>
          }
        >
          <form id="form-ganti-peran" onSubmit={simpan} noValidate className="space-y-3">
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
              <p className="font-medium">Perubahan peran ini akan:</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                <li>
                  Menetapkan peran baru: <strong>{labelTarget}</strong>
                </li>
                <li>
                  Mencabut peran lama{" "}
                  <strong>{peranSekarang?.nama_peran ?? "—"}</strong>
                </li>
                <li>
                  Mengakhiri <strong>seluruh jabatan aktif</strong> anggota ini
                  (jabatan baru dapat ditambahkan kembali terpisah)
                </li>
                <li>
                  Menyimpan riwayat peran lama; tidak ada data yang dihapus
                </li>
              </ul>
            </div>

            {galat && (
              <div role="alert">
                <AlertBox tone="error">{galat}</AlertBox>
              </div>
            )}

            {idPeranBaru !== null && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="ganti-peran-no-sk" className={LABEL_KELAS}>
                    Nomor SK
                  </label>
                  <input
                    id="ganti-peran-no-sk"
                    type="text"
                    data-autofocus
                    value={noSk}
                    disabled={menyimpan}
                    onChange={(event) => setNoSk(event.target.value)}
                    placeholder="mis. 12/SK/KSP/2026"
                    aria-invalid={errorSk ? true : undefined}
                    className={`${KELAS_INPUT} mt-1.5`}
                  />
                </div>

                <div>
                  <label htmlFor="ganti-peran-tanggal-sk" className={LABEL_KELAS}>
                    Tanggal SK
                  </label>
                  <input
                    id="ganti-peran-tanggal-sk"
                    type="date"
                    value={tanggalSk}
                    disabled={menyimpan}
                    onChange={(event) => setTanggalSk(event.target.value)}
                    className={`${KELAS_INPUT} mt-1.5`}
                  />
                </div>
              </div>
            )}

            {errorSk && (
              <p className="text-[11px] text-red-600">{errorSk}</p>
            )}

            <div>
              <label htmlFor="ganti-peran-mulai" className={LABEL_KELAS}>
                Berlaku mulai
              </label>
              <input
                id="ganti-peran-mulai"
                type="date"
                value={hariIni()}
                readOnly
                className={`${KELAS_INPUT} mt-1.5 bg-slate-50 text-slate-500`}
              />
              <p className="mt-1 text-[10px] text-slate-500">
                Tanggal mengikuti waktu server (Asia/Jakarta).
              </p>
            </div>
          </form>
        </DialogPengurus>
      )}
    </div>
  );
}
