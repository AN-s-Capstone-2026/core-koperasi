import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("Generate Tagihan tersambung dari halaman pengurus dan refresh saat berhasil", async () => {
  const page = await read("../app/dashboard/pengurus/simpanan/page.tsx");
  assert.match(page, /<GenerateTagihanDialog/);
  assert.match(page, /onSukses=\{reload\}/);
  assert.match(page, /dapatGenerate.*simpanan\.config/);
});

test("Manajemen Pengguna terhubung ke halaman pengurus dan sidebar", async () => {
  const page = await read("../app/dashboard/pengurus/pengguna/page.tsx");
  const nav = await read("../app/dashboard/pengurus/_config/nav.ts");
  assert.match(page, /<ManajemenPenggunaWorkspace/);
  assert.match(nav, /href: "\/dashboard\/pengurus\/pengguna"/);
});

test("halaman anggota memakai guard simpanan dan tidak memanggil route pengurus sebagai tab", async () => {
  const page = await read("../app/dashboard/anggota/tugas/simpanan/page.tsx");
  const tabs = await read("../app/dashboard/pengurus/simpanan/_components/SimpananTabs.tsx");
  assert.match(page, /<TugasAnggotaGuard slug="simpanan"/);
  assert.match(page, /<SimpananTabs basePath=\{BASE_PATH\} permissions=\{permissions\}/);
  assert.match(tabs, /tab\.href\.replace\(SIMPANAN_TABS\[0\]\.href, basePath\)/);
});
