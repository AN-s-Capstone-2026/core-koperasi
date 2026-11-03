import test from "node:test";
import assert from "node:assert/strict";

import {
  bangunBulanPilihan,
  kelompokkanPerTahun,
  keAlokasi,
  periodeMaksPrepayment,
  pilihSemuaTunggakan,
  rentangPeriode,
  selisihBulan,
  sisaSetelahBayar,
  tambahBulan,
  tanggalHariIni,
  totalTerpilih,
} from "./periode.ts";

/** Tagihan outstanding minimal; field lain tidak dibaca oleh logika periode. */
const tagihan = (periode, nominal, terbayar, status) => ({
  id_tagihan: Number(periode.replace("-", "")),
  no_tagihan: `INV/${periode}`,
  id_anggota: 1,
  no_anggota: "KSP-1",
  nama: "Uji",
  jenis_simpanan: "Wajib",
  periode,
  nominal,
  terbayar,
  sisa: nominal - terbayar,
  jatuh_tempo: `${periode}-10`,
  status,
  tanggal_bayar_terakhir: terbayar > 0 ? `${periode}-05` : null,
});

const WAKTU = {
  bulanBerjalan: "2026-11",
  periodeMasuk: "2026-03",
  nominalEfektif: (periode) => (periode >= "2026-01" ? 100000 : null),
};

const cari = (daftar, periode) => {
  const hasil = daftar.find((item) => item.periode === periode);
  assert.ok(hasil, `periode ${periode} harus ada`);
  return hasil;
};

test("tambahBulan melewati batas tahun ke dua arah", () => {
  assert.equal(tambahBulan("2026-11", 1), "2026-12");
  assert.equal(tambahBulan("2026-11", 3), "2027-02");
  assert.equal(tambahBulan("2026-01", -1), "2025-12");
  assert.equal(tambahBulan("2026-11", 0), "2026-11");
});

test("batas prepayment = bulan berjalan + 11 (12 periode)", () => {
  const maks = periodeMaksPrepayment("2026-11");
  assert.equal(maks, "2027-10");
  assert.equal(selisihBulan(maks, "2026-11"), 11);
});

test("rentangPeriode inklusif dan tahan urutan terbalik", () => {
  const maju = rentangPeriode("2026-11", "2027-02");
  const mundur = rentangPeriode("2027-02", "2026-11");
  assert.deepEqual(maju, ["2026-11", "2026-12", "2027-01", "2027-02"]);
  assert.deepEqual(mundur, maju);
});

test("bangunBulanPilihan memetakan lunas, tunggakan, depan, dan batas", () => {
  const daftar = bangunBulanPilihan({
    ...WAKTU,
    tagihan: [
      tagihan("2026-09", 100000, 0, "Jatuh Tempo"),
      tagihan("2026-10", 100000, 40000, "Dibayar Sebagian"),
    ],
  });

  // 2 tahun x 12 bulan; tidak ada bulan yang hilang dari grid.
  assert.equal(daftar.length, 24);
  const perTahun = kelompokkanPerTahun(daftar);
  assert.deepEqual(
    perTahun.map((grup) => [grup.tahun, grup.bulan.length]),
    [
      [2026, 12],
      [2027, 12],
    ],
  );

  const januari = cari(daftar, "2026-01");
  assert.equal(januari.alasan, "sebelum-masuk");
  assert.equal(januari.dapatDipilih, false);

  const mei = cari(daftar, "2026-05");
  assert.equal(mei.status, "Lunas");
  assert.equal(mei.alasan, "lunas");
  assert.equal(mei.dapatDipilih, false);
  assert.equal(mei.sisa, 0);

  const september = cari(daftar, "2026-09");
  assert.equal(september.dapatDipilih, true);
  assert.equal(september.sudahAdaTagihan, true);
  assert.equal(september.status, "Jatuh Tempo");
  assert.equal(september.sisa, 100000);

  const oktober = cari(daftar, "2026-10");
  assert.equal(oktober.status, "Dibayar Sebagian");
  assert.equal(oktober.terbayar, 40000);
  assert.equal(oktober.sisa, 60000);

  const depan = cari(daftar, "2026-12");
  assert.equal(depan.dapatDipilih, true);
  assert.equal(depan.sudahAdaTagihan, false);
  assert.equal(depan.status, null);
  assert.equal(depan.alasan, null);
  assert.equal(depan.nominal, 100000);
  assert.equal(depan.sisa, 100000);

  assert.equal(cari(daftar, "2027-10").dapatDipilih, true);
  const lewat = cari(daftar, "2027-11");
  assert.equal(lewat.dapatDipilih, false);
  assert.equal(lewat.alasan, "lewat-batas");
});

