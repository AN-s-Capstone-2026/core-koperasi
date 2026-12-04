package repositories

import (
	"encoding/json"

	"koperasi-api/internal/models"
)

// Helper konversi nilai JSONB <-> tipe Go untuk kolom array teks dan daftar
// jabatan aktif. Ditempatkan di satu file agar repository modul pengurus tidak
// mengulang logika parsing.

// decodeStringArray membaca kolom JSONB berisi array string.
// Nilai NULL/tidak valid menghasilkan slice kosong, bukan error, karena kolom
// konfigurasi selalu boleh kosong.
func decodeStringArray(raw []byte) []string {
	if len(raw) == 0 {
		return []string{}
	}
	var out []string
	if err := json.Unmarshal(raw, &out); err != nil {
		return []string{}
	}
	if out == nil {
		return []string{}
	}
	return out
}

// encodeStringArray menyiapkan nilai JSONB dari slice string.
func encodeStringArray(values []string) ([]byte, error) {
	if values == nil {
		values = []string{}
	}
	return json.Marshal(values)
}

// decodeJabatanAktif membaca agregat JSON jabatan aktif anggota.
func decodeJabatanAktif(raw []byte) []models.BukuAnggotaJabatanAktif {
	if len(raw) == 0 {
		return []models.BukuAnggotaJabatanAktif{}
	}
	var out []models.BukuAnggotaJabatanAktif
	if err := json.Unmarshal(raw, &out); err != nil {
		return []models.BukuAnggotaJabatanAktif{}
	}
	if out == nil {
		return []models.BukuAnggotaJabatanAktif{}
	}
	return out
}
