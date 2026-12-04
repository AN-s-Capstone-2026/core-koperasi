import assert from "node:assert/strict";
import test from "node:test";

test("login and profile use the real auth API instead of the data mock server", async () => {
  const originalFetch = globalThis.fetch;
  const originalApiUrl = process.env.NEXT_PUBLIC_API_URL;
  const originalAuthApiUrl = process.env.NEXT_PUBLIC_AUTH_API_URL;
  const requestedUrls = [];

  process.env.NEXT_PUBLIC_API_URL = "http://localhost:8787";
  process.env.NEXT_PUBLIC_AUTH_API_URL = "http://127.0.0.1:8000";
  globalThis.fetch = async (url) => {
    requestedUrls.push(String(url));
    if (String(url).endsWith("/me")) {
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            id_user: 4,
            email: "anggota@koperasi.local",
            username: "anggota",
            status: "Aktif",
            email_terverifikasi: true,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    return new Response(
      JSON.stringify({
        success: false,
        error: { code: "INVALID_CREDENTIALS", message: "invalid credentials" },
      }),
      { status: 401, headers: { "Content-Type": "application/json" } },
    );
  };

  try {
    const auth = await import(`./auth.ts?auth-routing=${Date.now()}`);
    await auth.loginUser({
      identity: "anggota@koperasi.local",
      password: "password-salah",
    });
    const profile = await auth.fetchCurrentUser("access-token");

    assert.deepEqual(requestedUrls, [
      "http://127.0.0.1:8000/auth/login",
      "http://127.0.0.1:8000/me",
    ]);
    assert.equal(profile.email, "anggota@koperasi.local");
    assert.equal(auth.API_BASE_URL, "http://localhost:8787");
  } finally {
    globalThis.fetch = originalFetch;
    if (originalApiUrl === undefined) delete process.env.NEXT_PUBLIC_API_URL;
    else process.env.NEXT_PUBLIC_API_URL = originalApiUrl;
    if (originalAuthApiUrl === undefined)
      delete process.env.NEXT_PUBLIC_AUTH_API_URL;
    else process.env.NEXT_PUBLIC_AUTH_API_URL = originalAuthApiUrl;
  }
});

// Regresi: build produksi hanya mengoper NEXT_PUBLIC_API_URL (`/api`). Sebelum
// perbaikan, auth jatuh ke literal 127.0.0.1:8000 yang ikut ter-inline ke
// bundle sehingga login gagal di Docker/tunnel/IP LAN.
test("auth falls back to NEXT_PUBLIC_API_URL instead of a loopback literal", async () => {
  const originalFetch = globalThis.fetch;
  const originalApiUrl = process.env.NEXT_PUBLIC_API_URL;
  const originalAuthApiUrl = process.env.NEXT_PUBLIC_AUTH_API_URL;
  const requestedUrls = [];

  process.env.NEXT_PUBLIC_API_URL = "/api";
  delete process.env.NEXT_PUBLIC_AUTH_API_URL;
  globalThis.fetch = async (url) => {
    requestedUrls.push(String(url));
    return new Response(
      JSON.stringify({
        success: false,
        error: { code: "INVALID_CREDENTIALS", message: "invalid credentials" },
      }),
      { status: 401, headers: { "Content-Type": "application/json" } },
    );
  };

  try {
    const auth = await import(`./auth.ts?auth-prod-fallback=${Date.now()}`);
    assert.equal(auth.AUTH_API_BASE_URL, "/api");
    assert.doesNotMatch(auth.AUTH_API_BASE_URL, /127\.0\.0\.1|localhost/);

    await auth.loginUser({ identity: "anggota", password: "salah" });
    await auth.logoutUser("access-token");

    assert.deepEqual(requestedUrls, ["/api/auth/login", "/api/auth/logout"]);
    for (const url of requestedUrls) {
      assert.doesNotMatch(url, /127\.0\.0\.1:8000/);
    }
  } finally {
    globalThis.fetch = originalFetch;
    if (originalApiUrl === undefined) delete process.env.NEXT_PUBLIC_API_URL;
    else process.env.NEXT_PUBLIC_API_URL = originalApiUrl;
    if (originalAuthApiUrl === undefined)
      delete process.env.NEXT_PUBLIC_AUTH_API_URL;
    else process.env.NEXT_PUBLIC_AUTH_API_URL = originalAuthApiUrl;
  }
});

// Sumber kebenaran build: Dockerfile wajib meneruskan variabel auth, dan
// compose wajib mengoper nilainya, supaya origin auth terpisah tetap bisa
// dikonfigurasi tanpa mengembalikan fallback loopback.
test("Dockerfile and compose forward the auth API origin to the build", async () => {
  const { readFile } = await import("node:fs/promises");
  const dockerfile = await readFile(
    new URL("../Dockerfile", import.meta.url),
    "utf8",
  );
  const compose = await readFile(
    new URL("../../../compose.yaml", import.meta.url),
    "utf8",
  );

  assert.match(dockerfile, /ARG NEXT_PUBLIC_AUTH_API_URL/);
  assert.match(dockerfile, /ENV NEXT_PUBLIC_AUTH_API_URL=\$\{NEXT_PUBLIC_AUTH_API_URL\}/);
  assert.match(compose, /NEXT_PUBLIC_AUTH_API_URL/);
});