test("bulan tanpa nominal tidak bisa dipilih walau di dalam jendela", () => {
  const daftar = bangunBulanPilihan({
    ...WAKTU,
    tagihan: [],
    nominalEfektif: (periode) =>
      periode === "2026-05" || periode < "2026-01" ? null : 100000,
  });

  const mei = cari(daftar, "2026-05");
  assert.equal(mei.alasan, "tanpa-nominal");
  assert.equal(mei.dapatDipilih, false);
  assert.equal(mei.nominal, 0);
  assert.equal(mei.sisa, 0);

  // Alasan "sebelum masuk" menang atas "tanpa nominal".
  const januari = cari(daftar, "2026-01");
  assert.equal(januari.alasan, "sebelum-masuk");
});

test("pilihSemuaTunggakan hanya mengambil outstanding yang valid", () => {
  const daftar = bangunBulanPilihan({
    ...WAKTU,
    tagihan: [
      tagihan("2026-09", 100000, 0, "Jatuh Tempo"),
      tagihan("2026-10", 100000, 40000, "Dibayar Sebagian"),
    ],
  });

  assert.deepEqual(pilihSemuaTunggakan(daftar), {
    "2026-09": 100000,
    "2026-10": 60000,
  });
});

test("totalTerpilih menjumlahkan nominal valid dan tidak pernah negatif", () => {
  assert.equal(totalTerpilih({}), 0);
  assert.equal(
    totalTerpilih({ "2026-09": 100000, "2026-10": 60000 }),
    160000,
  );
  assert.equal(
    totalTerpilih({ "2026-09": 100000, "2026-10": -5000, rusak: NaN }),
    100000,
  );
});

test("sisaSetelahBayar menghitung pembayaran sebagian dengan benar", () => {
  const daftar = bangunBulanPilihan({
    ...WAKTU,
    tagihan: [tagihan("2026-09", 100000, 0, "Jatuh Tempo")],
  });

  assert.equal(sisaSetelahBayar(daftar, { "2026-09": 40000 }), 60000);
  assert.equal(sisaSetelahBayar(daftar, { "2026-09": 100000 }), 0);
  // Bulan depan belum punya tagihan, jadi tidak menambah sisa.
  assert.equal(sisaSetelahBayar(daftar, { "2026-12": 100000 }), 0);
});

test("keAlokasi mengurutkan, menyaring periode tidak valid, dan membulatkan", () => {
  assert.deepEqual(
    keAlokasi({
      "2026-12": 100000,
      "2026-09": 50000,
      "bukan-periode": 1000,
      "2026-10": 0,
    }),
    [
      { periode: "2026-09", nominal: 50000 },
      { periode: "2026-12", nominal: 100000 },
    ],
  );
});

test("tanggalHariIni memakai zona Asia/Jakarta", () => {
  // 16:30 UTC = 23:30 WIB pada hari yang sama.
  assert.equal(tanggalHariIni(new Date("2026-11-02T16:30:00Z")), "2026-11-02");
  // 18:00 UTC sudah lewat tengah malam WIB.
  assert.equal(tanggalHariIni(new Date("2026-11-02T18:00:00Z")), "2026-11-03");
});
