package models

// ----------------------------------------------------------------------------
// Penugasan Pengelola ke unit usaha
// (docs/api/07-unit-usaha-endpoints.md #6–#8, docs/api/07-usulan-pengelola.md
// #1–#3)
//
// `role_unit` adalah nilai TURUNAN dari access_template.code, bukan input
// otoritatif. Satu Pengelola memiliki paling banyak satu unit aktif; satu unit
// dapat memiliki banyak Pengelola.
// ----------------------------------------------------------------------------

// PengelolaUnitItem — satu baris daftar/detail pengelola (#1 dan #6).
//
// Identifier dan unit diproyeksikan ganda: dokumen 07 #6 mensyaratkan
// `id_unit_usaha`/`nama_unit`, sedangkan openapi (`GET /pengelola`) memakai
// `id_karyawan`/`id_unit_kerja` untuk entitas yang sama. Klien lama tetap
// berjalan tanpa perubahan, dan tidak ada field yang saling bertentangan.
type PengelolaUnitItem struct {
	IDPengelola        int      `json:"id_pengelola"`
	IDKaryawan         int      `json:"id_karyawan"`
	IDKoperasi         int      `json:"id_koperasi"`
	IDIndividu         int      `json:"id_individu"`
	IDAnggota          *int     `json:"id_anggota"`
	NIP                string   `json:"nip"`
	Nama               string   `json:"nama"`
	Email              *string  `json:"email"`
	PosisiFungsional   string   `json:"posisi_fungsional"`
	Status             string   `json:"status"`
	IDUnitUsaha        *int     `json:"id_unit_usaha"`
	IDUnitKerja        *int     `json:"id_unit_kerja"`
	NamaUnit           *string  `json:"nama_unit"`
	IDTemplate         *string  `json:"id_template"`
	RoleUnit           *string  `json:"role_unit"`
	PermissionsEfektif []string `json:"permissions_efektif"`
	TanggalMasukKerja  string   `json:"tanggal_masuk_kerja"`
}

// NormalizeAliases menyelaraskan field kembar sebelum dikirim.
func (p *PengelolaUnitItem) NormalizeAliases() {
	p.IDKaryawan = p.IDPengelola
	p.IDUnitKerja = p.IDUnitUsaha
}

// PengelolaUnitPatch — body PATCH /koperasi/:idKoperasi/pengelola/:idPengelola.
//
// Handler membaca keberadaan `id_unit_usaha` secara terpisah karena nilai null
// (melepas unit) berbeda dari field yang tidak dikirim.
type PengelolaUnitPatch struct {
	IDUnitUsaha *int
	IDTemplate  *string
	GantiUnit   bool
}

// PengelolaCreate — body POST /koperasi/:idKoperasi/pengelola (#2).
//
// Kontrak 07-usulan #2 memakai nama field `CreatePengelolaRequest` dari
// openapi, yaitu `id_unit_kerja`; dokumen unit usaha memakai `id_unit_usaha`
// untuk entitas yang sama (doc 07 §F: unit_usaha == unit_kerja). Keduanya
// diterima.
type PengelolaCreate struct {
	IDIndividu        int     `json:"id_individu"`
	NIP               string  `json:"nip"`
	PosisiFungsional  string  `json:"posisi_fungsional"`
	IDUnitUsaha       *int    `json:"id_unit_usaha"`
	IDUnitKerja       *int    `json:"id_unit_kerja"`
	TanggalMasukKerja string  `json:"tanggal_masuk_kerja"`
	IDTemplate        *string `json:"id_template"`
}

// UnitID mengembalikan unit yang diminta dari salah satu nama field.
// `id_unit_usaha` diutamakan bila keduanya dikirim.
func (p PengelolaCreate) UnitID() *int {
	if p.IDUnitUsaha != nil {
		return p.IDUnitUsaha
	}
	return p.IDUnitKerja
}

// AnggotaCreate — body POST /koperasi/:idKoperasi/anggota (#3).
type AnggotaCreate struct {
	IDIndividu     int    `json:"id_individu"`
	IDJenisAnggota int    `json:"id_jenis_anggota"`
	IDUnitKerja    *int   `json:"id_unit_kerja"`
	TanggalMasuk   string `json:"tanggal_masuk"`
}
