import { createServer } from "node:http";

const PORT = Number(process.env.PORT) || 8787;
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, OPTIONS",
};
const json = (res, body, code = 200) => {
  res.writeHead(code, { ...CORS, "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
};

// ---- edit this state to drive each test scenario ----
const state = {
  pengurus: [
    { id_koperasi: 3, id_jabatan: 1, jabatan: "Ketua",
      periode_mulai: "2026-01-15", periode_selesai: null, status: "Aktif",
      koperasi: { nama_koperasi: "Koperasi Sejahtera" } },
    { id_koperasi: 4, id_jabatan: 2, jabatan: "Sekretaris",
      periode_mulai: "2025-02-01", periode_selesai: "2026-02-01", status: "Selesai",
      koperasi: { nama_koperasi: "Koperasi Makmur" } },
  ],
  konfigurasi: { status: "Open", syarat_berkas: [
    { id_syarat: 12, nama_berkas: "Kartu Tanda Penduduk", wajib: true,
      tipe_file: ["pdf", "jpg"], max_size_kb: 2048, urutan: 1 },
  ]},
  // Satu sumber kebenaran: endpoint list dan detail membaca array yang sama,
  // supaya perubahan status langsung terlihat di kedua halaman.
  pendaftaran: [
    { id_pendaftaran: 41, nama_pendaftar: "Siti Aminah", email: "siti@example.com",
      nik: "3201**********12", no_telepon: "+62812****1234",
      tanggal_ajuan: "2026-10-17T09:12:00Z", status: "Diajukan",
      catatan: null, tanggal_verifikasi: null,
      berkas: [{ id_berkas: 88, id_syarat: 12, nama_syarat: "Kartu Tanda Penduduk",
        nama_file: "ktp.pdf", ukuran: 812345, mime: "application/pdf" }] },
    { id_pendaftaran: 42, nama_pendaftar: "Agus Salim", email: null,
      nik: "3201**********34", no_telepon: "+62813****5678",
      tanggal_ajuan: "2026-10-16T14:05:00Z", status: "Disetujui",
      catatan: null, tanggal_verifikasi: "2026-10-16T15:00:00Z", berkas: [] },
  ],
};

/**
 * Skenario peran untuk menguji Switch Role. Jalankan dengan, mis.:
 *   $env:SKENARIO="anggota"; node mock/mock-api.mjs
 * - pengurus (default): Ketua aktif  -> Anggota + Pengurus (switcher tampil)
 * - anggota           : tanpa jabatan -> satu peran (switcher tersembunyi)
 * - pengawas          : Ketua Pengawas -> Anggota + Pengawas ("Segera")
 * - konflik           : pengurus + pengawas sekaligus -> Pengawas disembunyikan
 */
const SKENARIO = process.env.SKENARIO || "pengurus";
const jabatanPengawas = (id, nama) => ({
  id_koperasi: 3, id_jabatan: id, jabatan: nama,
  periode_mulai: "2026-01-15", periode_selesai: null, status: "Aktif",
  koperasi: { nama_koperasi: "Koperasi Sejahtera" },
});
const dataPengurus = () => {
  if (SKENARIO === "anggota") return [];
  if (SKENARIO === "pengawas") return [jabatanPengawas(4, "Ketua Pengawas")];
  if (SKENARIO === "konflik")
    return [...state.pengurus, jabatanPengawas(5, "Anggota Pengawas")];
  return state.pengurus;
};

/** Cari satu formulir berdasarkan id (path param selalu string). */
const cariPendaftaran = (id) =>
  state.pendaftaran.find((d) => d.id_pendaftaran === Number(id));

/** Proyeksi baris tabel: endpoint list hanya mengirim field ringkas. */
const ringkas = ({ id_pendaftaran, nama_pendaftar, email, tanggal_ajuan, status }) =>
  ({ id_pendaftaran, nama_pendaftar, email, tanggal_ajuan, status });

const STATUS_AKHIR = ["Disetujui", "Ditolak"];

/** Error standar sesuai docs/api/02-pengurus-endpoints.md. */
const gagal = (res, code, message, http = 400) =>
  json(res, { success: false, error: { code, message } }, http);


const server = createServer(async (req, res) => {
  if (req.method === "OPTIONS") { res.writeHead(204, CORS); return res.end(); }

  const url = new URL(req.url, `http://localhost:${PORT}`);
  const p = url.pathname;
  let body = "";
  for await (const chunk of req) body += chunk;
  let payload = {};
  if (body) {
    try {
      payload = JSON.parse(body);
    } catch {
      // Jangan biarkan satu body rusak mematikan seluruh server mock.
      return gagal(res, "INVALID_JSON", "Body bukan JSON yang valid");
    }
  }

  if (p === "/auth/login")
    return json(res, { success: true, data: { access_token: "test-token",
      refresh_token: "test-refresh", user: { id_user: "1", email: "ketua@example.com", status: "Aktif" } } });

  if (p === "/me")
    return json(res, { success: true, data: { id_user: 1, email: "ketua@example.com",
      username: "ketua", nama: "Budi Santoso", status: "Aktif", email_terverifikasi: true } });

  if (p === "/me/pengurus") return json(res, { success: true, data: dataPengurus() });

  let m;
  if ((m = p.match(/^\/koperasi\/(\d+)\/pendaftaran\/konfigurasi$/))) {
    if (req.method === "PUT") state.konfigurasi = payload;
    return json(res, { success: true, data: state.konfigurasi });
  }
  if ((m = p.match(/^\/koperasi\/(\d+)\/pendaftaran$/))) {
    const status = url.searchParams.get("status");
    const data = state.pendaftaran
      .filter((d) => !status || d.status === status)
      .map(ringkas);
    return json(res, { success: true, data });
  }
  if ((m = p.match(/^\/koperasi\/(\d+)\/pendaftaran\/(\d+)\/status$/))) {
    const d = cariPendaftaran(m[2]);
    if (!d) return gagal(res, "PENDAFTARAN_NOT_FOUND", "Pendaftaran tidak ditemukan", 404);
    if (!(d.status === "Diajukan" && payload.status === "Ditinjau"))
      return gagal(res, "INVALID_STATUS_TRANSITION",
        `Transisi ${d.status} → ${payload.status} tidak diizinkan`, 409);
    d.status = "Ditinjau";
    return json(res, { success: true });
  }
  if ((m = p.match(/^\/koperasi\/(\d+)\/pendaftaran\/(\d+)\/setujui$/))) {
    const d = cariPendaftaran(m[2]);
    if (!d) return gagal(res, "PENDAFTARAN_NOT_FOUND", "Pendaftaran tidak ditemukan", 404);
    if (STATUS_AKHIR.includes(d.status))
      return gagal(res, "INVALID_STATUS_TRANSITION",
        `Pendaftaran sudah berstatus ${d.status}`, 409);
    d.status = "Disetujui";
    d.tanggal_verifikasi = new Date().toISOString();
    return json(res, { success: true, message: "Pendaftaran disetujui" });
  }
  if ((m = p.match(/^\/koperasi\/(\d+)\/pendaftaran\/(\d+)\/tolak$/))) {
    const d = cariPendaftaran(m[2]);
    if (!d) return gagal(res, "PENDAFTARAN_NOT_FOUND", "Pendaftaran tidak ditemukan", 404);
    if (!payload.alasan || !String(payload.alasan).trim())
      return gagal(res, "MISSING_FIELD", "alasan wajib diisi");
    if (STATUS_AKHIR.includes(d.status))
      return gagal(res, "INVALID_STATUS_TRANSITION",
        `Pendaftaran sudah berstatus ${d.status}`, 409);
    d.status = "Ditolak";
    d.catatan = String(payload.alasan).trim();
    d.tanggal_verifikasi = new Date().toISOString();
    return json(res, { success: true, message: "Pendaftaran ditolak" });
  }
  if ((m = p.match(/^\/koperasi\/(\d+)\/pendaftaran\/(\d+)$/))) {
    const d = cariPendaftaran(m[2]);
    if (!d) return gagal(res, "PENDAFTARAN_NOT_FOUND", "Pendaftaran tidak ditemukan", 404);
    return json(res, { success: true, data: d });
  }

  if (p.startsWith("/berkas/")) {
    res.writeHead(200, { ...CORS, "Content-Type": "application/pdf",
      "Content-Disposition": "inline; filename=ktp.pdf" });
    return res.end("%PDF-1.4\n% mock berkas\n");
  }

  // everything else: 404 JSON (the app treats non-JSON 404 as BUKAN_PENGURUS)
  return json(res, { success: false, error: { code: "NOT_FOUND", message: "Mock: belum diimplementasikan" } }, 404);
});

server.listen(PORT, () => console.log(`mock API on http://localhost:${PORT}`));