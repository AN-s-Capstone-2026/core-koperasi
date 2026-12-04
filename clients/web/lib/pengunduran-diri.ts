import type {
  BerkasPengunduranDiri,
  EvaluasiPrasyaratFlow26,
  InfoPenyelesaianPengunduranDiri,
  InputFormPengunduranDiri,
  KetentuanPengunduranDiri,
  KonteksPengunduranDiri,
  PayloadSetujuiPengunduranDiri,
  PayloadTolakPengunduranDiri,
  PengajuanPengunduranDiri,
  PengajuanPengunduranDiriApiResponse,
  RincianKewajibanAnggota,
  RingkasanKeuanganPengunduranDiri,
  StatusPengunduranDiri,
  SyaratDokumenPengunduranDiri,
  ValidasiPengunduranDiriErrors,
} from "@/types/pengunduran-diri";
import type { SimpananAnggotaApiResponse } from "@/types/simpanan";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

/* ============================================================================
 * 1. KONSTANTA DASAR HUKUM TERPUSAT (UU No. 25 Tahun 1992 tentang Perkoperasian)
 * ============================================================================
 *
 * Seluruh rujukan undang-undang ditaruh di satu konstanta ini agar mudah
 * ditinjau dan diperbarui apabila di kemudian hari ada pengundangan revisi
 * Undang-Undang Perkoperasian yang baru.
 */

export interface PasalDasarHukum {
  pasal: string;
  kutipan_pokok: string;
  penjelasan_atau_makna: string;
}

export const DASAR_HUKUM_PENGUNDURAN_DIRI = {
  undang_undang:
    "Undang-Undang Republik Indonesia Nomor 25 Tahun 1992 tentang Perkoperasian (Lembaran Negara RI Tahun 1992 Nomor 116, Tambahan Lembaran Negara RI Nomor 3502)",
  pasal_relevan: [
    {
      pasal: "Pasal 5 ayat (1) huruf a & Penjelasannya",
      kutipan_pokok:
        "Koperasi melaksanakan prinsip Koperasi sebagai berikut: a. keanggotaan bersifat sukarela dan terbuka.",
      penjelasan_atau_makna:
        "Penjelasan Pasal 5 ayat (1) huruf a menyatakan bahwa sifat kesukarelaan mengandung makna menjadi anggota Koperasi tidak boleh dipaksakan oleh siapa pun, serta seorang anggota dapat mengundurkan diri dari Koperasinya sesuai dengan syarat yang ditentukan dalam Anggaran Dasar.",
    },
    {
      pasal: "Pasal 19 ayat (2)",
      kutipan_pokok:
        "Keanggotaan Koperasi dapat diperoleh atau diakhiri setelah syarat sebagaimana diatur dalam Anggaran Dasar dipenuhi.",
      penjelasan_atau_makna:
        "Rincian tata cara, tenggat waktu pemberitahuan, penyelesaian kewajiban, dan pengembalian/pencairan simpanan diatur di dalam Anggaran Dasar / Anggaran Rumah Tangga (AD/ART) masing-masing koperasi, bukan ditetapkan sebagai angka tunggal di dalam undang-undang.",
    },
    {
      pasal: "Pasal 17 ayat (2) & Pasal 30 ayat (1) huruf f",
      kutipan_pokok:
        "Pasal 17 ayat (2): Keanggotaan Koperasi dicatat dalam buku daftar anggota. Pasal 30 ayat (1) huruf f: Pengurus bertugas memelihara buku daftar anggota dan pengurus.",
      penjelasan_atau_makna:
        "Berakhirnya keanggotaan (termasuk karena pengunduran diri yang telah diselesaikan) wajib dicatat oleh Pengurus di dalam Buku Daftar Anggota.",
    },
  ] satisfies PasalDasarHukum[],
  catatan_status_perubahan_uu:
    "Verifikasi status regulasi: (1) UU No. 17 Tahun 2012 sempat mencabut UU No. 25 Tahun 1992, namun dibatalkan seluruhnya oleh Mahkamah Konstitusi melalui Putusan MK No. 28/PUU-XI/2013 sehingga UU No. 25 Tahun 1992 berlaku kembali. (2) UU Cipta Kerja (UU No. 11 Tahun 2020 jo. UU No. 6 Tahun 2023 Bab V Bagian Kedua Pasal 86) hanya mengubah beberapa ketentuan (antara lain Pasal 6, Penjelasan Pasal 17 ayat (1), Pasal 21, Pasal 22, Pasal 43, dan menambah Pasal 44A) serta tidak mengubah batang tubuh Pasal 5 ayat (1) huruf a, Pasal 17 ayat (2), Pasal 19 ayat (2), maupun Pasal 30 ayat (1) huruf f. (3) UU P2SK (UU No. 4 Tahun 2023) mengatur pengawasan koperasi sektor jasa keuangan dan tidak mengubah pasal-pasal keanggotaan di atas. (4) RUU Perkoperasian sedang/terus dibahas dalam agenda legislasi nasional; pastikan selalu memeriksa Lembaran Negara terbaru bila ada pembaruan regulasi.",
  disclaimer_bukan_nasihat_hukum:
    "Informasi dasar hukum pada antarmuka ini bersifat informatif untuk transparansi administrasi koperasi dan bukan merupakan nasihat atau pendapat hukum (not legal advice). Syarat teknis pengunduran diri mengacu pada Anggaran Dasar dan Anggaran Rumah Tangga (AD/ART) koperasi yang berlaku.",
} as const;

/* ============================================================================
 * 2. DATA CONTOH MOCK (DIBERI LABEL EKSPLISIT "CONTOH DATA MOCK")
 * ============================================================================
 *
 * Digunakan HANYA sebagai fallback apabila endpoint backend belum menyediakan
 * objek `ketentuan` dari database AD/ART koperasi.
 */

export const MOCK_SYARAT_DOKUMEN_PENGUNDURAN_DIRI: SyaratDokumenPengunduranDiri[] =
  [
    {
      kode: "surat_permohonan",
      label: "Surat Permohonan Pengunduran Diri",
      deskripsi:
        "Surat permohonan pengunduran diri yang telah ditandatangani anggota (contoh data mock).",
      wajib: true,
      format_diterima: ["application/pdf", "image/jpeg", "image/png"],
      maks_ukuran_byte: 5 * 1024 * 1024, // 5 MB (contoh data mock)
    },
    {
      kode: "foto_ktp",
      label: "Foto / Scan KTP",
      deskripsi:
        "Identitas diri KTP anggota aktif untuk verifikasi kesesuaian data (contoh data mock).",
      wajib: true,
      format_diterima: ["image/jpeg", "image/png", "application/pdf"],
      maks_ukuran_byte: 5 * 1024 * 1024, // 5 MB (contoh data mock)
    },
    {
      kode: "bukti_kepemilikan_simpanan",
      label: "Bukti Kepemilikan Simpanan / Buku Anggota",
      deskripsi:
        "Bukti kepemilikan simpanan, kartu anggota, atau rekap simpanan terakhir (contoh data mock).",
      wajib: true,
      format_diterima: ["application/pdf", "image/jpeg", "image/png"],
      maks_ukuran_byte: 5 * 1024 * 1024, // 5 MB (contoh data mock)
    },
  ];

