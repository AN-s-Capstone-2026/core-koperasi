export const MAKS_UKURAN_DOKUMEN_RAT = 10 * 1024 * 1024;

// Selama konteks fitur Pengurus masih berasal dari mock, dahulukan tenant
// autentikasi nyata agar Anggota, Pengurus, dan Pengawas membaca RAT yang sama.
export function pilihIdKoperasiRat(idAutentikasi, idKonteksFitur) {
  return idAutentikasi ?? idKonteksFitur ?? null;
}

export function validasiBerkasRat(file) {
  if (!file) return "Pilih dokumen PDF terlebih dahulu.";
  const namaPdf = typeof file.name === "string" && file.name.toLowerCase().endsWith(".pdf");
  if (file.type !== "application/pdf" || !namaPdf) {
    return "Dokumen RAT harus berupa PDF.";
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return "Dokumen kosong atau ukurannya tidak valid.";
  }
  if (file.size > MAKS_UKURAN_DOKUMEN_RAT) {
    return "Ukuran dokumen maksimal 10 MB.";
  }
  return null;
}

function waktuMulaiRat(rat) {
  return new Date(`${rat.tanggal}T${rat.waktu_mulai}:00+07:00`);
}

export function statusRatEfektif(rat, sekarang = new Date()) {
  if (rat.status === "Selesai" || rat.status === "Dibatalkan") return rat.status;
  if (sekarang >= waktuMulaiRat(rat)) return "Berlangsung";
  return "Terjadwal";
}

export function dapatUnggahLhp(rat, sekarang = new Date()) {
  if (rat.status === "Selesai" || rat.status === "Dibatalkan") return false;
  const batas = new Date(rat.batas_upload_dokumen);
  return sekarang >= waktuMulaiRat(rat) && sekarang <= batas;
}

export function pilihRatUtama(daftar) {
  const berlangsung = daftar.find((rat) => rat.status === "Berlangsung");
  if (berlangsung) return berlangsung;
  const terjadwal = daftar
    .filter((rat) => rat.status === "Terjadwal")
    .sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal)));
  if (terjadwal[0]) return terjadwal[0];
  return daftar
    .filter((rat) => rat.status === "Selesai")
    .sort((a, b) => String(b.tanggal).localeCompare(String(a.tanggal)))[0] ?? null;
}

export function tautanHttpAman(nilai) {
  if (typeof nilai !== "string") return null;
  try {
    const url = new URL(nilai);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * Mengelompokkan dokumen RAT per jenis dan mengurutkan versi menurun, sehingga
 * riwayat versi (R2 `?semua_versi=true`) bisa ditampilkan tanpa menghilangkan
 * versi lama. Versi terbaru selalu elemen pertama.
 */
export function kelompokkanVersiDokumen(daftar) {
  const hasil = new Map();
  for (const dokumen of daftar ?? []) {
    if (!dokumen || typeof dokumen.jenis !== "string") continue;
    if (!hasil.has(dokumen.jenis)) hasil.set(dokumen.jenis, []);
    hasil.get(dokumen.jenis).push(dokumen);
  }
  for (const versi of hasil.values()) {
    versi.sort((a, b) => (b.versi ?? 0) - (a.versi ?? 0));
  }
  return hasil;
}

/** Versi terbaru untuk satu jenis, atau null bila belum ada dokumen. */
export function versiTerbaru(daftar, jenis) {
  return kelompokkanVersiDokumen(daftar).get(jenis)?.[0] ?? null;
}
