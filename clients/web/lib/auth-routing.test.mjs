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
