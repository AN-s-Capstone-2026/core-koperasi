import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const overviewPath = new URL(
  "../app/dashboard/anggota/_components/OverviewAnggotaView.tsx",
  import.meta.url,
);

test("ringkasan anggota memakai sumber data API yang sama dengan submenu tagihan", async () => {
  const source = await readFile(overviewPath, "utf8");

  assert.match(source, /fetchDataDashboardAnggota/);
  assert.match(source, /dataDashboard\?\.ringkasan/);
  assert.doesNotMatch(source, /KONTINGENSI_/);
  assert.doesNotMatch(source, /DUMMY_/);
});

test("identitas anggota pada ringkasan berasal dari sesi, bukan konstanta", async () => {
  const source = await readFile(overviewPath, "utf8");

  // no_anggota / status / jenis / unit kerja dibaca dari `user.anggota`
  // (GET /me/anggota) — tidak ada literal identitas contoh.
  assert.match(source, /const keanggotaan = user\?\.anggota;/);
  assert.match(source, /keanggotaan\?\.no_anggota/);
  assert.match(source, /keanggotaan\?\.status_keanggotaan/);
  assert.match(source, /keanggotaan\?\.nama_jenis/);
  assert.match(source, /keanggotaan\?\.unit_kerja/);
  assert.doesNotMatch(source, /ANG-2023-0842/);
  assert.doesNotMatch(source, /Koperasi Simpan Pinjam Sejahtera Bersama/);
  assert.doesNotMatch(source, /Mode Simulasi/);
});

test("hook sesi meneruskan detail keanggotaan ke view", async () => {
  const hookPath = new URL(
    "../app/dashboard/_hooks/useDashboardSession.ts",
    import.meta.url,
  );
  const source = await readFile(hookPath, "utf8");

  assert.match(source, /fetchMeAnggota/);
  assert.match(source, /anggota: meAnggota \?\? data\.anggota/);
});
