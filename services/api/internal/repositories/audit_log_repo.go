package repositories

import (
	"context"
	"encoding/json"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type AuditLogRepository struct {
	db Querier
}

func NewAuditLogRepository(db *pgxpool.Pool) *AuditLogRepository {
	return &AuditLogRepository{db: db}
}

type AuditLogDTO struct {
	IDLog      int64   `json:"id_log"`
	IDUser     *int    `json:"id_user"`
	Email      *string `json:"email"`
	Aksi       string  `json:"aksi"`
	Entitas    string  `json:"entitas"`
	IDEntitas  *string `json:"id_entitas"`
	Status     string  `json:"status"`
	IPAddress  *string `json:"ip_address"`
	Keterangan *string `json:"keterangan"`
	Timestamp  string  `json:"timestamp"`
}

type AuditLogDetailDTO struct {
	AuditLogDTO
	DataLama any `json:"data_lama"`
	DataBaru any `json:"data_baru"`
	UserAgent *string `json:"user_agent"`
}

type ListAuditLogFilter struct {
	IDUser         int    // 0 = no filter
	Entitas        string // optional
	Aksi           string // optional
	TanggalDari    string // optional (YYYY-MM-DD)
	TanggalSampai  string // optional (YYYY-MM-DD)
	Page           int
	Limit          int
}

// List — list audit log dengan filter.
func (r *AuditLogRepository) List(ctx context.Context, f ListAuditLogFilter) ([]AuditLogDTO, int, error) {
	where := " WHERE 1=1 "
	args := []any{}
	idx := 1

	if f.IDUser > 0 {
		where += " AND al.id_user = $" + itoa(idx) + " "
		args = append(args, f.IDUser)
		idx++
	}
	if f.Entitas != "" {
		where += " AND al.entitas = $" + itoa(idx) + " "
		args = append(args, f.Entitas)
		idx++
	}
	if f.Aksi != "" {
		where += " AND al.aksi = $" + itoa(idx) + " "
		args = append(args, f.Aksi)
		idx++
	}
	if f.TanggalDari != "" {
		where += " AND al.timestamp >= $" + itoa(idx) + "::date "
		args = append(args, f.TanggalDari)
		idx++
	}
	if f.TanggalSampai != "" {
		where += " AND al.timestamp < ($" + itoa(idx) + "::date + INTERVAL '1 day') "
		args = append(args, f.TanggalSampai)
		idx++
	}

	// Count
	countQ := "SELECT COUNT(*) FROM audit_log al" + where
	var total int
	if err := r.db.QueryRow(ctx, countQ, args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	// Data
	dataQ := `
	SELECT al.id_log, al.id_user, u.email, al.aksi, al.entitas, al.id_entitas,
	       al.status, al.ip_address, al.keterangan,
	       TO_CHAR(al.timestamp, 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
	FROM audit_log al
	LEFT JOIN users u ON u.id_user = al.id_user
	` + where + `
	ORDER BY al.id_log DESC
	LIMIT $` + itoa(idx) + ` OFFSET $` + itoa(idx+1)

	args = append(args, f.Limit, (f.Page-1)*f.Limit)

	rows, err := r.db.Query(ctx, dataQ, args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	result := []AuditLogDTO{}
	for rows.Next() {
		var a AuditLogDTO
		if err := rows.Scan(&a.IDLog, &a.IDUser, &a.Email, &a.Aksi, &a.Entitas, &a.IDEntitas,
			&a.Status, &a.IPAddress, &a.Keterangan, &a.Timestamp); err != nil {
			return nil, 0, err
		}
		result = append(result, a)
	}
	return result, total, rows.Err()
}

// FindByID — detail dengan data_lama & data_baru.
func (r *AuditLogRepository) FindByID(ctx context.Context, id int64) (*AuditLogDetailDTO, error) {
	q := `
	SELECT al.id_log, al.id_user, u.email, al.aksi, al.entitas, al.id_entitas,
	       al.status, al.ip_address, al.keterangan, al.user_agent,
	       TO_CHAR(al.timestamp, 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
	       al.data_lama, al.data_baru
	FROM audit_log al
	LEFT JOIN users u ON u.id_user = al.id_user
	WHERE al.id_log = $1`

	var a AuditLogDetailDTO
	var dataLamaRaw, dataBaruRaw []byte
	err := r.db.QueryRow(ctx, q, id).Scan(
		&a.IDLog, &a.IDUser, &a.Email, &a.Aksi, &a.Entitas, &a.IDEntitas,
		&a.Status, &a.IPAddress, &a.Keterangan, &a.UserAgent, &a.Timestamp,
		&dataLamaRaw, &dataBaruRaw,
	)
	if err != nil {
		if err == pgx.ErrNoRows {
			return nil, ErrNotFound
		}
		return nil, err
	}

	// Parse JSONB — kalau null, biarkan nil
	if len(dataLamaRaw) > 0 {
		a.DataLama = json.RawMessage(dataLamaRaw)
	}
	if len(dataBaruRaw) > 0 {
		a.DataBaru = json.RawMessage(dataBaruRaw)
	}
	return &a, nil
}
