import assert from "node:assert/strict";
import test from "node:test";

import {
  buatQueryKontribusi,
  buatQueryPeriode,
  periodeTahun,
  validasiPeriode,
} from "./shu-helpers.ts";
import { buatCsvShu } from "./shu-csv.ts";
import { bangunPerbandinganUnit } from "./shu-perbandingan.ts";

test("periodeTahun returns an inclusive calendar-year range", () => {
  assert.deepEqual(periodeTahun(2026), {
    tanggal_mulai: "2026-01-01",
    tanggal_selesai: "2026-12-31",
  });
});

test("validasiPeriode rejects invalid and reversed ranges", () => {
  assert.equal(validasiPeriode({ tanggal_mulai: "2026-01-01", tanggal_selesai: "2026-12-31" }), null);
  assert.match(validasiPeriode({ tanggal_mulai: "2026-13-01", tanggal_selesai: "2026-12-31" }) ?? "", /valid/);
  assert.match(validasiPeriode({ tanggal_mulai: "2026-12-31", tanggal_selesai: "2026-01-01" }) ?? "", /sebelum/);
});

test("SHU query helpers encode periods and omit empty filters", () => {
  const periode = { tanggal_mulai: "2026-01-01", tanggal_selesai: "2026-12-31" };
  assert.equal(buatQueryPeriode(periode), "?tanggal_mulai=2026-01-01&tanggal_selesai=2026-12-31");
  assert.equal(
    buatQueryKontribusi(periode, { q: "  Siti Aminah  ", urut: "total_transaksi", arah: "desc", page: 2, limit: 20 }),
    "?tanggal_mulai=2026-01-01&tanggal_selesai=2026-12-31&q=Siti%20Aminah&urut=total_transaksi&arah=desc&page=2&limit=20",
  );
});

