import assert from "node:assert/strict";
import test from "node:test";

import {
  buatQueryKontribusi,
  buatQueryPeriode,
  periodeTahun,
  validasiPeriode,
} from "./shu-helpers.ts";
import { buatCsvShu } from "./shu-csv.ts";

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
