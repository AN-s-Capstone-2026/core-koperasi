package models

// Model untuk modul akses pengelola (docs/api/11-pengelola-access-endpoints.md).
//
// Catatan penamaan: `models.PengelolaListItem` / `models.PengelolaDetail` sudah
// dipakai modul kepegawaian, jadi seluruh tipe di sini diberi awalan
// `Access*` / `PengelolaAccess*` agar tidak bertabrakan.

// AccessPermissionItem — satu baris katalog `permission` dalam bentuk yang
// dipakai klien. `resource`/`action` adalah alias `modul`/`aksi` agar sesuai
// `PermissionDefinition` pada clients/web/types/pengelola-access.ts.
type AccessPermissionItem struct {
	Code        string `json:"code"`
	Modul       string `json:"modul"`
	Aksi        string `json:"aksi"`
	Resource    string `json:"resource"`
	Action      string `json:"action"`
	Label       string `json:"label"`
	Group       string `json:"group"`
	Description string `json:"description"`
}

// AccessPermissionModule — katalog permission yang sudah dikelompokkan per
// modul (A1: "Katalog permission assignable", grouped by module).
type AccessPermissionModule struct {
	Modul       string                 `json:"modul"`
	Label       string                 `json:"label"`
	Permissions []AccessPermissionItem `json:"permissions"`
}

// AccessTemplatePermissionRow — baris `access_template_permission` yang sudah
// di-join dengan katalog `permission`.
type AccessTemplatePermissionRow struct {
	Code        string `json:"code"`
	Modul       string `json:"modul"`
	Aksi        string `json:"aksi"`
	Label       string `json:"label"`
	Group       string `json:"group"`
	Description string `json:"description"`
}

// AccessTemplate — bentuk template sesuai docs/api/11 §"Bentuk Template".
type AccessTemplate struct {
	IDTemplate           string   `json:"id_template"`
	IDKoperasi           *int     `json:"id_koperasi"`
	Code                 string   `json:"code"`
	Name                 string   `json:"name"`
	Description          *string  `json:"description"`
	Source               string   `json:"source"`
	IsEditable           bool     `json:"is_editable"`
	IsDeletable          bool     `json:"is_deletable"`
	Permissions          []string `json:"permissions"`
	AssignedManagerCount int      `json:"assigned_manager_count"`
	CreatedAt            string   `json:"created_at"`
	UpdatedAt            string   `json:"updated_at"`
}

// AccessTemplateDetail — A4: detail template + baris permission yang sudah
// dikelompokkan per modul.
type AccessTemplateDetail struct {
	AccessTemplate
	PermissionModules []AccessPermissionModule `json:"permission_modules"`
}

// AccessTemplateRef — ringkasan template yang ditempel pada konteks pengelola
// (A7/A8).
type AccessTemplateRef struct {
	IDTemplate string `json:"id_template"`
	Code       string `json:"code"`
	Name       string `json:"name"`
	Source     string `json:"source"`
}

// AccessDirectGrant — satu baris override langsung pada `hak_akses_pengelola`.
// IDUnitKerja dibaca defensif dari `to_jsonb(row)->>'id_unit_kerja'` sehingga
// tetap NULL bila kolom scope unit belum ada pada database.
type AccessDirectGrant struct {
	Code              string `json:"code"`
	IDUnitKerja       *int   `json:"id_unit_kerja"`
	TanggalDitetapkan string `json:"tanggal_ditetapkan"`
}

// PengelolaAccessTarget — baris `pengelola` + nama individu, dipakai untuk
// memastikan tenant & status sebelum mutasi.
type PengelolaAccessTarget struct {
	ID          int     `json:"id_pengelola"`
	IDKoperasi  int     `json:"id_koperasi"`
	IDIndividu  int     `json:"id_individu"`
	IDUnitKerja *int    `json:"id_unit_kerja"`
	NIP         string  `json:"nip"`
	Nama        string  `json:"nama"`
	Status      string  `json:"status"`
	IDTemplate  *string `json:"id_template"`
}

// PengelolaAccessListItem — pengelola + template aktif + permission efektif.
type PengelolaAccessListItem struct {
	IDKaryawan          int                `json:"id_pengelola"`
	NIP                 string             `json:"nip"`
	Nama                string             `json:"nama"`
	Status              string             `json:"status"`
	IDUnitKerja         *int               `json:"id_unit_kerja"`
	NamaUnit            *string            `json:"nama_unit"`
	AccessTemplate      *AccessTemplateRef `json:"access_template"`
	TemplatePermissions []string           `json:"template_permissions"`
	DirectPermissions   []string           `json:"direct_permissions"`
	Permissions         []string           `json:"permissions"`
}

// PengelolaAccessDetail — hasil perhitungan permission efektif untuk satu
// pengelola (template ∪ override langsung, dengan scope unit).
type PengelolaAccessDetail struct {
	IDKaryawan          int                 `json:"id_pengelola"`
	IDKoperasi          int                 `json:"id_koperasi"`
	NIP                 string              `json:"nip"`
	Nama                string              `json:"nama"`
	Status              string              `json:"status"`
	IDUnitKerja         *int                `json:"id_unit_kerja"`
	NamaUnit            *string             `json:"nama_unit"`
	AccessTemplate      *AccessTemplateRef  `json:"access_template"`
	TemplatePermissions []string            `json:"template_permissions"`
	DirectGrants        []AccessDirectGrant `json:"direct_permissions"`
	Permissions         []string            `json:"permissions"`
}

// AccessUnitUsaha — ringkasan unit usaha pada konteks pengelola (A8).
type AccessUnitUsaha struct {
	IDUnitUsaha int      `json:"id_unit_usaha"`
	NamaUnit    string   `json:"nama_unit"`
	JenisLabel  *string  `json:"jenis_label"`
	Alamat      *string  `json:"alamat"`
	Status      string   `json:"status"`
	ModulAktif  []string `json:"modul_aktif"`
}

// PengelolaAccessContext — A8 `GET /me/pengelola`.
type PengelolaAccessContext struct {
	IDPengelola    int                `json:"id_pengelola"`
	IDKoperasi     int                `json:"id_koperasi"`
	NamaKoperasi   *string            `json:"nama_koperasi,omitempty"`
	Status         string             `json:"status"`
	UnitUsaha      *AccessUnitUsaha   `json:"unit_usaha"`
	AccessTemplate *AccessTemplateRef `json:"access_template"`
	Permissions    []string           `json:"permissions"`
}

// PengelolaAccessAssignment — respons A7 setelah template diganti.
// `id_unit_kerja` sengaja dipertahankan apa adanya (tidak berubah).
type PengelolaAccessAssignment struct {
	IDKaryawan     int                `json:"id_pengelola"`
	IDKoperasi     int                `json:"id_koperasi"`
	IDUnitKerja    *int               `json:"id_unit_kerja"`
	AccessTemplate *AccessTemplateRef `json:"access_template"`
	Permissions    []string           `json:"permissions"`
}

// PengelolaAccessPermissionCheck — hasil pemeriksaan satu kode permission.
type PengelolaAccessPermissionCheck struct {
	IDKaryawan int    `json:"id_pengelola"`
	Permission string `json:"permission"`
	Allowed    bool   `json:"allowed"`
	Source     string `json:"source"` // TEMPLATE | DIRECT | NONE
}