export const MOCK_KETENTUAN_PENGUNDURAN_DIRI: KetentuanPengunduranDiri = {
  is_mock: true,
  sumber_ketentuan:
    "Contoh data mock — simulasi ketentuan AD/ART Koperasi (menunggu konfigurasi `ketentuan` dari server)",
  catatan_masa_pemberitahuan:
    "Contoh data mock: Waktu peninjauan berkas dan verifikasi keuangan mengikuti ketentuan AD/ART yang ditetapkan koperasi di server.",
  catatan_penyelesaian_kewajiban:
    "Contoh data mock: Berdasarkan ketentuan AD/ART, apabila masih terdapat tunggakan simpanan wajib atau kewajiban lain yang belum lunas, Pengurus akan mengirimkan rincian kewajiban untuk diselesaikan terlebih dahulu.",
  catatan_pencairan_simpanan:
    "Contoh data mock: Setelah seluruh kewajiban diselesaikan dan jabatan aktif (bila ada) diakhiri, Pengurus menyusun Berita Acara / Lembar Penyelesaian (settlement) untuk pencairan Simpanan Pokok, Simpanan Wajib, Simpanan Sukarela, serta hak SHU yang belum diambil.",
  dokumen_wajib: MOCK_SYARAT_DOKUMEN_PENGUNDURAN_DIRI,
};

/* ============================================================================
 * 3. HELPER LOGIKA BISNIS & VALIDASI PER FIELD (MURNI / TESTABLE)
 * ============================================================================ */

const STATUS_BERJALAN: ReadonlySet<StatusPengunduranDiri> = new Set([
  "Diajukan",
  "Ditinjau",
  "Menunggu_Pelunasan",
]);

/**
 * Mengecek apakah pengajuan pengunduran diri sedang berjalan/aktif
 * (sesuai diamond Flowchart: "Ada pengajuan pengunduran diri yang sedang berjalan?").
 *
 * Status `"Disetujui"` juga menampilkan kartu status pengajuan karena keanggotaan
 * telah berakhir. Sedangkan `"Dibatalkan"` atau `"Ditolak"` memungkinkan
 * pengajuan baru apabila anggota ingin mengajukan kembali.
 */
export function adaPengajuanBerjalan(
  pengajuan: PengajuanPengunduranDiri | null | undefined,
): boolean {
  if (!pengajuan) return false;
  return (
    STATUS_BERJALAN.has(pengajuan.status) || pengajuan.status === "Disetujui"
  );
}

/**
 * Mengecek apakah anggota masih dapat membatalkan pengajuan
 * (sesuai diamond Flowchart: "Anggota membatalkan sebelum diproses?").
 *
 * Hanya bisa dibatalkan selama status masih `"Diajukan"` (belum masuk `"Ditinjau"`
 * atau tahap proses Pengurus pada Flow 26).
 */
export function dapatMembatalkanPengajuan(
  pengajuan: PengajuanPengunduranDiri | null | undefined,
): boolean {
  if (!pengajuan) return false;
  return pengajuan.status === "Diajukan";
}

/** Format ukuran byte ke teks yang mudah dibaca (mis. "5 MB"). */
export function formatBatasUkuran(bytes: number): string {
  if (bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
}

/** Label ekstensi ramah-pengguna dari daftar MIME type. */
export function formatLabelMime(mimes: string[]): string {
  const peta: Record<string, string> = {
    "application/pdf": "PDF",
    "image/jpeg": "JPG/JPEG",
    "image/png": "PNG",
  };
  return mimes.map((m) => peta[m] ?? m).join(", ");
}

/**
 * Validasi satu berkas unggahan terhadap syarat dokumen dari `ketentuan`.
 * Mengembalikan pesan error string bila tidak valid, atau `null` bila valid.
 */
export function validasiBerkasUnggahan(
  file: { name: string; size: number; type: string } | null | undefined,
  syarat: SyaratDokumenPengunduranDiri,
): string | null {
  if (!file) {
    return syarat.wajib ? `${syarat.label} wajib diunggah.` : null;
  }

  if (file.size <= 0) {
    return `Berkas ${syarat.label} kosong atau tidak valid.`;
  }

  if (syarat.maks_ukuran_byte > 0 && file.size > syarat.maks_ukuran_byte) {
    return `Ukuran berkas ${syarat.label} melebihi batas maksimal ${formatBatasUkuran(
      syarat.maks_ukuran_byte,
    )}.`;
  }

  if (
    syarat.format_diterima.length > 0 &&
    !syarat.format_diterima.includes(file.type)
  ) {
    return `Format berkas ${syarat.label} tidak didukung. Gunakan format: ${formatLabelMime(
      syarat.format_diterima,
    )}.`;
  }

  return null;
}

const MIN_PANJANG_ALASAN = 10;

/**
 * Validasi lengkap form & dokumen wajib per field
 * (sesuai diamond Flowchart: "Dokumen wajib lengkap dan valid? -> Tidak -> Tampil error per field").
 */
export function validasiFormPengunduranDiri(
  input: InputFormPengunduranDiri,
  ketentuan: KetentuanPengunduranDiri,
): { valid: boolean; errors: ValidasiPengunduranDiriErrors } {
  const errors: ValidasiPengunduranDiriErrors = {
    dokumen: {},
  };

  const alasanBersih = input.alasan.trim();
  if (!alasanBersih) {
    errors.alasan = "Alasan pengunduran diri wajib diisi.";
  } else if (alasanBersih.length < MIN_PANJANG_ALASAN) {
    errors.alasan = `Alasan pengunduran diri minimal ${MIN_PANJANG_ALASAN} karakter agar jelas bagi Pengurus.`;
  }

  for (const syarat of ketentuan.dokumen_wajib) {
    const berkas = input.dokumen_terunggah[syarat.kode];
    if (!berkas) {
      if (syarat.wajib) {
        errors.dokumen[syarat.kode] = `Dokumen "${syarat.label}" wajib diunggah.`;
      }
      continue;
    }

    const galatBerkas = validasiBerkasUnggahan(
      {
        name: berkas.nama_file,
        size: berkas.ukuran_byte,
        type: berkas.mime_type,
      },
      syarat,
    );
    if (galatBerkas) {
      errors.dokumen[syarat.kode] = galatBerkas;
    }
  }

  if (!input.pernyataan_disetujui) {
    errors.pernyataan_disetujui =
      "Anda wajib mencentang pernyataan kesediaan melunasi kewajiban dan menerima pencairan simpanan.";
  }

  const valid =
    !errors.alasan &&
    !errors.pernyataan_disetujui &&
    Object.keys(errors.dokumen).length === 0;

  return { valid, errors };
}

/* ============================================================================
 * 4. PENYIMPANAN SIMULASI LOKAL & KLIEN API
 * ============================================================================ */

const STORAGE_KEY_PREFIX = "koperasi_pengunduran_diri_v1";
const STORAGE_KEY_DAFTAR_PENGURUS = "koperasi_pengunduran_diri_daftar_v1";

function kunciStorage(
  idUser?: number | null,
  noAnggota?: string | null,
): string {
  const suffix = idUser
    ? `u_${idUser}`
    : noAnggota
    ? `a_${noAnggota}`
    : "default";
  return `${STORAGE_KEY_PREFIX}_${suffix}`;
}

export function bacaPengajuanLokal(
  idUser?: number | null,
  noAnggota?: string | null,
): PengajuanPengunduranDiri | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(kunciStorage(idUser, noAnggota));
    if (raw) return JSON.parse(raw) as PengajuanPengunduranDiri;

    // Cek juga di antrean bersama pengurus apabila status baru diperbarui oleh pengurus
    if (noAnggota) {
      const daftar = bacaDaftarPengajuanLokal();
      const cocok = daftar.find((p) => p.no_anggota === noAnggota);
      if (cocok) return cocok;
    }
    return null;
  } catch {
    return null;
  }
}

