import test from "node:test";
import assert from "node:assert/strict";

import {
  DASAR_HUKUM_PENGUNDURAN_DIRI,
  MOCK_DAFTAR_PENGAJUAN_PENGURUS,
  MOCK_KETENTUAN_PENGUNDURAN_DIRI,
  adaPengajuanBerjalan,
  akhiriJabatanAktifPengunduranDiri,
  batalkanPengajuanPengunduranDiri,
  buatBeritaAcaraPengunduranDiri,
  catatPelunasanKewajibanPengurus,
  dapatMembatalkanPengajuan,
  evaluasiPrasyaratFlow26,
  fetchDaftarPengunduranDiriPengurus,
  hitungSettlementPengunduranDiri,
  kirimPemberitahuanKewajibanPengurus,
  mulaiTinjauPengunduranDiri,
  setujuiPengunduranDiriPengurus,
  submitPengajuanPengunduranDiri,
  tolakPengunduranDiriPengurus,
  validasiBerkasUnggahan,
  validasiFormPengunduranDiri,
} from "./pengunduran-diri.ts";

test("konstanta dasar hukum memuat UU 25/1992 Pasal 5(1)a, 19(2), 17(2), 30(1)f, serta disclaimer", () => {
  assert.match(DASAR_HUKUM_PENGUNDURAN_DIRI.undang_undang, /Nomor 25 Tahun 1992/);
  const daftarPasal = DASAR_HUKUM_PENGUNDURAN_DIRI.pasal_relevan.map((p) => p.pasal);
  assert.equal(daftarPasal.some((p) => p.includes("Pasal 5 ayat (1) huruf a")), true);
  assert.equal(daftarPasal.some((p) => p.includes("Pasal 19 ayat (2)")), true);
  assert.equal(
    daftarPasal.some((p) => p.includes("Pasal 17 ayat (2)") && p.includes("Pasal 30 ayat (1) huruf f")),
    true,
  );
  assert.match(
    DASAR_HUKUM_PENGUNDURAN_DIRI.disclaimer_bukan_nasihat_hukum,
    /bukan merupakan nasihat atau pendapat hukum/i,
  );
});

test("ketentuan mock diberi label eksplisit 'contoh data mock' dan memiliki 3 dokumen wajib sesuai flowchart", () => {
  assert.equal(MOCK_KETENTUAN_PENGUNDURAN_DIRI.is_mock, true);
  assert.match(MOCK_KETENTUAN_PENGUNDURAN_DIRI.sumber_ketentuan, /contoh data mock/i);
  assert.deepEqual(
    MOCK_KETENTUAN_PENGUNDURAN_DIRI.dokumen_wajib.map((d) => d.kode),
    ["surat_permohonan", "foto_ktp", "bukti_kepemilikan_simpanan"],
  );
});

test("adaPengajuanBerjalan dan dapatMembatalkanPengajuan mengikuti aturan diamond flowchart", () => {
  assert.equal(adaPengajuanBerjalan(null), false);
  assert.equal(dapatMembatalkanPengajuan(null), false);

  const base = {
    id_pengajuan: "RESIGN-1",
    id_anggota: 1,
    no_anggota: "A-0001",
    nama_anggota: "Budi Santoso",
    tanggal_pengajuan: "2026-11-23",
    alasan: "Pindah domisili keluar provinsi",
    pernyataan_disetujui: true,
    dokumen: [],
    diperbarui_pada: "2026-11-23T10:00:00Z",
  };

  // Status Diajukan -> sedang berjalan & masih bisa dibatalkan sebelum diproses
  assert.equal(adaPengajuanBerjalan({ ...base, status: "Diajukan" }), true);
  assert.equal(dapatMembatalkanPengajuan({ ...base, status: "Diajukan" }), true);

  // Status Ditinjau / Menunggu_Pelunasan / Disetujui -> sedang berjalan/final, TIDAK bisa dibatalkan anggota
  assert.equal(adaPengajuanBerjalan({ ...base, status: "Ditinjau" }), true);
  assert.equal(dapatMembatalkanPengajuan({ ...base, status: "Ditinjau" }), false);

  assert.equal(adaPengajuanBerjalan({ ...base, status: "Menunggu_Pelunasan" }), true);
  assert.equal(dapatMembatalkanPengajuan({ ...base, status: "Menunggu_Pelunasan" }), false);

  assert.equal(adaPengajuanBerjalan({ ...base, status: "Disetujui" }), true);
  assert.equal(dapatMembatalkanPengajuan({ ...base, status: "Disetujui" }), false);

  // Status Dibatalkan / Ditolak -> tidak lagi berjalan
  assert.equal(adaPengajuanBerjalan({ ...base, status: "Dibatalkan" }), false);
  assert.equal(dapatMembatalkanPengajuan({ ...base, status: "Dibatalkan" }), false);

  assert.equal(adaPengajuanBerjalan({ ...base, status: "Ditolak" }), false);
  assert.equal(dapatMembatalkanPengajuan({ ...base, status: "Ditolak" }), false);
});

