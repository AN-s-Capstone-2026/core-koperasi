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
  assert.doesNotMatch(source, /DUMMY_RINGKASAN_TAGIHAN/);
  assert.doesNotMatch(source, /DUMMY_DATA_DASHBOARD_ANGGOTA/);
});
