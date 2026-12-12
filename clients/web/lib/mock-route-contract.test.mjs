import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("mock hanya memiliki satu handler GET daftar Pengelola tenant", async () => {
  const source = await readFile(new URL("../mock/mock-api.mjs", import.meta.url), "utf8");
  const route = 'p.match(/^\\/koperasi\\/(\\d+)\\/pengelola$/)) && req.method === "GET"';
  assert.equal(source.split(route).length - 1, 1);
});