test("validasiFormPengunduranDiri mengembalikan error per field bila dokumen wajib atau alasan belum lengkap/valid", () => {
  const syaratSurat = MOCK_KETENTUAN_PENGUNDURAN_DIRI.dokumen_wajib[0];

  // File melebihi ukuran maksimal
  const errUkuran = validasiBerkasUnggahan(
    { name: "surat.pdf", size: 10 * 1024 * 1024, type: "application/pdf" },
    syaratSurat,
  );
  assert.match(errUkuran ?? "", /melebihi batas maksimal/i);

  // Format file tidak didukung
  const errFormat = validasiBerkasUnggahan(
    { name: "surat.exe", size: 1024, type: "application/x-msdownload" },
    syaratSurat,
  );
  assert.match(errFormat ?? "", /Format berkas .* tidak didukung/i);

  // Form kosong -> semua field error muncul terpisah
  const hasilKosong = validasiFormPengunduranDiri(
    {
      no_anggota: "A-0001",
      nama_anggota: "Budi Santoso",
      tanggal_pengajuan: "2026-11-23",
      alasan: "Singkat",
      pernyataan_disetujui: false,
      dokumen_terunggah: {},
    },
    MOCK_KETENTUAN_PENGUNDURAN_DIRI,
  );

  assert.equal(hasilKosong.valid, false);
  assert.ok(hasilKosong.errors.alasan);
  assert.ok(hasilKosong.errors.pernyataan_disetujui);
  assert.ok(hasilKosong.errors.dokumen.surat_permohonan);
  assert.ok(hasilKosong.errors.dokumen.foto_ktp);
  assert.ok(hasilKosong.errors.dokumen.bukti_kepemilikan_simpanan);
});

test("submitPengajuanPengunduranDiri dan batalkanPengajuanPengunduranDiri mengikuti siklus hidup Diajukan -> Dibatalkan", async () => {
  const berkasValid = (kode, nama) => ({
    kode_dokumen: kode,
    nama_syarat: nama,
    nama_file: `${kode}.pdf`,
    ukuran_byte: 120 * 1024,
    mime_type: "application/pdf",
    diunggah_pada: "2026-11-23T10:00:00Z",
  });

  const resSubmit = await submitPengajuanPengunduranDiri({
    accessToken: null,
    idUser: 1,
    idAnggota: 1,
    ketentuan: MOCK_KETENTUAN_PENGUNDURAN_DIRI,
    input: {
      no_anggota: "A-0001",
      nama_anggota: "Admin Pertama",
      tanggal_pengajuan: "2026-11-23",
      alasan: "Mengundurkan diri karena pindah tempat tugas ke luar kota.",
      pernyataan_disetujui: true,
      dokumen_terunggah: {
        surat_permohonan: berkasValid("surat_permohonan", "Surat Permohonan"),
        foto_ktp: berkasValid("foto_ktp", "Foto KTP"),
        bukti_kepemilikan_simpanan: berkasValid(
          "bukti_kepemilikan_simpanan",
          "Bukti Kepemilikan Simpanan",
        ),
      },
    },
  });

  assert.equal(resSubmit.success, true);
  assert.equal(resSubmit.data.status, "Diajukan");
  assert.equal(resSubmit.data.dokumen.length, 3);

  // Batalkan sebelum diproses (saat masih Diajukan)
  const resBatal = await batalkanPengajuanPengunduranDiri({
    accessToken: null,
    idUser: 1,
    pengajuan: resSubmit.data,
  });

  assert.equal(resBatal.success, true);
  assert.equal(resBatal.data.status, "Dibatalkan");

  // Tidak bisa dibatalkan lagi jika sudah Ditinjau
  const resGagalBatal = await batalkanPengajuanPengunduranDiri({
    accessToken: null,
    idUser: 1,
    pengajuan: { ...resSubmit.data, status: "Ditinjau" },
  });
  assert.equal(resGagalBatal.success, false);
});

