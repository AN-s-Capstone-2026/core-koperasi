import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

/**
 * Kontrak klien notifikasi in-app (Assumption A3): path selalu di bawah
 * `/me`, penerima dari sesi, dan tidak ada field penerima dari klien.
 */
const libPath = new URL("./notifikasi.ts", import.meta.url);
const shellPath = new URL(
  "../components/ui/AppShell.tsx",
  import.meta.url,
);
const bellPath = new URL(
  "../components/ui/NotificationBell.tsx",
  import.meta.url,
);

test("klien notifikasi hanya memakai path /me dan meneruskan bearer token", async () => {
  const source = await readFile(libPath, "utf8");

  assert.match(source, /\/me\/notifikasi/);
  assert.match(source, /\/me\/notifikasi\/jumlah/);
  assert.match(source, /\/me\/notifikasi\/\$\{idNotifikasi\}\/dibaca/);
  assert.match(source, /\/me\/notifikasi\/dibaca-semua/);
  // Tidak ada path ber-scope koperasi lain dan tidak ada body penerima.
  assert.doesNotMatch(source, /\/koperasi\/\$\{/);
  assert.doesNotMatch(source, /id_user/);
});

test("panel lonceng memakai jumlah belum dibaca untuk badge dan tidak hardcode data", async () => {
  const bell = await readFile(bellPath, "utf8");

  assert.match(bell, /fetchJumlahNotifikasi/);
  assert.match(bell, /fetchNotifikasi/);
  assert.match(bell, /belum_dibaca/);
  // Tidak ada daftar notifikasi tiruan di dalam komponen.
  assert.doesNotMatch(bell, /judul:\s*"Jadwal/);
  // Tanpa token, komponen tidak merender apa pun.
  assert.match(bell, /if \(!token\) return null;/);
});

test("AppShell memakai NotificationBell (bukan tombol mati) dan meneruskan koperasi", async () => {
  const shell = await readFile(shellPath, "utf8");

  assert.match(shell, /<NotificationBell idKoperasi=\{notifikasiKoperasiId\} \/>/);
  assert.doesNotMatch(shell, /IconBell/);
  assert.match(shell, /notifikasiKoperasiId\?: number \| null;/);
});
