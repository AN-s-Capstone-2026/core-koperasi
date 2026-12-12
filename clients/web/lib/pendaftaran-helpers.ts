export const ANGGOTA_LUAR_BIASA_NAMA = "Anggota Luar Biasa";
export const MAX_ALASAN_PENGECUALIAN = 500;

export function adalahJenisAnggotaLuarBiasa(
  namaJenis: string | null | undefined,
): boolean {
  return (namaJenis ?? "").trim() === ANGGOTA_LUAR_BIASA_NAMA;
}

export interface ValidasiPersetujuanInput {
  idJenisAnggotaFinal: number | null;
  namaJenisFinal?: string | null;
  alasanPengecualian?: string;
}

export type HasilValidasiPersetujuan =
  | {
      ok: true;
      payload: {
        id_jenis_anggota_final: number;
        alasan_pengecualian?: string;
      };
    }
  | {
      ok: false;
      message: string;
    };

/**
 * Validasi input modal persetujuan pendaftaran dan susun payload sesuai kontrak
 * `POST /pendaftaran-anggota/:id/setujui`.
 */
export function validasiPersetujuanPendaftaran(
  input: ValidasiPersetujuanInput,
): HasilValidasiPersetujuan {
  const id = input.idJenisAnggotaFinal;
  if (!id || !Number.isInteger(id) || id <= 0) {
    return {
      ok: false,
      message: "Jenis keanggotaan final wajib dipilih.",
    };
  }

  const luarBiasa = adalahJenisAnggotaLuarBiasa(input.namaJenisFinal);
  const alasan = (input.alasanPengecualian ?? "").trim();

  if (luarBiasa) {
    if (!alasan) {
      return {
        ok: false,
        message:
          "Alasan pengecualian wajib diisi jika menetapkan kategori Anggota Luar Biasa.",
      };
    }
    if (Array.from(alasan).length > MAX_ALASAN_PENGECUALIAN) {
      return {
        ok: false,
        message: `Alasan pengecualian maksimal ${MAX_ALASAN_PENGECUALIAN} karakter.`,
      };
    }
    return {
      ok: true,
      payload: {
        id_jenis_anggota_final: id,
        alasan_pengecualian: alasan,
      },
    };
  }

  return {
    ok: true,
    payload: {
      id_jenis_anggota_final: id,
    },
  };
}

const ERROR_MESSAGES_PERSETUJUAN: Record<string, string> = {
  INVALID_JENIS_ANGGOTA_FINAL:
    "Jenis anggota final yang dipilih tidak aktif atau tidak ditemukan.",
  EXCEPTION_REASON_REQUIRED:
    "Alasan pengecualian wajib diisi untuk kategori Anggota Luar Biasa.",
  EXCEPTION_REASON_NOT_APPLICABLE:
    "Alasan pengecualian hanya berlaku untuk kategori Anggota Luar Biasa.",
  INVALID_INPUT: `Alasan pengecualian maksimal ${MAX_ALASAN_PENGECUALIAN} karakter.`,
  ALREADY_MEMBER: "Individu ini sudah terdaftar sebagai anggota koperasi.",
  DOKUMEN_INCOMPLETE:
    "Dokumen e-KTP dan KK aktif harus berstatus Diterima sebelum pendaftaran dapat disetujui.",
  MISSING_FIELD:
    "Kategori keanggotaan final wajib dipilih sebelum menyetujui pendaftaran.",
  INVALID_STATUS:
    "Status pendaftaran saat ini tidak dapat disetujui. Muat ulang halaman untuk status terbaru.",
};

export function terjemahkanErrorPersetujuanPendaftaran(
  code: string | undefined,
  fallbackMessage?: string,
): string {
  if (code && ERROR_MESSAGES_PERSETUJUAN[code]) {
    return ERROR_MESSAGES_PERSETUJUAN[code];
  }
  return fallbackMessage || "Gagal menyetujui permohonan pendaftaran anggota.";
}