test("buatCsvShu escapes spreadsheet values and includes every section", () => {
  const csv = buatCsvShu({
    ringkasan: { periode: { tanggal_mulai: "2026-01-01", tanggal_selesai: "2026-12-31" }, zona_waktu: "Asia/Jakarta", dihitung_pada: "2026-12-31T12:00:00Z", versi_perhitungan: "v1", jumlah_unit_toko: 1, total_pendapatan: 100, total_hpp: 40, total_beban: 10, penghasilan_bersih: 50 },
    unit: [{ id_unit_usaha: 1, nama_unit: "Toko, Utama", jumlah_transaksi: 2, total_pendapatan: 100, total_hpp: 40, total_beban: 10, penghasilan_bersih: 50 }],
    anggota: [{ id_anggota: 7, no_anggota: "A-7", nama: "=SUM(A1:A2)", transaksi_toko: { jumlah_transaksi: 2, total_nominal: 100, transaksi_terakhir: "2026-10-01" }, simpanan_sukarela: { jumlah_setoran: 1, total_setoran: 25, setoran_terakhir: "2026-09-01" } }],
  });
  assert.match(csv, /RINGKASAN/);
  assert.match(csv, /UNIT TOKO/);
  assert.match(csv, /KONTRIBUSI ANGGOTA/);
  assert.match(csv, /"Toko, Utama"/);
  assert.match(csv, /'\=SUM\(A1:A2\)/);
});

const unit = (id, nama) => ({ id_unit_usaha: id, nama_unit: nama, jumlah_transaksi: 0, total_pendapatan: 0, total_hpp: 0, total_beban: 0, penghasilan_bersih: 0 });
const detail = (idAnggota, noAnggota, nama, perUnit) => ({
  id_anggota: idAnggota, no_anggota: noAnggota, nama,
  transaksi_toko: { jumlah_transaksi: perUnit.reduce((s, x) => s + x.jumlah_transaksi, 0), total_nominal: perUnit.reduce((s, x) => s + x.total_nominal, 0), transaksi_terakhir: null },
  simpanan_sukarela: { jumlah_setoran: 0, total_setoran: 0, setoran_terakhir: null },
  periode: { tanggal_mulai: "2026-01-01", tanggal_selesai: "2026-12-31" },
  unit_usaha: perUnit,
});

test("bangunPerbandinganUnit computes shares, average, ratio, and competition ranking", () => {
  const hasil = bangunPerbandinganUnit(
    [unit(4, "Unit Toko"), unit(6, "Toko Cabang Timur")],
    [
      detail(7, "A-7", "Siti", [{ id_unit_usaha: 4, nama_unit: "Unit Toko", jumlah_transaksi: 3, total_nominal: 150, transaksi_terakhir: "2026-06-15" }, { id_unit_usaha: 6, nama_unit: "Toko Cabang Timur", jumlah_transaksi: 1, total_nominal: 50, transaksi_terakhir: "2026-08-20" }]),
      detail(8, "A-8", "Agus", [{ id_unit_usaha: 4, nama_unit: "Unit Toko", jumlah_transaksi: 1, total_nominal: 150, transaksi_terakhir: "2026-07-01" }]),
      detail(9, "A-9", "Rina", [{ id_unit_usaha: 4, nama_unit: "Unit Toko", jumlah_transaksi: 2, total_nominal: 100, transaksi_terakhir: "2026-07-02" }]),
    ],
  );
  assert.equal(hasil.length, 2);
  const toko = hasil.find((x) => x.id_unit_usaha === 4);
  assert.deepEqual(
    { total: toko.total_nominal, transaksi: toko.total_transaksi, aktif: toko.jumlah_anggota_aktif, rata: toko.rata_rata_nominal },
    { total: 400, transaksi: 6, aktif: 3, rata: 133 },
  );
  // 150 dari 400 = 37.5%; rasio 150 / 133.33 = 1.13x; nominal seri → peringkat 1 bersama.
  const seri = toko.anggota.filter((x) => x.total_nominal === 150);
  assert.equal(seri.length, 2);
  assert.ok(seri.every((x) => x.peringkat === 1 && x.porsi_nominal === 37.5 && x.rasio_rata_rata === 1.13));
  assert.deepEqual(
    seri.map((x) => [x.id_anggota, x.porsi_transaksi]).sort(),
    [[7, 50], [8, 16.7]],
  );
  assert.deepEqual(
    { peringkat: toko.anggota[2].peringkat, nominal: toko.anggota[2].total_nominal, porsiNominal: toko.anggota[2].porsi_nominal },
    { peringkat: 3, nominal: 100, porsiNominal: 25 },
  );
  // Unit kedua hanya satu anggota: rasio 1 dan porsi 100%.
  const cabang = hasil.find((x) => x.id_unit_usaha === 6);
  assert.deepEqual(cabang.anggota[0], { id_anggota: 7, no_anggota: "A-7", nama: "Siti", jumlah_transaksi: 1, total_nominal: 50, porsi_transaksi: 100, porsi_nominal: 100, rasio_rata_rata: 1, peringkat: 1 });
});

test("bangunPerbandinganUnit keeps units without member activity and falls back to detail catalog", () => {
  const hasil = bangunPerbandinganUnit([], [detail(7, "A-7", "Siti", [{ id_unit_usaha: 4, nama_unit: "Unit Toko", jumlah_transaksi: 1, total_nominal: 50, transaksi_terakhir: "2026-06-15" }])]);
  assert.equal(hasil.length, 1);
  assert.deepEqual({ id: hasil[0].id_unit_usaha, nama: hasil[0].nama_unit, aktif: hasil[0].jumlah_anggota_aktif, total: hasil[0].total_nominal }, { id: 4, nama: "Unit Toko", aktif: 1, total: 50 });
});

test("buatCsvShu appends the per-unit comparison block with all four metrics", () => {
  const perbandingan = bangunPerbandinganUnit(
    [unit(4, "Unit Toko"), unit(5, "Unit Jasa")],
    [
      detail(7, "A-7", "Siti", [{ id_unit_usaha: 4, nama_unit: "Unit Toko", jumlah_transaksi: 2, total_nominal: 100, transaksi_terakhir: "2026-06-15" }]),
      detail(8, "A-8", "Rina", [{ id_unit_usaha: 4, nama_unit: "Unit Toko", jumlah_transaksi: 1, total_nominal: 50, transaksi_terakhir: "2026-07-01" }]),
    ],
  );
  const csv = buatCsvShu({
    ringkasan: { periode: { tanggal_mulai: "2026-01-01", tanggal_selesai: "2026-12-31" }, zona_waktu: "Asia/Jakarta", dihitung_pada: "2026-12-31T12:00:00Z", versi_perhitungan: "v1", jumlah_unit_toko: 2, total_pendapatan: 0, total_hpp: 0, total_beban: 0, penghasilan_bersih: 0 },
    unit: [unit(4, "Unit Toko"), unit(5, "Unit Jasa")],
    anggota: [],
    perbandingan,
  });
  assert.match(csv, /PERBANDINGAN AKTIVITAS ANGGOTA PER UNIT USAHA/);
  assert.match(csv, /UNIT,4,Unit Toko/);
  assert.match(csv, /Peringkat,ID Anggota,No Anggota,Nama,Jumlah Transaksi,Porsi Transaksi \(%\),Total Nominal,Porsi Nominal \(%\),Rasio vs Rata-rata \(x\)/);
  // Persen dan rasio memakai titik desimal agar tidak bertabrakan dengan koma CSV.
  assert.match(csv, /^1,7,A-7,Siti,2,66\.7,100,66\.7,1\.33$/m);
  assert.match(csv, /^2,8,A-8,Rina,1,33\.3,50,33\.3,0\.67$/m);
  // Ringkasan unit selalu memuat keempat angka pembanding.
  assert.match(csv, /^Total transaksi semua anggota,3$/m);
  assert.match(csv, /^Total nominal semua anggota,150$/m);
  assert.match(csv, /^Jumlah anggota bertransaksi,2$/m);
  assert.match(csv, /^Rata-rata nominal per anggota,75$/m);
  // Unit tanpa aktivitas anggota tetap muncul dengan penjelasan kosong.
  assert.match(csv, /UNIT,5,Unit Jasa/);
  assert.match(csv, /Tidak ada anggota yang bertransaksi/);
  // Nama berbahaya tetap ter-escape di blok baru.
  const berbahaya = bangunPerbandinganUnit([unit(4, "Unit Toko")], [detail(9, "A-9", "=SUM(A1:A2)", [{ id_unit_usaha: 4, nama_unit: "Unit Toko", jumlah_transaksi: 1, total_nominal: 10, transaksi_terakhir: null }])]);
  assert.match(buatCsvShu({ ringkasan: { periode: { tanggal_mulai: "2026-01-01", tanggal_selesai: "2026-12-31" }, zona_waktu: "Asia/Jakarta", dihitung_pada: "2026-12-31T12:00:00Z", versi_perhitungan: "v1", jumlah_unit_toko: 1, total_pendapatan: 0, total_hpp: 0, total_beban: 0, penghasilan_bersih: 0 }, unit: [unit(4, "Unit Toko")], anggota: [], perbandingan: berbahaya }), /'\=SUM\(A1:A2\)/);
});

test("buatCsvShu handles flat ringkasan dates and optional periode fallback", () => {
  const flatCsv = buatCsvShu({
    ringkasan: { tanggal_mulai: "2026-02-01", tanggal_selesai: "2026-02-28", zona_waktu: "Asia/Jakarta", dihitung_pada: "2026-03-01T00:00:00Z", versi_perhitungan: "v1", jumlah_unit_toko: 0, total_pendapatan: 0, total_hpp: 0, total_beban: 0, penghasilan_bersih: 0 },
    unit: [],
    anggota: [],
  });
  assert.match(flatCsv, /^Periode,2026-02-01,2026-02-28$/m);

  const fallbackCsv = buatCsvShu({
    ringkasan: { zona_waktu: "Asia/Jakarta", dihitung_pada: "2026-03-01T00:00:00Z", versi_perhitungan: "v1", jumlah_unit_toko: 0, total_pendapatan: 0, total_hpp: 0, total_beban: 0, penghasilan_bersih: 0 },
    periode: { tanggal_mulai: "2026-01-01", tanggal_selesai: "2026-12-31" },
    unit: [],
    anggota: [],
  });
  assert.match(fallbackCsv, /^Periode,2026-01-01,2026-12-31$/m);
});
