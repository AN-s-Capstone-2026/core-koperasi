/**
 * Menyiapkan perubahan override tanpa memutasi state. Pemanggil wajib menolak
 * seluruh operasi ketika `konflik` tidak kosong agar penyimpanan tetap atomik.
 */
export function rencanakanOverrideTagihan(tagihan, nominalBaru, jatuhTempoBaru) {
  const konflik = tagihan
    .filter((baris) => baris.terbayar > nominalBaru)
    .map((baris) => ({
      id_anggota: baris.id_anggota,
      no_anggota: baris.no_anggota,
      periode: baris.periode,
      terbayar: baris.terbayar,
      nominal_baru: nominalBaru,
    }));

  if (konflik.length > 0) return { konflik, perubahan: [] };

  return {
    konflik: [],
    perubahan: tagihan.map((baris) => ({
      id_tagihan: baris.id_tagihan,
      nominal: nominalBaru,
      jatuh_tempo: jatuhTempoBaru,
    })),
  };
}
