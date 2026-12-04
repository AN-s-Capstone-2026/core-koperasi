/** @typedef {Pick<Storage, "getItem" | "setItem" | "removeItem">} Penyimpanan */

/** @param {Penyimpanan} penyimpanan
 * @param {Array<{id_pendaftaran: number, status: string}>} daftar */
export function catatPendaftaranMenunggu(penyimpanan, daftar) {
  for (const item of daftar) {
    if (["Submitted", "In_Review", "Revision"].includes(item.status)) {
      penyimpanan.setItem(`pendaftaran_menunggu_${item.id_pendaftaran}`, "1");
    }
  }
}

/** @param {Penyimpanan} penyimpanan
 * @param {number} idPendaftaran */
export function perluBannerPenerimaan(penyimpanan, idPendaftaran) {
  return (
    penyimpanan.getItem(`pendaftaran_menunggu_${idPendaftaran}`) === "1" &&
    penyimpanan.getItem(`notif_anggota_diterima_${idPendaftaran}`) !== "1"
  );
}

/** @param {Penyimpanan} penyimpanan
 * @param {number} idPendaftaran */
export function tutupBannerPenerimaan(penyimpanan, idPendaftaran) {
  penyimpanan.setItem(`notif_anggota_diterima_${idPendaftaran}`, "1");
  penyimpanan.removeItem(`pendaftaran_menunggu_${idPendaftaran}`);
}
