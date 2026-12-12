package repositories

import (
	"context"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// Querier — interface yang dipenuhi oleh *pgxpool.Pool dan pgx.Tx.
// Ini memungkinkan repository untuk bekerja dengan pool biasa (tanpa transaction)
// atau tx (dengan transaction), tanpa ubah method body.
type Querier interface {
	Exec(ctx context.Context, sql string, arguments ...any) (pgconn.CommandTag, error)
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}
