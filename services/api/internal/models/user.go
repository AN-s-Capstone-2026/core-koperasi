package models

import "time"

// User merepresentasikan tabel `users` di database.
//
// Kenapa field pointer (*string, *int)?
// - Kolom yang boleh NULL di DB → pakai pointer
// - Kolom yang NOT NULL → pakai tipe biasa
//
// Contoh: IDIndividu boleh NULL (bot tidak punya individu),
// jadi tipe-nya *int (bisa nil).
type User struct {
	ID                 int       `json:"id_user"`
	IDIndividu         *int      `json:"id_individu,omitempty"`
	Username           *string   `json:"username,omitempty"`
	Email              *string   `json:"email,omitempty"`
	Password           *string   `json:"-"` // "-" = jangan pernah kirim ke JSON!
	EmailTerverifikasi bool      `json:"email_terverifikasi"`
	Status             string    `json:"status"`
	CreatedAt          time.Time `json:"created_at"`
	UpdatedAt          time.Time `json:"updated_at"`
}