test("Flow 26 Pengurus: tinjau -> pemberitahuan kewajiban -> pelunasan -> akhiri jabatan -> settlement -> setujui", async () => {
  const awal = structuredClone(MOCK_DAFTAR_PENGAJUAN_PENGURUS[0]);
  assert.equal(awal.status, "Diajukan");

  // 1. Tinjau
  const resTinjau = await mulaiTinjauPengunduranDiri({
    accessToken: null,
    pengajuan: awal,
  });
  assert.equal(resTinjau.success, true);
  assert.equal(resTinjau.data.status, "Ditinjau");

  // Masih ada kewajiban belum lunas & jabatan aktif -> belum siap buat berita acara
  const evalAwal = evaluasiPrasyaratFlow26(resTinjau.data);
  assert.equal(evalAwal.kewajiban_lunas, false);
  assert.equal(evalAwal.jabatan_aktif_bersih, false);
  assert.equal(evalAwal.siap_buat_berita_acara, false);

  // 2. Kirim pemberitahuan kewajiban -> status Menunggu_Pelunasan
  const resKewajiban = await kirimPemberitahuanKewajibanPengurus({
    accessToken: null,
    pengajuan: resTinjau.data,
    pesanPemberitahuan: "Mohon melunasi tunggakan simpanan wajib Rp 400.000.",
  });
  assert.equal(resKewajiban.success, true);
  assert.equal(resKewajiban.data.status, "Menunggu_Pelunasan");

  // 3. Catat pelunasan (Flow 17) -> kembali ke Ditinjau, kewajiban lunas
  const resLunas = await catatPelunasanKewajibanPengurus({
    accessToken: null,
    pengajuan: resKewajiban.data,
  });
  assert.equal(resLunas.success, true);
  assert.equal(resLunas.data.status, "Ditinjau");
  assert.equal(evaluasiPrasyaratFlow26(resLunas.data).kewajiban_lunas, true);

  // 4. Akhiri jabatan aktif (Flow 12) -> siap buat berita acara
  const resJabatan = await akhiriJabatanAktifPengunduranDiri({
    accessToken: null,
    pengajuan: resLunas.data,
  });
  assert.equal(resJabatan.success, true);
  assert.equal(evaluasiPrasyaratFlow26(resJabatan.data).siap_buat_berita_acara, true);

  // 5. Buat Berita Acara / Lembar Penyelesaian (settlement) + SHU
  const resBA = await buatBeritaAcaraPengunduranDiri({
    accessToken: null,
    pengajuan: resJabatan.data,
    shuBelumDiambil: 250000,
    noBeritaAcara: "BA-SETTLE/20261124/0007",
  });
  assert.equal(resBA.success, true);
  assert.equal(resBA.data.berita_acara_dibuat, true);
  assert.equal(resBA.data.penyelesaian.shu_belum_diambil, 250000);
  assert.equal(evaluasiPrasyaratFlow26(resBA.data).siap_disetujui, true);

  // 6. Setujui & pencairan simpanan (gagal bila tanpa bukti pencairan)
  const resGagalSetuju = await setujuiPengunduranDiriPengurus({
    accessToken: null,
    pengajuan: resBA.data,
    payload: {
      metode_pencairan: "Transfer",
      nama_file_bukti_pencairan: "",
    },
  });
  assert.equal(resGagalSetuju.success, false);

  const resSetuju = await setujuiPengunduranDiriPengurus({
    accessToken: null,
    pengajuan: resBA.data,
    payload: {
      metode_pencairan: "Transfer",
      nama_file_bukti_pencairan: "bukti_transfer_rina.pdf",
    },
  });
  assert.equal(resSetuju.success, true);
  assert.equal(resSetuju.data.status, "Disetujui");
  assert.equal(resSetuju.data.penyelesaian.metode_pencairan, "Transfer");
});

