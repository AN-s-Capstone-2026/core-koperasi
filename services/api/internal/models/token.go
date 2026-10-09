package models

import "time"

// Token merepresentasikan tabel `token`.
// Dipakai untuk verifikasi email, reset password, undangan.
type Token struct {
	ID                int        `json:"id_token"`
	IDUser            int        `json:"id_user"`
	Jenis             string     `json:"jenis"` // "verify_email", "reset_password", dll
	TokenHash         string     `json:"-"`     // jangan kirim hash ke JSON
	TanggalDibuat     time.Time  `json:"tanggal_dibuat"`
	TanggalKadaluarsa time.Time  `json:"tanggal_kadaluarsa"`
	TanggalDipakai    *time.Time `json:"tanggal_dipakai,omitempty"` // boleh NULL
	Status            string     `json:"status"`
	IPDibuat          *string    `json:"ip_dibuat,omitempty"`
	IPDipakai         *string    `json:"ip_dipakai,omitempty"`
}