export function simpanPengajuanLokal(
  pengajuan: PengajuanPengunduranDiri | null,
  idUser?: number | null,
  noAnggota?: string | null,
): void {
  if (typeof window === "undefined") return;
  try {
    const key = kunciStorage(idUser, noAnggota);
    if (!pengajuan) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(pengajuan));
      upsertKeDaftarPengajuanLokal(pengajuan);
    }
  } catch {
    // Abaikan bila storage penuh / private mode
  }
}

function bacaDaftarPengajuanLokal(): PengajuanPengunduranDiri[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_DAFTAR_PENGURUS);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as PengajuanPengunduranDiri[]) : [];
  } catch {
    return [];
  }
}

function simpanDaftarPengajuanLokal(daftar: PengajuanPengunduranDiri[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY_DAFTAR_PENGURUS,
      JSON.stringify(daftar),
    );
  } catch {
    // Abaikan bila storage penuh
  }
}

function upsertKeDaftarPengajuanLokal(item: PengajuanPengunduranDiri): void {
  if (typeof window === "undefined") return;
  const daftar = bacaDaftarPengajuanLokal();
  const idx = daftar.findIndex((p) => p.id_pengajuan === item.id_pengajuan);
  if (idx >= 0) {
    daftar[idx] = item;
  } else {
    daftar.unshift(item);
  }
  simpanDaftarPengajuanLokal(daftar);

  // Sinkronkan juga ke kunci per-user di localStorage bila ada yang cocok
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (!k || !k.startsWith(`${STORAGE_KEY_PREFIX}_`)) continue;
      const raw = window.localStorage.getItem(k);
      if (!raw) continue;
      const existing = JSON.parse(raw) as PengajuanPengunduranDiri;
      if (existing.id_pengajuan === item.id_pengajuan) {
        window.localStorage.setItem(k, JSON.stringify(item));
      }
    }
  } catch {
    // Abaikan kegagalan sinkronisasi sekunder
  }
}

/**
 * Menyusun `RingkasanKeuanganPengunduranDiri` dari endpoint simpanan anggota (S8),
 * atau fallback mock berlabel "contoh data mock" bila S8 belum tersedia.
 */
export async function bangunRingkasanKeuanganAnggota(params: {
  accessToken: string | null;
  idKoperasi: number;
  idAnggota: number;
  jabatanAktif: string[];
}): Promise<RingkasanKeuanganPengunduranDiri> {
  const { accessToken, idKoperasi, idAnggota, jabatanAktif } = params;

  if (!accessToken) {
    return buatRingkasanKeuanganMock(jabatanAktif);
  }

  try {
    const res = await fetch(
      `${API_BASE_URL}/koperasi/${idKoperasi}/anggota/${idAnggota}/simpanan`,
      {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        cache: "no-store",
      },
    );

    if (res.ok) {
      const json = (await res.json()) as SimpananAnggotaApiResponse;
      if (json.success && json.data) {
        const data = json.data;
        const semuaTagihan = data.tagihan ?? data.tagihan_outstanding ?? [];

        const simpananPokokTerbayar = semuaTagihan
          .filter((t) => t.jenis_simpanan === "Pokok")
          .reduce((acc, t) => acc + t.terbayar, 0);

        const simpananWajibTerbayar = semuaTagihan
          .filter((t) => t.jenis_simpanan === "Wajib")
          .reduce((acc, t) => acc + t.terbayar, 0);

        const saldoSukarela = data.saldo_sukarela?.saldo ?? 0;
        const totalSimpanan =
          simpananPokokTerbayar + simpananWajibTerbayar + saldoSukarela;

        const rincianKewajiban: RincianKewajibanAnggota[] = (
          data.tagihan_outstanding ?? []
        )
          .filter((t) => t.sisa > 0 && t.status !== "Lunas")
          .map((t) => ({
            id_kewajiban:
              t.no_tagihan || `INV-${t.jenis_simpanan}-${t.periode}-${t.id_tagihan}`,
            kategori:
              t.jenis_simpanan === "Pokok"
                ? "Simpanan Pokok"
                : "Tunggakan Simpanan Wajib",
            deskripsi: `Simpanan ${t.jenis_simpanan} — Periode ${t.periode}`,
            periode: t.periode,
            nominal_sisa: t.sisa,
            status: t.status,
          }));

        const totalTunggakanSimpanan = data.total_tunggakan ?? 0;
        const totalKewajibanLain = 0;
        const totalSeluruhKewajiban =
          totalTunggakanSimpanan + totalKewajibanLain;

        return {
          is_mock: false,
          simpanan_pokok_terbayar: simpananPokokTerbayar,
          simpanan_wajib_terbayar: simpananWajibTerbayar,
          saldo_simpanan_sukarela: saldoSukarela,
          shu_belum_diambil: null,
          total_simpanan_tercatat: totalSimpanan,
          total_tunggakan_simpanan: totalTunggakanSimpanan,
          total_kewajiban_lain: totalKewajibanLain,
          total_seluruh_kewajiban: totalSeluruhKewajiban,
          estimasi_hak_bersih: Math.max(
            0,
            totalSimpanan - totalSeluruhKewajiban,
          ),
          rincian_kewajiban: rincianKewajiban,
          jabatan_aktif: jabatanAktif,
        };
      }
    }
  } catch {
    // Gunakan fallback mock di bawah
  }

  return buatRingkasanKeuanganMock(jabatanAktif);
}

export function buatRingkasanKeuanganMock(
  jabatanAktif: string[],
): RingkasanKeuanganPengunduranDiri {
  const pokok = 500000;
  const wajib = 350000;
  const sukarela = 4250000;
  const tunggakan = 400000;
  const totalSimpanan = pokok + wajib + sukarela;

  return {
    is_mock: true,
    simpanan_pokok_terbayar: pokok,
    simpanan_wajib_terbayar: wajib,
    saldo_simpanan_sukarela: sukarela,
    shu_belum_diambil: null,
    total_simpanan_tercatat: totalSimpanan,
    total_tunggakan_simpanan: tunggakan,
    total_kewajiban_lain: 0,
    total_seluruh_kewajiban: tunggakan,
    estimasi_hak_bersih: Math.max(0, totalSimpanan - tunggakan),
    rincian_kewajiban: [
      {
        id_kewajiban: "MOCK-INV-SW-2026-11",
        kategori: "Tunggakan Simpanan Wajib",
        deskripsi: "Simpanan Wajib — Periode November 2026 (contoh data mock)",
        periode: "November 2026",
        nominal_sisa: 150000,
        status: "Belum Dibayar",
      },
      {
        id_kewajiban: "MOCK-INV-SW-2026-10",
        kategori: "Tunggakan Simpanan Wajib",
        deskripsi: "Simpanan Wajib — Periode Oktober 2026 (contoh data mock)",
        periode: "Oktober 2026",
        nominal_sisa: 100000,
        status: "Dibayar Sebagian",
      },
      {
        id_kewajiban: "MOCK-INV-SW-2026-09",
        kategori: "Tunggakan Simpanan Wajib",
        deskripsi: "Simpanan Wajib — Periode September 2026 (contoh data mock)",
        periode: "September 2026",
        nominal_sisa: 150000,
        status: "Jatuh Tempo",
      },
    ],
    jabatan_aktif: jabatanAktif,
  };
}

