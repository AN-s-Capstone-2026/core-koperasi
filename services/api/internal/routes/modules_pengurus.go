package routes

import (
	"github.com/gofiber/fiber/v3"

	"koperasi-api/internal/middleware"
)

// registerPengurusModule — docs/api/06-pengurus-endpoints.md #1–#21.
//
// Otorisasi: middleware.AuthRequired untuk identitas, RequireKoperasiRole untuk
// keanggotaan koperasi, lalu RequireKoperasiPermission untuk aksi yang
// kontraknya menyebut permission. Dokumen 06 hanya menetapkan satu kode untuk
// modul ini — `anggota.update` (tabel error #13/#14/#21) — sehingga route
// baca-dropdown #15–#17 cukup memakai gerbang peran (kontrak tidak menyebut
// permission khusus), dan service tetap menegakkan aturan yang sama sebagai
// lapis kedua.
func registerPengurusModule(app *fiber.App, deps ModuleDeps) {
	auth := middleware.AuthRequired(deps.AuthSvc)

	// #1 GET /me/pengurus
	app.Get("/me/pengurus", auth, deps.Pengurus.MePositions)

	// #11 GET /berkas/:idBerkas (pengurus pemilik koperasi atau pemilik)
	app.Get("/berkas/:idBerkas", auth, deps.Berkas.Download)

	kop := app.Group("/koperasi/:idKoperasi", auth,
		middleware.RequireKoperasiRole(deps.ScopeSvc))
	update := middleware.RequireKoperasiPermission(deps.ScopeSvc, "anggota.update")

	// #4/#5 konfigurasi pendaftaran
	kop.Get("/pendaftaran/konfigurasi", update, deps.Pengurus.RegistrationConfiguration)
	kop.Put("/pendaftaran/konfigurasi", update, deps.Pengurus.SaveRegistrationConfiguration)

	// #6–#10 verifikasi pendaftaran
	kop.Get("/pendaftaran", update, deps.Pengurus.ListRegistrations)
	kop.Get("/pendaftaran/:idPendaftaran", update, deps.Pengurus.RegistrationDetail)
	kop.Patch("/pendaftaran/:idPendaftaran/status", update, deps.Pengurus.MoveRegistrationToReview)
	kop.Post("/pendaftaran/:idPendaftaran/setujui", update, deps.Pengurus.ApproveRegistration)
	kop.Post("/pendaftaran/:idPendaftaran/tolak", update, deps.Pengurus.RejectRegistration)

	// #12–#14 buku anggota
	kop.Get("/anggota", update, deps.Pengurus.ListMembers)
	kop.Get("/anggota/:idAnggota", update, deps.Pengurus.MemberDetail)
	kop.Patch("/anggota/:idAnggota", update, deps.Pengurus.UpdateMember)

	// #15–#17 dropdown (cukup peran struktural aktif)
	kop.Get("/jenis-anggota", deps.Pengurus.JenisAnggotaOptions)
	kop.Get("/unit-kerja", deps.Pengurus.UnitKerjaOptions)
	kop.Get("/jabatan", deps.Pengurus.JabatanOptions)

	// #18/#19 jabatan anggota
	kop.Post("/anggota/:idAnggota/jabatan", update, deps.Pengurus.AddMemberPosition)
	kop.Patch("/anggota/:idAnggota/jabatan/:idJabatan", update, deps.Pengurus.UpdateMemberPosition)

	// #20/#21 peran anggota
	kop.Get("/peran", deps.Pengurus.PeranOptions)
	kop.Put("/anggota/:idAnggota/peran", update, deps.Pengurus.ChangeMemberRole)
}
