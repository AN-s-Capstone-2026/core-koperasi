/**
 * Logika murni konfigurasi pendaftaran (docs/api 06-pengurus-endpoints.md
 * #4/#5). Berbentuk `.mjs` seperti `rat-helpers.mjs` supaya bisa diuji dengan
 * `node --test` tanpa build, lalu tetap dipakai dari komponen TypeScript.
 */

/** Ekstensi dinormalkan: trim, lowercase, tanpa titik di depan, tanpa duplikat. */
export function normalkanTipeFile(daftar) {
  const hasil = [];
  for (const tipe of daftar ?? []) {
    if (typeof tipe !== "string") continue;
    const bersih = tipe.trim().toLowerCase().replace(/^\./, "");
    if (bersih && !hasil.includes(bersih)) hasil.push(bersih);
  }
  return hasil;
}

/** Validasi klien: menangkap input yang akan ditolak server sebagai 400. */
export function validasiKonfigurasi(input) {
  if (input?.status !== "Open" && input?.status !== "Closed") {
    return "Status harus Open atau Closed.";
  }
  for (const [index, item] of (input.syarat_berkas ?? []).entries()) {
    if (!String(item.nama_berkas ?? "").trim()) {
      return `Nama berkas pada baris ${index + 1} wajib diisi.`;
    }
    if (normalkanTipeFile(item.tipe_file).length === 0) {
      return `Tipe file pada baris ${index + 1} minimal satu, contoh: pdf.`;
    }
    if (!Number.isInteger(item.max_size_kb) || item.max_size_kb < 1) {
      return `Ukuran maksimum pada baris ${index + 1} harus bilangan bulat minimal 1 KB.`;
    }
  }
  return null;
}

/**
 * Membentuk payload full-replace: `urutan` dinomori ulang 1..n mengikuti posisi
 * editor, `id_syarat` hanya disertakan bila baris memang sudah ada di server.
 * Elemen tanpa `id_syarat` adalah penambahan; baris yang tidak dikirim dihapus
 * server, sesuai semantik kontrak #5.
 */
export function susunPayloadKonfigurasi(input) {
  return {
    status: input?.status,
    syarat_berkas: (input?.syarat_berkas ?? []).map((item, index) => ({
      ...(item.id_syarat ? { id_syarat: item.id_syarat } : {}),
      nama_berkas: String(item.nama_berkas ?? "").trim(),
      wajib: Boolean(item.wajib),
      tipe_file: normalkanTipeFile(item.tipe_file),
      max_size_kb: item.max_size_kb,
      urutan: index + 1,
    })),
  };
}