/**
 * Mengambil konteks pengunduran diri (ketentuan AD/ART, ringkasan keuangan, dan
 * status pengajuan terkini). Mencoba `GET /me/pengunduran-diri` terlebih dahulu,
 * lalu fallback ke data simpanan riil + mock ketentuan AD/ART berlabel jelas.
 */
export async function fetchKonteksPengunduranDiri(params: {
  accessToken: string | null;
  idUser?: number | null;
  idKoperasi: number;
  idAnggota: number;
  noAnggota: string;
  jabatanAktif: string[];
}): Promise<KonteksPengunduranDiri> {
  const {
    accessToken,
    idUser,
    idKoperasi,
    idAnggota,
    noAnggota,
    jabatanAktif,
  } = params;

  if (accessToken) {
    try {
      const res = await fetch(`${API_BASE_URL}/me/pengunduran-diri`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        cache: "no-store",
      });

      if (res.ok) {
        const json = (await res.json()) as {
          success?: boolean;
          data?: Partial<KonteksPengunduranDiri>;
        };
        if (
          json.success &&
          json.data?.ketentuan &&
          json.data?.ringkasan_keuangan
        ) {
          return {
            ketentuan: json.data.ketentuan,
            ringkasan_keuangan: json.data.ringkasan_keuangan,
            pengajuan_terkini: json.data.pengajuan_terkini ?? null,
          };
        }
      }
    } catch {
      // Fallback ke komposisi data simpanan + mock ketentuan AD/ART
    }
  }

  const ringkasanKeuangan = await bangunRingkasanKeuanganAnggota({
    accessToken,
    idKoperasi,
    idAnggota,
    jabatanAktif,
  });

  const pengajuanLokal = bacaPengajuanLokal(idUser, noAnggota);

  return {
    ketentuan: MOCK_KETENTUAN_PENGUNDURAN_DIRI,
    ringkasan_keuangan: ringkasanKeuangan,
    pengajuan_terkini: pengajuanLokal,
  };
}

/**
 * Mengirim pengajuan pengunduran diri anggota.
 * Hasilnya mengubah status pengajuan menjadi `"Diajukan"` dan mencatat pengiriman
 * notifikasi ke Pengurus sesuai Flowchart.
 */
export async function submitPengajuanPengunduranDiri(params: {
  accessToken: string | null;
  idUser?: number | null;
  idAnggota: number;
  input: InputFormPengunduranDiri;
  ketentuan: KetentuanPengunduranDiri;
}): Promise<PengajuanPengunduranDiriApiResponse> {
  const { accessToken, idUser, idAnggota, input, ketentuan } = params;

  const hasilValidasi = validasiFormPengunduranDiri(input, ketentuan);
  if (!hasilValidasi.valid) {
    return {
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message:
          "Mohon lengkapi seluruh alasan, dokumen wajib, dan pernyataan persetujuan.",
      },
    };
  }

  const daftarDokumen: BerkasPengunduranDiri[] = ketentuan.dokumen_wajib
    .map((syarat) => input.dokumen_terunggah[syarat.kode])
    .filter((b): b is BerkasPengunduranDiri => Boolean(b));

  if (accessToken) {
    try {
      const res = await fetch(`${API_BASE_URL}/me/pengunduran-diri`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          id_anggota: idAnggota,
          no_anggota: input.no_anggota,
          tanggal_pengajuan: input.tanggal_pengajuan,
          alasan: input.alasan.trim(),
          pernyataan_disetujui: input.pernyataan_disetujui,
          dokumen: daftarDokumen,
        }),
      });

      if (res.ok) {
        const json = (await res.json()) as PengajuanPengunduranDiriApiResponse;
        if (json.success && json.data) {
          simpanPengajuanLokal(json.data, idUser, input.no_anggota);
          return json;
        }
      }
    } catch {
      // Gunakan fallback lokal berlabel mock bila endpoint belum tersedia
    }
  }

  const sekarangIso = new Date().toISOString();
  const pengajuanBaru: PengajuanPengunduranDiri = {
    id_pengajuan: `RESIGN-${input.tanggal_pengajuan.replace(/-/g, "")}-${String(
      idAnggota || 1,
    ).padStart(4, "0")}`,
    id_anggota: idAnggota,
    no_anggota: input.no_anggota,
    nama_anggota: input.nama_anggota,
    tanggal_pengajuan: input.tanggal_pengajuan,
    alasan: input.alasan.trim(),
    status: "Diajukan",
    pernyataan_disetujui: true,
    dokumen: daftarDokumen,
    catatan_pengurus:
      "Notifikasi pengajuan telah dikirim ke Pengurus. Menunggu pemeriksaan berkas dan catatan keuangan (Flow 26).",
    diperbarui_pada: sekarangIso,
    is_mock: true,
  };

  simpanPengajuanLokal(pengajuanBaru, idUser, input.no_anggota);

  return {
    success: true,
    data: pengajuanBaru,
  };
}

/**
 * Membatalkan pengajuan pengunduran diri sebelum diproses oleh Pengurus
 * (sesuai cabang Flowchart: "Anggota membatalkan sebelum diproses? -> Ya -> Status Dibatalkan").
 */
