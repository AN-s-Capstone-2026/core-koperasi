package services

import (
	"context"
	"errors"
	"testing"
)

func TestPengelolaListValidatesPaginationBeforeDatabaseAccess(t *testing.T) {
	service := &PengelolaService{}
	for _, test := range []struct {
		name  string
		page  int
		limit int
	}{
		{name: "zero page", page: 0, limit: 20},
		{name: "limit above maximum", page: 1, limit: 101},
		{name: "offset overflow", page: int(^uint(0) >> 1), limit: 2},
	} {
		t.Run(test.name, func(t *testing.T) {
			_, _, err := service.List(context.Background(), nil, nil, test.page, test.limit)
			if !errors.Is(err, ErrPengelolaInvalidInput) {
				t.Fatalf("expected invalid input, got %v", err)
			}
		})
	}
}

func TestValidPengelolaStatus(t *testing.T) {
	for _, status := range []string{"Aktif", "Nonaktif", "Cuti", "Resign"} {
		if !validPengelolaStatus(status) {
			t.Errorf("expected %q to be valid", status)
		}
	}
	for _, status := range []string{"", "Keluar", "aktif"} {
		if validPengelolaStatus(status) {
			t.Errorf("expected %q to be invalid", status)
		}
	}
}