test("Flow 26 Pengurus: penolakan wajib mengisi alasan & hitungSettlement menghitung hak bersih", async () => {
  const item = structuredClone(MOCK_DAFTAR_PENGAJUAN_PENGURUS[1]);

  const resGagalTolak = await tolakPengunduranDiriPengurus({
    accessToken: null,
    pengajuan: item,
    payload: { alasan_penolakan: "Singkat" },
  });
  assert.equal(resGagalTolak.success, false);

  const resTolak = await tolakPengunduranDiriPengurus({
    accessToken: null,
    pengajuan: item,
    payload: {
      alasan_penolakan: "Dokumen bukti kepemilikan simpanan tidak sesuai dengan buku anggota.",
    },
  });
  assert.equal(resTolak.success, true);
  assert.equal(resTolak.data.status, "Ditolak");

  const settlement = hitungSettlementPengunduranDiri({
    ringkasan: item.ringkasan_keuangan,
    shuBelumDiambil: 350000,
    noBeritaAcara: "BA-001",
    tanggalPenyelesaian: "2026-11-24",
  });
  assert.equal(settlement.total_hak_simpanan, 5150000);
  assert.equal(settlement.nominal_pencairan_bersih, 5150000);
});

// Regresi: sebelumnya 403 dari GET /pengunduran-diri disambung contoh data mock
// sehingga pengurus "meninjau" data palsu. Sekarang galat harus tersampakan.
test("403 dari GET /pengunduran-diri mengembalikan galat, bukan antrean mock", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        success: false,
        error: { code: "FORBIDDEN", message: "tanpa wewenang" },
      }),
      { status: 403, headers: { "Content-Type": "application/json" } },
    );

  try {
    const hasil = await fetchDaftarPengunduranDiriPengurus("access-token");
    assert.equal(hasil.success, false);
    assert.equal(hasil.is_mock, false);
    assert.deepEqual(hasil.error, {
      code: "FORBIDDEN",
      message: "tanpa wewenang",
    });
    assert.equal("data" in hasil, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("server sukses mengembalikan data asli tanpa label mock", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({ success: true, data: [{ id_pengajuan: "RS-1" }] }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );

  try {
    const hasil = await fetchDaftarPengunduranDiriPengurus("access-token");
    assert.equal(hasil.success, true);
    assert.equal(hasil.is_mock, false);
    assert.deepEqual(hasil.data, [{ id_pengajuan: "RS-1" }]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("galat jaringan dan respons tidak valid dikembalikan sebagai kegagalan", async () => {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async () => {
    throw new TypeError("fetch failed");
  };
  try {
    const gagal = await fetchDaftarPengunduranDiriPengurus("access-token");
    assert.equal(gagal.success, false);
    assert.equal(gagal.error.code, "NETWORK_ERROR");
  } finally {
    globalThis.fetch = originalFetch;
  }

  globalThis.fetch = async () =>
    new Response("<html>gateway error</html>", { status: 502 });
  try {
    const hasil = await fetchDaftarPengunduranDiriPengurus("access-token");
    assert.equal(hasil.success, false);
    assert.equal(hasil.error.code, "HTTP_502");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// Regresi: sebelumnya aksi pengurus gagal diam-diam lalu status lokal diubah
// dan dilaporkan sukses. Sekarang kegagalan server harus tersampakan.
test("aksi pengurus dengan token meneruskan galat server, bukan sukses palsu", async () => {
  const originalFetch = globalThis.fetch;
  const originalApiUrl = process.env.NEXT_PUBLIC_API_URL;
  process.env.NEXT_PUBLIC_API_URL = "http://api.test";

  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        success: false,
        error: { code: "INVALID_STATUS_TRANSITION", message: "sudah ditinjau" },
      }),
      { status: 409, headers: { "Content-Type": "application/json" } },
    );

  try {
    const { mulaiTinjauPengunduranDiri: mulaiTinjau } = await import(
      `./pengunduran-diri.ts?aksi-409=${Date.now()}`
    );
    const hasil = await mulaiTinjau({
      accessToken: "access-token",
      pengajuan: {
        id_pengajuan: "RS-NYATA",
        is_mock: false,
        status: "Diajukan",
      },
    });
    assert.equal(hasil.success, false);
    assert.deepEqual(hasil.error, {
      code: "INVALID_STATUS_TRANSITION",
      message: "sudah ditinjau",
    });
  } finally {
    globalThis.fetch = originalFetch;
    if (originalApiUrl === undefined) delete process.env.NEXT_PUBLIC_API_URL;
    else process.env.NEXT_PUBLIC_API_URL = originalApiUrl;
  }
});
