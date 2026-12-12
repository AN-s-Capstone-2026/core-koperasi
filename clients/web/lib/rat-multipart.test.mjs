import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

/**
 * AC42: alur RAT memakai kontrak produksi, bukan payload metadata mock.
 *
 * R5 wajib `multipart/form-data` (`jenis` + `file`) dan server menurunkan MIME,
 * ukuran, serta peran pengunggah dari berkas dan sesi.
 */
const ratLib = new URL("./rat.ts", import.meta.url);
const ratMock = new URL("../mock/rat-api.mjs", import.meta.url);
const typePath = new URL("../types/rat.ts", import.meta.url);

test("unggahDokumenRat mengirim multipart dengan jenis dan file saja", async () => {
  const source = await readFile(ratLib, "utf8");

  assert.match(source, /new FormData\(\)/);
  assert.match(source, /body\.set\("jenis", payload\.jenis\)/);
  assert.match(source, /body\.set\("file", payload\.file, payload\.file\.name\)/);
  // Metadata keamanan tidak boleh dikirim klien.
  assert.doesNotMatch(source, /body\.set\("mime"/);
  assert.doesNotMatch(source, /body\.set\("ukuran"/);
  assert.doesNotMatch(source, /body\.set\("peran_pengunggah"/);
  // FormData harus membiarkan browser menetapkan boundary.
  assert.match(source, /!\(init\.body instanceof FormData\)/);
});

test("payload unggah tidak lagi menerima metadata file", async () => {
  const source = await readFile(typePath, "utf8");
  const awal = source.indexOf("export interface UnggahDokumenRatPayload");
  assert.ok(awal >= 0, "UnggahDokumenRatPayload harus ada");
  const blok = source.slice(awal, source.indexOf("}", awal));

  assert.match(blok, /jenis: JenisDokumenRat/);
  assert.match(blok, /file: File/);
  assert.doesNotMatch(blok, /nama_file/);
  assert.doesNotMatch(blok, /ukuran/);
  assert.doesNotMatch(blok, /peran_pengunggah/);
  assert.doesNotMatch(blok, /mime/);
});

test("mock RAT mem-parsing multipart dan menolak payload metadata lama", async () => {
  const source = await readFile(ratMock, "utf8");

  assert.match(source, /function parseMultipart\(/);
  assert.match(source, /peranDariSesi\(req\)/);
  assert.match(source, /%PDF-/);
  // Jalur JSON lama harus sudah tidak ada.
  assert.doesNotMatch(source, /payload\.peran_pengunggah/);
  assert.doesNotMatch(source, /payload\.nama_file/);
  assert.doesNotMatch(source, /payload\.mime/);
  // R6 dan R7 ikut disediakan supaya pratinjau nyata bisa diuji di mock.
  assert.ok(
    source.includes("\\/dokumen\\/(\\d+)$/"),
    "handler dokumen per-id (R6) harus terdaftar di mock",
  );
  assert.ok(
    source.includes('url.searchParams.get("format")'),
    "R6 harus mendukung format=json",
  );
  assert.match(source, /Content-Disposition/);
});
