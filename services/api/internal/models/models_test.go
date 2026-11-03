package models

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestSensitiveModelFieldsAreExcludedFromJSON(t *testing.T) {
	cases := []struct {
		name   string
		value  any
		hidden []string
	}{
		{
			name:   "token hash",
			value:  Token{ID: 1, TokenHash: "must-not-leak"},
			hidden: []string{"must-not-leak", "token_hash"},
		},
		{
			name:   "document storage fields",
			value:  Dokumen{ID: 2, PathMinIO: "private/object/key", IDIndividu: 3, DiverifikasiOleh: intPointer(4)},
			hidden: []string{"private/object/key", "id_individu", "diverifikasi_oleh"},
		},
		{
			name:   "member document storage key",
			value:  AnggotaDokumen{ID: 5, StorageKey: "private/member/key"},
			hidden: []string{"private/member/key", "storage_key"},
		},
	}
	for _, test := range cases {
		t.Run(test.name, func(t *testing.T) {
			encoded, err := json.Marshal(test.value)
			if err != nil {
				t.Fatal(err)
			}
			for _, hidden := range test.hidden {
				if strings.Contains(string(encoded), hidden) {
					t.Errorf("JSON unexpectedly contains hidden value %q: %s", hidden, encoded)
				}
			}
		})
	}
}

func intPointer(value int) *int { return &value }
