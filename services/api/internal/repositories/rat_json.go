package repositories

import "encoding/json"

// decodeJSONArray membaca kolom JSONB berisi array objek ke slice tipe T.
// Nilai NULL/tidak valid menghasilkan slice kosong, bukan error, karena kolom
// agregat selalu boleh kosong.
func decodeJSONArray[T any](raw []byte) []T {
	if len(raw) == 0 {
		return []T{}
	}
	var out []T
	if err := json.Unmarshal(raw, &out); err != nil {
		return []T{}
	}
	if out == nil {
		return []T{}
	}
	return out
}

func jsonMarshal(value any) ([]byte, error) {
	return json.Marshal(value)
}

// nullableJSON mengubah slice kosong menjadi NULL agar kolom JSONB opsional
// tidak menyimpan string kosong yang bukan JSON valid.
func nullableJSON(raw []byte) any {
	if len(raw) == 0 {
		return nil
	}
	return string(raw)
}
