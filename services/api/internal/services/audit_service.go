package services

import (
	"context"
	"encoding/json"
	"log"

	"github.com/jackc/pgx/v5/pgxpool"
)

type AuditService struct {
	db *pgxpool.Pool
}

func NewAuditService(db *pgxpool.Pool) *AuditService {
	return &AuditService{db: db}
}

// AuditLogInput — parameter untuk mencatat audit.
type AuditLogInput struct {
	UserID     *int    // NULL untuk aksi sistem
	Aksi       string  // 'CREATE', 'UPDATE', 'DELETE', 'LOGIN', 'LOGOUT', 'APPROVE', 'GRANT', 'REVOKE', 'VIEW'
	Entitas    string  // nama tabel: 'users', 'anggota', 'jabatan_anggota', dll
	IDEntitas  string  // PK baris yang disentuh (string, untuk fleksibilitas)
	DataLama   any     // state sebelum (nil untuk CREATE)
	DataBaru   any     // state sesudah (nil untuk DELETE)
	IP         string
	UserAgent  string
	Status     string  // 'Sukses' atau 'Gagal'
	Keterangan string
}

// Log — catat audit. TIDAK return error ke caller (best-effort).
// Kalau gagal log, tetap log ke stderr sebagai fallback.
func (s *AuditService) Log(ctx context.Context, in AuditLogInput) {
	var dataLama, dataBaru []byte
	var err error

	if in.DataLama != nil {
		dataLama, err = json.Marshal(in.DataLama)
		if err != nil {
			log.Printf("[AUDIT WARN] marshal data_lama: %v", err)
		}
	}
	if in.DataBaru != nil {
		dataBaru, err = json.Marshal(in.DataBaru)
		if err != nil {
			log.Printf("[AUDIT WARN] marshal data_baru: %v", err)
		}
	}

	q := `INSERT INTO audit_log (
		id_user, aksi, entitas, id_entitas,
		data_lama, data_baru,
		ip_address, user_agent, status, keterangan
	) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`

	_, err = s.db.Exec(ctx, q,
		in.UserID, in.Aksi, in.Entitas, in.IDEntitas,
		dataLama, dataBaru,
		in.IP, in.UserAgent, in.Status, in.Keterangan,
	)
	if err != nil {
		// Fallback: log ke stderr, jangan sampai audit failure bikin request gagal
		log.Printf("[AUDIT FAIL] %v | aksi=%s entitas=%s id=%s",
			err, in.Aksi, in.Entitas, in.IDEntitas)
	}
}
