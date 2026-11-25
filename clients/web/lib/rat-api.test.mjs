import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("buatRat meneruskan Idempotency-Key milik intent pemanggil", async () => {
  const source = await readFile(new URL("./rat.ts", import.meta.url), "utf8");
  assert.match(source, /buatRat\([\s\S]*idempotencyKey: string/);
  assert.match(source, /headers: \{ "Idempotency-Key": idempotencyKey \}/);
});
