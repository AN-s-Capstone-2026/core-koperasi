import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

/**
 * AC42: modul tagihan/simpanan anggota sudah memakai S8 + S10 sungguhan.
 * Konstanta kontingensi hanya boleh dipakai sebagai isi sementara saat sesi
 * gagal, dan tidak boleh dirender sebagai data koperasi.
 */
const libPath = new URL("./tagihan-simpanan.ts", import.meta.url);
const viewPath = new URL(
  "../app/dashboard/_components/TagihanSimpananView.tsx",
  import.meta.url,
);

test("sumber data dashboard anggota memakai S8 dan S10, bukan data contoh", async () => {
  const source = await readFile(libPath, "utf8");

  assert.match(source, /fetchSimpananAnggota\(/);
  assert.match(source, /fetchRiwayatTransaksi\(/);
  // Nama lama "DUMMY_" sudah tidak boleh muncul; konstanta kontingensi
  // didokumentasikan eksplisit sebagai bukan data koperasi.
  assert.doesNotMatch(source, /DUMMY_/);
  assert.match(source, /KONTINGENSI_/);
  assert.match(source, /bukan data koperasi|bukan data dari server/i);
});

test("view tidak merender kontingensi sebagai data nyata", async () => {
  const source = await readFile(viewPath, "utf8");

  assert.match(source, /fetchDataDashboardAnggota\(/);
  assert.match(source, /setDataDashboard\(hasil\.success \? hasil\.data : null\)/);
  // Kontingensi hanya dipakai di cabang sesi-gagal (import + satu pemakaian),
  // tidak pernah di-set ke state sebagai data koperasi.
  const pemakaian = source.match(/KONTINGENSI_DATA_DASHBOARD_ANGGOTA/g) ?? [];
  assert.equal(pemakaian.length, 2);
  assert.doesNotMatch(
    source,
    /setDataDashboard\(KONTINGENSI_DATA_DASHBOARD_ANGGOTA\)/,
  );
  assert.match(source, /Identitas keanggotaan belum tersedia pada sesi ini/);
});
