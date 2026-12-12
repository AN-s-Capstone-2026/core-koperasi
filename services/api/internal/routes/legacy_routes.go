package routes

import "koperasi-api/internal/middleware"

// legacyRoutes adalah inventaris tunggal route lama yang sudah digantikan
// kontrak ber-scope koperasi. Dipakai `middleware.DeprecatedRoutes` di
// `Register`, sehingga header `Deprecation`/`Link` ikut terkirim juga pada
// respons penolakan otorisasi (middleware ini berjalan sebelum AuthRequired).
//
// Rute yang **tidak** ada di sini dan tetap hidup:
//   - `GET /jabatan-anggota` dan `POST /jabatan-anggota` — daftar & penugasan
//     awal; kontrak 06 hanya mengatur #18/#19 per anggota, dan penugasan baru
//     memang lewat #18. `POST` di sini tetap dipakai sebagai jalur tanpa
//     `idKoperasi` di path.
//   - `/pendaftaran-anggota` milik anggota sendiri (buat draft, daftar, detail,
//     submit, batal, riwayat) — kontrak 06 mengatur sisi pengurus.
//   - `GET /anggota/:id/riwayat` — riwayat buku anggota tidak ada di kontrak 06.
//   - `/dokumen/*` — modul berkas generik belum punya pengganti; R5/R7 hanya
//     untuk dokumen RAT.
//   - `/hak-akses/*`, `/jenis-anggota*`, `/struktural*`, `/jabatan`,
//     `/unit-kerja`, `/permissions`, `/koperasi`, `/audit-log`, `/users` —
//     modul administrasi yang belum punya padanan ber-scope koperasi.
//
// Inventaris ini diuji oleh `TestLegacyRoutesSendDeprecationSignal` dan
// `TestStillActiveLegacyRoutesAreNotDeprecated` di deprecation_test.go.
func legacyRoutes() []middleware.DeprecatedRoute {
	return []middleware.DeprecatedRoute{
		// Buku anggota #12–#14 menggantikan seluruh grup `/anggota`, kecuali
		// riwayat (tidak ada di kontrak).
		{Method: "GET", Path: "/anggota", Successor: "/koperasi/{idKoperasi}/anggota"},
		{Method: "POST", Path: "/anggota", Successor: "/koperasi/{idKoperasi}/anggota"},
		{Method: "GET", Path: "/anggota/:id", Successor: "/koperasi/{idKoperasi}/anggota/{idAnggota}"},
		{Method: "PATCH", Path: "/anggota/:id", Successor: "/koperasi/{idKoperasi}/anggota/{idAnggota}"},
		{Method: "DELETE", Path: "/anggota/:id", Successor: "/koperasi/{idKoperasi}/anggota/{idAnggota}"},

		// Verifikasi pendaftaran #6–#10 menggantikan sisi pengurus.
		{Method: "PATCH", Path: "/pendaftaran-anggota/:id/status", Successor: "/koperasi/{idKoperasi}/pendaftaran/{idPendaftaran}/status"},
		{Method: "POST", Path: "/pendaftaran-anggota/:id/setujui", Successor: "/koperasi/{idKoperasi}/pendaftaran/{idPendaftaran}/setujui"},
		{Method: "POST", Path: "/pendaftaran-anggota/:id/tolak", Successor: "/koperasi/{idKoperasi}/pendaftaran/{idPendaftaran}/tolak"},

		// Pengelola #1/#2/#6/#7 ber-scope koperasi.
		{Method: "GET", Path: "/pengelola", Successor: "/koperasi/{idKoperasi}/pengelola"},
		{Method: "POST", Path: "/pengelola", Successor: "/koperasi/{idKoperasi}/pengelola"},
		{Method: "GET", Path: "/pengelola/:id", Successor: "/koperasi/{idKoperasi}/pengelola/{idPengelola}"},
		{Method: "PATCH", Path: "/pengelola/:id", Successor: "/koperasi/{idKoperasi}/pengelola/{idPengelola}"},
		{Method: "DELETE", Path: "/pengelola/:id", Successor: "/koperasi/{idKoperasi}/pengelola/{idPengelola}"},

		// Jabatan anggota #18/#19 menggantikan mutasi tanpa scope koperasi.
		{Method: "POST", Path: "/jabatan-anggota", Successor: "/koperasi/{idKoperasi}/anggota/{idAnggota}/jabatan"},
		{Method: "PATCH", Path: "/jabatan-anggota/:id_anggota/:id_jabatan", Successor: "/koperasi/{idKoperasi}/anggota/{idAnggota}/jabatan/{idJabatan}"},
		{Method: "DELETE", Path: "/jabatan-anggota/:id_anggota/:id_jabatan", Successor: "/koperasi/{idKoperasi}/anggota/{idAnggota}/jabatan/{idJabatan}"},
	}
}
