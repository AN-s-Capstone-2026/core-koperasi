package repositories

import (
	"testing"

	"github.com/jackc/pgx/v5/pgconn"
)

func TestIsUniqueViolation(t *testing.T) {
	tests := []struct {
		name string
		err  error
		want bool
	}{
		{name: "postgres unique constraint", err: &pgconn.PgError{Code: "23505"}, want: true},
		{name: "other postgres error", err: &pgconn.PgError{Code: "23503"}, want: false},
		{name: "ordinary error", err: errForRepositoryTest{}, want: false},
		{name: "nil", err: nil, want: false},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			if got := IsUniqueViolation(test.err); got != test.want {
				t.Errorf("IsUniqueViolation() = %v, want %v", got, test.want)
			}
		})
	}
}

type errForRepositoryTest struct{}

func (errForRepositoryTest) Error() string { return "ordinary error" }
