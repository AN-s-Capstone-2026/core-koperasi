import type {
  JabatanKatalogItem,
  StrukturalOrganisasiItem,
  UnitKerjaItem,
} from "@/types/organisasi";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const ERROR_MESSAGES_ORGANISASI: Record<string, string> = {
  JABATAN_NOT_FOUND: "Jabatan tidak ditemukan pada katalog sistem.",
  STRUKTURAL_EXISTS:
    "Jabatan tersebut sudah terdaftar dalam struktur organisasi koperasi.",
  STRUKTURAL_NOT_FOUND:
    "Jabatan tidak ditemukan di struktur organisasi koperasi.",
  STRUKTURAL_NOT_ACTIVE:
    "Jabatan tidak aktif di struktur organisasi koperasi.",
  HAS_ACTIVE_MEMBERS:
    "Tidak dapat menonaktifkan atau menghapus jabatan karena masih ada pengurus aktif yang menjabat.",
  ANGGOTA_NOT_FOUND: "Data anggota tidak ditemukan.",
  ANGGOTA_NOT_ACTIVE:
    "Anggota tidak berstatus Aktif sehingga tidak dapat diangkat ke jabatan.",
  JABATAN_ALREADY_HELD:
    "Anggota sudah pernah memegang jabatan ini. Gunakan fitur ubah status/periode pada daftar penugasan.",
  INVALID_PERIODE:
    "Tanggal selesai periode tidak boleh lebih awal dari tanggal mulai.",
  JENIS_EXISTS: "Nama jenis anggota sudah digunakan.",
  EMPTY_NAMA: "Nama jenis anggota tidak boleh kosong.",
  HAS_ACTIVE_ANGGOTA:
    "Tidak dapat menonaktifkan jenis anggota karena masih ada anggota aktif dengan jenis ini.",
  INVALID_STATUS: "Nilai status yang dikirim tidak valid.",
  INVALID_ID: "ID parameter tidak valid.",
  NO_FIELD: "Tidak ada perubahan data yang dikirim.",
  NOT_FOUND: "Data tidak ditemukan.",
  FORBIDDEN:
    "Anda tidak memiliki izin yang dibutuhkan untuk mengelola bagian ini.",
  UNAUTHORIZED: "Sesi login telah berakhir. Silakan masuk kembali.",
  NETWORK_ERROR: "Tidak dapat menghubungi server. Periksa koneksi Anda.",
};

export function terjemahkanErrorOrganisasi(
  code?: string,
  fallback?: string,
): string {
  if (code && ERROR_MESSAGES_ORGANISASI[code]) {
    return ERROR_MESSAGES_ORGANISASI[code];
  }
  return fallback || "Terjadi kesalahan saat memproses permintaan organisasi.";
}

export function jabatanTersediaUntukStruktural(
  katalog: readonly JabatanKatalogItem[],
  struktural: readonly StrukturalOrganisasiItem[],
): JabatanKatalogItem[] {
  const sudahAda = new Set(struktural.map((s) => s.id_jabatan));
  return katalog.filter((j) => !sudahAda.has(j.id_jabatan));
}

export function validasiFormJabatanAnggota(input: {
  id_anggota: number | null;
  id_jabatan: number | null;
  periode_mulai: string;
  periode_selesai: string;
  no_sk: string;
  tanggal_sk: string;
}): string | null {
  if (!input.id_anggota || input.id_anggota <= 0) {
    return "Pilih anggota aktif atau masukkan ID Anggota yang valid.";
  }
  if (!input.id_jabatan || input.id_jabatan <= 0) {
    return "Pilih jabatan struktural terlebih dahulu.";
  }
  if (!DATE_RE.test(input.periode_mulai)) {
    return "Periode mulai wajib diisi (YYYY-MM-DD).";
  }
  if (input.periode_selesai.trim()) {
    if (!DATE_RE.test(input.periode_selesai.trim())) {
      return "Format periode selesai harus YYYY-MM-DD.";
    }
    if (input.periode_selesai.trim() < input.periode_mulai) {
      return "Periode selesai tidak boleh lebih awal dari periode mulai.";
    }
  }
  if (!input.no_sk.trim()) {
    return "Nomor SK penugasan wajib diisi.";
  }
  if (!DATE_RE.test(input.tanggal_sk)) {
    return "Tanggal SK wajib diisi (YYYY-MM-DD).";
  }
  return null;
}

export function validasiFormJenisAnggota(input: {
  nama_jenis: string;
  urutan: number;
}): string | null {
  if (!input.nama_jenis.trim()) {
    return "Nama jenis anggota wajib diisi.";
  }
  if (input.nama_jenis.trim().length > 100) {
    return "Nama jenis anggota maksimal 100 karakter.";
  }
  if (!Number.isInteger(input.urutan) || input.urutan < 1) {
    return "Urutan tampil minimal bernilai 1.";
  }
  return null;
}

export function kelompokkanUnitKerjaByJenis(
  items: readonly UnitKerjaItem[],
): Array<{ jenis: string; items: UnitKerjaItem[] }> {
  const map = new Map<string, UnitKerjaItem[]>();
  for (const item of items) {
    const key = item.jenis.trim() || "Lainnya";
    const list = map.get(key);
    if (list) {
      list.push(item);
    } else {
      map.set(key, [item]);
    }
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([jenis, list]) => ({
      jenis,
      items: [...list].sort((a, b) => a.nama_unit.localeCompare(b.nama_unit)),
    }));
}