export async function batalkanPengajuanPengunduranDiri(params: {
  accessToken: string | null;
  idUser?: number | null;
  pengajuan: PengajuanPengunduranDiri;
}): Promise<PengajuanPengunduranDiriApiResponse> {
  const { accessToken, idUser, pengajuan } = params;

  if (!dapatMembatalkanPengajuan(pengajuan)) {
    return {
      success: false,
      error: {
        code: "CANNOT_CANCEL",
        message:
          "Pengajuan tidak dapat dibatalkan karena sudah mulai ditinjau atau diproses oleh Pengurus.",
      },
    };
  }

  if (accessToken && !pengajuan.is_mock) {
    try {
      const res = await fetch(
        `${API_BASE_URL}/me/pengunduran-diri/${encodeURIComponent(
          pengajuan.id_pengajuan,
        )}/batal`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${accessToken}`,
          },
        },
      );

      if (res.ok) {
        const json = (await res.json()) as PengajuanPengunduranDiriApiResponse;
        if (json.success && json.data) {
          simpanPengajuanLokal(json.data, idUser, pengajuan.no_anggota);
          return json;
        }
      }
    } catch {
      // Fallback ke pembatalan lokal
    }
  }

  const dibatalkan: PengajuanPengunduranDiri = {
    ...pengajuan,
    status: "Dibatalkan",
    catatan_pengurus:
      "Pengajuan pengunduran diri telah dibatalkan oleh anggota sebelum diproses Pengurus.",
    diperbarui_pada: new Date().toISOString(),
  };

  simpanPengajuanLokal(dibatalkan, idUser, pengajuan.no_anggota);

  return {
    success: true,
    data: dibatalkan,
  };
}

/* ============================================================================
 * 5. ALUR PENGURUS — FLOW 26 (EVALUASI, SETTLEMENT, & AKSI PENGURUS)
 * ============================================================================ */

/**
 * Mengevaluasi dua diamond prasyarat pada Flow 26 sebelum Pengurus dapat
 * menyusun Berita Acara / menyetujui pengunduran diri:
 * 1. "Ada kewajiban belum lunas? Tunggakan simpanan wajib atau tagihan lain"
 * 2. "Anggota masih memegang jabatan aktif?"
 */
export function evaluasiPrasyaratFlow26(
  pengajuan: PengajuanPengunduranDiri,
): EvaluasiPrasyaratFlow26 {
  const keuangan = pengajuan.ringkasan_keuangan;
  const totalKewajiban = keuangan?.total_seluruh_kewajiban ?? 0;
  const jabatanAktif = keuangan?.jabatan_aktif ?? [];

  const kewajibanLunas = totalKewajiban <= 0;
  const jabatanAktifBersih = jabatanAktif.length === 0;
  const penghambat: string[] = [];

  if (!kewajibanLunas) {
    penghambat.push(
      "Masih terdapat tunggakan simpanan wajib atau kewajiban lain yang belum lunas.",
    );
  }
  if (!jabatanAktifBersih) {
    penghambat.push(
      `Anggota masih memegang jabatan aktif (${jabatanAktif.join(", ")}) yang harus diakhiri dulu (Flow 12).`,
    );
  }

  const siapBuatBeritaAcara = kewajibanLunas && jabatanAktifBersih;
  const siapDisetujui =
    siapBuatBeritaAcara && Boolean(pengajuan.berita_acara_dibuat && pengajuan.penyelesaian);

  return {
    kewajiban_lunas: kewajibanLunas,
    jabatan_aktif_bersih: jabatanAktifBersih,
    siap_buat_berita_acara: siapBuatBeritaAcara,
    siap_disetujui: siapDisetujui,
    penghambat,
  };
}

/**
 * Menghitung Lembar Penyelesaian (settlement) sesuai Flow 26:
 * Simpanan Pokok + Simpanan Wajib + Simpanan Sukarela + SHU yang belum diambil
 * dikurangi potongan kewajiban (bila ada).
 */
export function hitungSettlementPengunduranDiri(params: {
  ringkasan: RingkasanKeuanganPengunduranDiri;
  shuBelumDiambil?: number;
  noBeritaAcara: string;
  tanggalPenyelesaian: string;
}): InfoPenyelesaianPengunduranDiri {
  const { ringkasan, shuBelumDiambil = 0, noBeritaAcara, tanggalPenyelesaian } =
    params;

  const shuValid = Math.max(0, Number.isFinite(shuBelumDiambil) ? shuBelumDiambil : 0);
  const pokok = Math.max(0, ringkasan.simpanan_pokok_terbayar);
  const wajib = Math.max(0, ringkasan.simpanan_wajib_terbayar);
  const sukarela = Math.max(0, ringkasan.saldo_simpanan_sukarela);
  const totalHak = pokok + wajib + sukarela + shuValid;
  const totalPotongan = Math.max(0, ringkasan.total_seluruh_kewajiban);
  const bersih = Math.max(0, totalHak - totalPotongan);

  return {
    no_berita_acara: noBeritaAcara.trim(),
    tanggal_penyelesaian: tanggalPenyelesaian,
    simpanan_pokok: pokok,
    simpanan_wajib: wajib,
    simpanan_sukarela: sukarela,
    shu_belum_diambil: shuValid,
    total_hak_simpanan: totalHak,
    total_potongan_kewajiban: totalPotongan,
    nominal_pencairan_bersih: bersih,
    metode_pencairan: null,
    no_bukti_pencairan: null,
    nama_file_bukti_pencairan: null,
    tanggal_keluar_resmi: null,
  };
}

/** Validasi wajib isi alasan saat Pengurus menolak pengajuan (Flow 26). */
export function validasiPenolakanPengunduranDiri(
  payload: PayloadTolakPengunduranDiri,
): string | null {
  const alasan = payload.alasan_penolakan.trim();
  if (!alasan) {
    return "Alasan penolakan wajib diisi agar anggota mengetahui dasar penolakan.";
  }
  if (alasan.length < 10) {
    return "Alasan penolakan minimal 10 karakter.";
  }
  return null;
}

/** Validasi pencairan simpanan saat Pengurus menyetujui pengajuan (Flow 26). */
export function validasiPersetujuanPengunduranDiri(
  payload: PayloadSetujuiPengunduranDiri,
): string | null {
  if (payload.metode_pencairan !== "Tunai" && payload.metode_pencairan !== "Transfer") {
    return "Pilih metode pencairan simpanan: Tunai atau Transfer.";
  }
  if (!payload.nama_file_bukti_pencairan.trim()) {
    return "Bukti pencairan / kuitansi simpanan wajib diunggah sebelum menyetujui.";
  }
  return null;
}

/** Contoh data mock antrean pengajuan pengunduran diri di Dashboard Pengurus. */
export const MOCK_DAFTAR_PENGAJUAN_PENGURUS: PengajuanPengunduranDiri[] = [
  {
    id_pengajuan: "RESIGN-20261120-0007",
    id_anggota: 7,
    no_anggota: "KSP-2026-0007",
    nama_anggota: "Rina Kartika Dewi (contoh data mock)",
    tanggal_pengajuan: "2026-11-20",
    alasan:
      "Pindah tugas kerja ke luar pulau sehingga tidak dapat lagi aktif mengikuti kegiatan koperasi (contoh data mock).",
    status: "Diajukan",
    pernyataan_disetujui: true,
    dokumen: [
      {
        kode_dokumen: "surat_permohonan",
        nama_syarat: "Surat Permohonan Pengunduran Diri",
        nama_file: "surat_pengunduran_rina.pdf",
        ukuran_byte: 215 * 1024,
        mime_type: "application/pdf",
        diunggah_pada: "2026-11-20T09:15:00Z",
      },
      {
        kode_dokumen: "foto_ktp",
        nama_syarat: "Foto / Scan KTP",
        nama_file: "ktp_rina.jpg",
        ukuran_byte: 420 * 1024,
        mime_type: "image/jpeg",
        diunggah_pada: "2026-11-20T09:15:30Z",
      },
      {
        kode_dokumen: "bukti_kepemilikan_simpanan",
        nama_syarat: "Bukti Kepemilikan Simpanan / Buku Anggota",
        nama_file: "buku_simpanan_rina.pdf",
        ukuran_byte: 310 * 1024,
        mime_type: "application/pdf",
        diunggah_pada: "2026-11-20T09:16:00Z",
      },
    ],
    ringkasan_keuangan: buatRingkasanKeuanganMock(["Sekretaris Unit"]),
    catatan_pengurus:
      "Pengajuan baru masuk. Belum ditinjau oleh Pengurus (contoh data mock).",
    diperbarui_pada: "2026-11-20T09:16:00Z",
    is_mock: true,
  },
  {
    id_pengajuan: "RESIGN-20261118-0012",
    id_anggota: 12,
    no_anggota: "KSP-2026-0012",
    nama_anggota: "Hendra Wijaya (contoh data mock)",
    tanggal_pengajuan: "2026-11-18",
    alasan:
      "Memasuki masa pensiun dan berencana menetap di kampung halaman (contoh data mock).",
    status: "Ditinjau",
    pernyataan_disetujui: true,
    dokumen: [
      {
        kode_dokumen: "surat_permohonan",
        nama_syarat: "Surat Permohonan Pengunduran Diri",
        nama_file: "surat_permohonan_hendra.pdf",
        ukuran_byte: 188 * 1024,
        mime_type: "application/pdf",
        diunggah_pada: "2026-11-18T14:20:00Z",
      },
      {
        kode_dokumen: "foto_ktp",
        nama_syarat: "Foto / Scan KTP",
        nama_file: "ktp_hendra.png",
        ukuran_byte: 512 * 1024,
        mime_type: "image/png",
        diunggah_pada: "2026-11-18T14:21:00Z",
      },
      {
        kode_dokumen: "bukti_kepemilikan_simpanan",
        nama_syarat: "Bukti Kepemilikan Simpanan / Buku Anggota",
        nama_file: "bukti_simpanan_hendra.pdf",
        ukuran_byte: 290 * 1024,
        mime_type: "application/pdf",
        diunggah_pada: "2026-11-18T14:22:00Z",
      },
    ],
    ringkasan_keuangan: {
      is_mock: true,
      simpanan_pokok_terbayar: 500000,
      simpanan_wajib_terbayar: 1800000,
      saldo_simpanan_sukarela: 2500000,
      shu_belum_diambil: 350000,
      total_simpanan_tercatat: 4800000,
      total_tunggakan_simpanan: 0,
      total_kewajiban_lain: 0,
      total_seluruh_kewajiban: 0,
      estimasi_hak_bersih: 4800000,
      rincian_kewajiban: [],
      jabatan_aktif: [],
    },
    catatan_pengurus:
      "Berkas lengkap, kewajiban lunas, tidak ada jabatan aktif. Siap dibuat Berita Acara Penyelesaian (contoh data mock).",
    diperbarui_pada: "2026-11-19T10:00:00Z",
    is_mock: true,
  },
];

/**
 * Hasil pemuatan antrean pengunduran diri untuk Dashboard Pengurus.
 *
 * `success: false` berarti backend menolak atau tidak terjangkau. Pemanggil
 * wajib menampilkan galat dan tidak boleh merender antrean yang bisa ditinjau,
 * supaya 403 dari `GET /pengunduran-diri` tidak berubah menjadi daftar palsu.
 * `is_mock: true` hanya menandai simulasi lokal saat pemanggil belum memiliki
 * token (mode pengembangan), bukan pengganti kegagalan server.
 */
export type HasilDaftarPengunduranDiriPengurus =
  | { success: true; is_mock: boolean; data: PengajuanPengunduranDiri[] }
  | {
      success: false;
      is_mock: false;
      error: { code: string; message: string };
    };

function galatJaringan(message: string) {
  return {
    success: false as const,
    is_mock: false as const,
    error: { code: "NETWORK_ERROR", message },
  };
}

/**
 * Mengambil seluruh daftar pengajuan pengunduran diri untuk Dashboard Pengurus
 * melalui `GET /pengunduran-diri`.
 *
 * Backend sudah lengkap, sehingga kegagalan server (403/500/jaringan) dikembalikan
 * apa adanya. Sebelumnya fungsi ini menyuntikkan contoh data mock dan
 * menyimpannya ke localStorage, lalu melaporkannya sebagai antrean yang sah —
 * pengurus bisa "meninjau" data palsu tanpa satu pun aksi tersimpan ke server.
 */
export async function fetchDaftarPengunduranDiriPengurus(
  accessToken: string | null,
): Promise<HasilDaftarPengunduranDiriPengurus> {
  // Tanpa token tidak ada otorisasi untuk membaca antrean server. Kembalikan
  // antrean lokal apa adanya (bisa kosong) sebagai mode pengembangan; ini tidak
  // pernah dilaporkan sebagai hasil server.
  if (!accessToken) {
    return { success: true, is_mock: true, data: bacaDaftarPengajuanLokal() };
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}/pengunduran-diri`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      cache: "no-store",
    });
  } catch {
    return galatJaringan(
      "Tidak dapat menghubungi server. Periksa koneksi lalu muat ulang antrean.",
    );
  }

  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }

  if (res.ok) {
    const payload = json as {
      success?: boolean;
      data?: PengajuanPengunduranDiri[];
      error?: { code?: string; message?: string };
    } | null;
    if (payload?.success && Array.isArray(payload.data)) {
      return { success: true, is_mock: false, data: payload.data };
    }
    return {
      success: false,
      is_mock: false,
      error: {
        code: payload?.error?.code ?? "INVALID_RESPONSE",
        message:
          payload?.error?.message ??
          "Server mengembalikan respons yang tidak dikenali.",
      },
    };
  }

  const galat = (json as { error?: { code?: string; message?: string } } | null)
    ?.error;
  if (res.status === 403) {
    return {
      success: false,
      is_mock: false,
      error: {
        code: galat?.code ?? "FORBIDDEN",
        message:
          galat?.message ??
          "Akun Anda tidak memiliki wewenang meninjau pengunduran diri anggota.",
      },
    };
  }
  return {
    success: false,
    is_mock: false,
    error: {
      code: galat?.code ?? `HTTP_${res.status}`,
      message:
        galat?.message ??
        `Gagal mengambil antrean pengunduran diri (status ${res.status}).`,
    },
  };
}

/**
 * Hasil pengiriman aksi pengurus ke server.
 * - `server`: backend menjawab sukses, `data` adalah record terbaru.
 * - `failed`: pengguna terautentikasi tetapi server menolak/gagal; pemanggil
 *   wajib meneruskan galat ini dan tidak boleh mengubah state lokal.
 * - `local`: tidak ada token atau baris hasil mock, jadi alur simulasi lokal
 *   (mode pengembangan) yang dipakai.
 */
type HasilAksiPengurusKeServer =
  | { status: "server"; data: PengajuanPengunduranDiri }
  | { status: "failed"; error: { code: string; message: string } }
  | { status: "local" };

async function kirimAksiPengurusKeServer(
  accessToken: string | null,
  pengajuan: PengajuanPengunduranDiri,
  subPath: string,
  body?: unknown,
): Promise<HasilAksiPengurusKeServer> {
  if (!accessToken || pengajuan.is_mock) return { status: "local" };

  let res: Response;
  try {
    res = await fetch(
      `${API_BASE_URL}/pengunduran-diri/${encodeURIComponent(
        pengajuan.id_pengajuan,
      )}/${subPath}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      },
    );
  } catch {
    return {
      status: "failed",
      error: {
        code: "NETWORK_ERROR",
        message:
          "Tidak dapat menghubungi server. Aksi belum tersimpan; periksa koneksi lalu coba lagi.",
      },
    };
  }

  let json: PengajuanPengunduranDiriApiResponse | null = null;
  try {
    json = (await res.json()) as PengajuanPengunduranDiriApiResponse;
  } catch {
    json = null;
  }

  if (res.ok && json?.success && json.data) {
    return { status: "server", data: json.data };
  }

  const galat = json && !json.success ? json.error : undefined;
  return {
    status: "failed",
    error: {
      code: galat?.code ?? `HTTP_${res.status}`,
      message:
        galat?.message ??
        `Aksi pengunduran diri gagal diproses server (status ${res.status}).`,
    },
  };
}

/** Flow 26 Tahap 1: Pengurus membuka & meninjau pengajuan -> Status `Ditinjau`. */
export async function mulaiTinjauPengunduranDiri(params: {
  accessToken: string | null;
  pengajuan: PengajuanPengunduranDiri;
}): Promise<PengajuanPengunduranDiriApiResponse> {
  const { accessToken, pengajuan } = params;
  if (pengajuan.status !== "Diajukan") {
    return {
      success: false,
      error: {
        code: "INVALID_STATUS",
        message: "Hanya pengajuan berstatus 'Diajukan' yang dapat mulai ditinjau.",
      },
    };
  }

  const dariServer = await kirimAksiPengurusKeServer(
    accessToken,
    pengajuan,
    "tinjau",
  );
  if (dariServer.status === "failed") return { success: false, error: dariServer.error };
  if (dariServer.status === "server") {
    upsertKeDaftarPengajuanLokal(dariServer.data);
    return { success: true, data: dariServer.data };
  }

  const terbarui: PengajuanPengunduranDiri = {
    ...pengajuan,
    status: "Ditinjau",
    ringkasan_keuangan:
      pengajuan.ringkasan_keuangan ?? buatRingkasanKeuanganMock([]),
    catatan_pengurus:
      "Pengurus sedang meninjau berkas permohonan dan memeriksa catatan keuangan anggota.",
    diperbarui_pada: new Date().toISOString(),
  };
  upsertKeDaftarPengajuanLokal(terbarui);
  return { success: true, data: terbarui };
}

/** Flow 26: Pengurus mengirim pemberitahuan kewajiban + rincian ke anggota. */
export async function kirimPemberitahuanKewajibanPengurus(params: {
  accessToken: string | null;
  pengajuan: PengajuanPengunduranDiri;
  pesanPemberitahuan: string;
}): Promise<PengajuanPengunduranDiriApiResponse> {
  const { accessToken, pengajuan, pesanPemberitahuan } = params;
  const pesan = pesanPemberitahuan.trim();
  if (!pesan) {
    return {
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Rincian pesan pemberitahuan kewajiban wajib diisi.",
      },
    };
  }

  const dariServer = await kirimAksiPengurusKeServer(
    accessToken,
    pengajuan,
    "kewajiban",
    { pesan_pemberitahuan: pesan },
  );
  if (dariServer.status === "failed") return { success: false, error: dariServer.error };
  if (dariServer.status === "server") {
    upsertKeDaftarPengajuanLokal(dariServer.data);
    return { success: true, data: dariServer.data };
  }

  const terbarui: PengajuanPengunduranDiri = {
    ...pengajuan,
    status: "Menunggu_Pelunasan",
    pemberitahuan_kewajiban: pesan,
    catatan_pengurus:
      "Pemberitahuan kewajiban beserta rincian tunggakan telah dikirim ke anggota.",
    diperbarui_pada: new Date().toISOString(),
  };
  upsertKeDaftarPengajuanLokal(terbarui);
  return { success: true, data: terbarui };
}

/** Flow 26 (integrasi Flow 17): Pengurus mencatat pelunasan kewajiban anggota -> kembali ke pemeriksaan `Ditinjau`. */
export async function catatPelunasanKewajibanPengurus(params: {
  accessToken: string | null;
  pengajuan: PengajuanPengunduranDiri;
}): Promise<PengajuanPengunduranDiriApiResponse> {
  const { accessToken, pengajuan } = params;

  const dariServer = await kirimAksiPengurusKeServer(
    accessToken,
    pengajuan,
    "lunasi-kewajiban",
  );
  if (dariServer.status === "failed") return { success: false, error: dariServer.error };
  if (dariServer.status === "server") {
    upsertKeDaftarPengajuanLokal(dariServer.data);
    return { success: true, data: dariServer.data };
  }

  const keuanganLama =
    pengajuan.ringkasan_keuangan ?? buatRingkasanKeuanganMock([]);
  const keuanganLunas: RingkasanKeuanganPengunduranDiri = {
    ...keuanganLama,
    simpanan_wajib_terbayar:
      keuanganLama.simpanan_wajib_terbayar + keuanganLama.total_tunggakan_simpanan,
    total_simpanan_tercatat:
      keuanganLama.total_simpanan_tercatat + keuanganLama.total_tunggakan_simpanan,
    total_tunggakan_simpanan: 0,
    total_kewajiban_lain: 0,
    total_seluruh_kewajiban: 0,
    estimasi_hak_bersih:
      keuanganLama.total_simpanan_tercatat + keuanganLama.total_tunggakan_simpanan,
    rincian_kewajiban: [],
  };

  const terbarui: PengajuanPengunduranDiri = {
    ...pengajuan,
    status: "Ditinjau",
    ringkasan_keuangan: keuanganLunas,
    pemberitahuan_kewajiban: null,
    catatan_pengurus:
      "Pelunasan kewajiban telah dicatat oleh Pengurus (Flow 17). Pemeriksaan keuangan kini bersih.",
    diperbarui_pada: new Date().toISOString(),
  };
  upsertKeDaftarPengajuanLokal(terbarui);
  return { success: true, data: terbarui };
}

/** Flow 26 (integrasi Flow 12): Pengurus mengakhiri jabatan aktif anggota terlebih dahulu. */
export async function akhiriJabatanAktifPengunduranDiri(params: {
  accessToken: string | null;
  pengajuan: PengajuanPengunduranDiri;
}): Promise<PengajuanPengunduranDiriApiResponse> {
  const { accessToken, pengajuan } = params;

  const dariServer = await kirimAksiPengurusKeServer(
    accessToken,
    pengajuan,
    "akhiri-jabatan",
  );
  if (dariServer.status === "failed") return { success: false, error: dariServer.error };
  if (dariServer.status === "server") {
    upsertKeDaftarPengajuanLokal(dariServer.data);
    return { success: true, data: dariServer.data };
  }

  const keuanganLama =
    pengajuan.ringkasan_keuangan ?? buatRingkasanKeuanganMock([]);
  const jabatanSelesai = keuanganLama.jabatan_aktif.join(", ");

  const terbarui: PengajuanPengunduranDiri = {
    ...pengajuan,
    ringkasan_keuangan: {
      ...keuanganLama,
      jabatan_aktif: [],
    },
    catatan_pengurus: `Jabatan aktif (${jabatanSelesai || "Pengurus"}) telah diakhiri (Flow 12). Siap menyusun Berita Acara Penyelesaian.`,
    diperbarui_pada: new Date().toISOString(),
  };
  upsertKeDaftarPengajuanLokal(terbarui);
  return { success: true, data: terbarui };
}

/** Flow 26: Sistem hitung penyelesaian & Pengurus buat Berita Acara / Lembar Penyelesaian (settlement). */
export async function buatBeritaAcaraPengunduranDiri(params: {
  accessToken: string | null;
  pengajuan: PengajuanPengunduranDiri;
  shuBelumDiambil: number;
  noBeritaAcara: string;
}): Promise<PengajuanPengunduranDiriApiResponse> {
  const { accessToken, pengajuan, shuBelumDiambil, noBeritaAcara } = params;
  const evaluasi = evaluasiPrasyaratFlow26(pengajuan);
  if (!evaluasi.siap_buat_berita_acara) {
    return {
      success: false,
      error: {
        code: "PREREQUISITE_NOT_MET",
        message: evaluasi.penghambat.join(" "),
      },
    };
  }
  if (!noBeritaAcara.trim()) {
    return {
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Nomor Berita Acara / Lembar Penyelesaian wajib diisi.",
      },
    };
  }

  const keuangan = pengajuan.ringkasan_keuangan ?? buatRingkasanKeuanganMock([]);
  const hariIni = new Date().toISOString().slice(0, 10);
  const settlement = hitungSettlementPengunduranDiri({
    ringkasan: keuangan,
    shuBelumDiambil,
    noBeritaAcara,
    tanggalPenyelesaian: hariIni,
  });

  const dariServer = await kirimAksiPengurusKeServer(
    accessToken,
    pengajuan,
    "berita-acara",
    settlement,
  );
  if (dariServer.status === "failed") return { success: false, error: dariServer.error };
  if (dariServer.status === "server") {
    upsertKeDaftarPengajuanLokal(dariServer.data);
    return { success: true, data: dariServer.data };
  }

  const terbarui: PengajuanPengunduranDiri = {
    ...pengajuan,
    berita_acara_dibuat: true,
    penyelesaian: settlement,
    catatan_pengurus: `Berita Acara / Lembar Penyelesaian (${settlement.no_berita_acara}) telah disusun. Siap untuk keputusan persetujuan dan pencairan simpanan.`,
    diperbarui_pada: new Date().toISOString(),
  };
  upsertKeDaftarPengajuanLokal(terbarui);
  return { success: true, data: terbarui };
}

/**
 * Flow 26: Pengurus menyetujui pengunduran diri -> Pencairan simpanan (Tunai/Transfer + bukti),
 * Catat Dana Keluar (Flow 22), Kuitansi, Status anggota Berhenti + tanggal_keluar,
 * Nama dicoret dari Buku Daftar Anggota (riwayat tetap tersimpan), Notifikasi + Audit Log.
 */
export async function setujuiPengunduranDiriPengurus(params: {
  accessToken: string | null;
  pengajuan: PengajuanPengunduranDiri;
  payload: PayloadSetujuiPengunduranDiri;
}): Promise<PengajuanPengunduranDiriApiResponse> {
  const { accessToken, pengajuan, payload } = params;

  const evaluasi = evaluasiPrasyaratFlow26(pengajuan);
  if (!evaluasi.siap_disetujui) {
    return {
      success: false,
      error: {
        code: "PREREQUISITE_NOT_MET",
        message:
          evaluasi.penghambat.length > 0
            ? evaluasi.penghambat.join(" ")
            : "Buat Berita Acara / Lembar Penyelesaian (settlement) terlebih dahulu sebelum menyetujui.",
      },
    };
  }

  const galat = validasiPersetujuanPengunduranDiri(payload);
  if (galat) {
    return {
      success: false,
      error: { code: "VALIDATION_ERROR", message: galat },
    };
  }

  const dariServer = await kirimAksiPengurusKeServer(
    accessToken,
    pengajuan,
    "setujui",
    payload,
  );
  if (dariServer.status === "failed") return { success: false, error: dariServer.error };
  if (dariServer.status === "server") {
    upsertKeDaftarPengajuanLokal(dariServer.data);
    return { success: true, data: dariServer.data };
  }

  const tanggalKeluar =
    payload.tanggal_keluar_resmi || new Date().toISOString().slice(0, 10);
  const noBukti =
    payload.no_bukti_pencairan?.trim() ||
    `KW-CAIR/${tanggalKeluar.replace(/-/g, "")}/${String(
      pengajuan.id_anggota,
    ).padStart(4, "0")}`;

  const terbarui: PengajuanPengunduranDiri = {
    ...pengajuan,
    status: "Disetujui",
    penyelesaian: {
      ...(pengajuan.penyelesaian as InfoPenyelesaianPengunduranDiri),
      metode_pencairan: payload.metode_pencairan,
      no_bukti_pencairan: noBukti,
      nama_file_bukti_pencairan: payload.nama_file_bukti_pencairan,
      tanggal_keluar_resmi: tanggalKeluar,
      catatan_buku_koperasi:
        "Dana keluar dicatat di Buku Koperasi (Flow 22), status anggota diperbarui menjadi Berhenti pada Buku Daftar Anggota (riwayat tersimpan), peran Anggota dilepas, notifikasi & audit log tercatat.",
    },
    catatan_pengurus:
      payload.catatan_pengurus?.trim() ||
      `Pengunduran diri disetujui. Simpanan dicairkan melalui ${payload.metode_pencairan} (${noBukti}). Status anggota resmi Berhenti per ${tanggalKeluar}.`,
    diperbarui_pada: new Date().toISOString(),
  };
  upsertKeDaftarPengajuanLokal(terbarui);
  return { success: true, data: terbarui };
}

/** Flow 26: Pengurus menolak pengunduran diri (wajib isi alasan) -> Status `Ditolak` + notifikasi ke anggota. */
export async function tolakPengunduranDiriPengurus(params: {
  accessToken: string | null;
  pengajuan: PengajuanPengunduranDiri;
  payload: PayloadTolakPengunduranDiri;
}): Promise<PengajuanPengunduranDiriApiResponse> {
  const { accessToken, pengajuan, payload } = params;
  const galat = validasiPenolakanPengunduranDiri(payload);
  if (galat) {
    return {
      success: false,
      error: { code: "VALIDATION_ERROR", message: galat },
    };
  }

  const dariServer = await kirimAksiPengurusKeServer(
    accessToken,
    pengajuan,
    "tolak",
    payload,
  );
  if (dariServer.status === "failed") return { success: false, error: dariServer.error };
  if (dariServer.status === "server") {
    upsertKeDaftarPengajuanLokal(dariServer.data);
    return { success: true, data: dariServer.data };
  }

  const terbarui: PengajuanPengunduranDiri = {
    ...pengajuan,
    status: "Ditolak",
    alasan_penolakan: payload.alasan_penolakan.trim(),
    catatan_pengurus:
      "Pengajuan pengunduran diri ditolak oleh Pengurus. Notifikasi beserta alasan penolakan telah dikirim ke anggota.",
    diperbarui_pada: new Date().toISOString(),
  };
  upsertKeDaftarPengajuanLokal(terbarui);
  return { success: true, data: terbarui };
}
