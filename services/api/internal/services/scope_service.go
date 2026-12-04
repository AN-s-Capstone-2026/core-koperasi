package services

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// ErrScopeForbidden — pemanggil tidak berwenang pada koperasi/unit.
var ErrScopeForbidden = errors.New("forbidden for this koperasi scope")

// ErrScopeNotFound — koperasi/unit tidak ada.
var ErrScopeNotFound = errors.New("scope not found")

// Actor — konteks kewenangan satu user pada satu koperasi.
//
// Seluruh field diturunkan dari sesi + database, tidak pernah dari body/path
// request. Inilah satu-satunya sumber kebenaran isolasi tenant untuk modul
// endpoint baru (docs/api/07 §"path bukan bukti kewenangan").
type Actor struct {
	UserID     int
	KoperasiID int

	// Pengurus — memegang jabatan aktif non-pengawas.
	Pengurus bool
	// Pengawas — memegang jabatan aktif yang mengandung "pengawas".
	Pengawas bool
	// PengelolaID — id_karyawan bila user adalah pengelola aktif.
	PengelolaID *int
	// UnitIDs — unit yang ditetapkan untuk pengelola (kosong untuk pengurus).
	UnitIDs []int
	// IDAnggota — anggota aktif koperasi ini milik user.
	IDAnggota *int
	// IDIndividu — individu milik user (bila ada).
	IDIndividu *int
}

// IsPengelola menandakan user punya baris pengelola aktif.
func (a Actor) IsPengelola() bool { return a.PengelolaID != nil }

// UnitAllowed menyatakan user boleh mengakses unit tertentu.
func (a Actor) UnitAllowed(unitID int) bool {
	if a.Pengurus {
		return true
	}
	for _, id := range a.UnitIDs {
		if id == unitID {
			return true
		}
	}
	return false
}

// ScopeService menurunkan konteks kewenangan dan menjadi gerbang otorisasi
// bersama untuk seluruh modul endpoint baru.
type ScopeService struct {
	pool *pgxpool.Pool
}

func NewScopeService(pool *pgxpool.Pool) *ScopeService {
	return &ScopeService{pool: pool}
}

func jakartaTodayString() string {
	return time.Now().In(time.FixedZone("Asia/Jakarta", 7*3600)).Format("2006-01-02")
}

// Resolve memuat konteks kewenangan user pada koperasi.
func (s *ScopeService) Resolve(ctx context.Context, userID, koperasiID int) (Actor, error) {
	if userID <= 0 || koperasiID <= 0 {
		return Actor{}, ErrScopeForbidden
	}

	var exists bool
	if err := s.pool.QueryRow(ctx,
		`SELECT EXISTS (SELECT 1 FROM koperasi WHERE id_koperasi = $1)`, koperasiID,
	).Scan(&exists); err != nil {
		return Actor{}, err
	}
	if !exists {
		return Actor{}, ErrScopeNotFound
	}

	actor := Actor{UserID: userID, KoperasiID: koperasiID}

	var idIndividu *int
	if err := s.pool.QueryRow(ctx,
		`SELECT id_individu FROM users WHERE id_user = $1`, userID,
	).Scan(&idIndividu); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return Actor{}, ErrScopeForbidden
		}
		return Actor{}, err
	}
	actor.IDIndividu = idIndividu

	// Jabatan struktural aktif.
	today := jakartaTodayString()
	rows, err := s.pool.Query(ctx, `
		SELECT j.nama_jabatan
		FROM jabatan_anggota ja
		JOIN anggota a ON a.id_anggota = ja.id_anggota
		JOIN users u ON u.id_individu = a.id_individu
		JOIN jabatan j ON j.id_jabatan = ja.id_jabatan
		JOIN struktural st
		  ON st.id_koperasi = a.id_koperasi
		 AND st.id_jabatan = ja.id_jabatan
		 AND st.status = 'Aktif'
		WHERE u.id_user = $1
		  AND a.id_koperasi = $2
		  AND ja.status = 'Aktif'
		  AND ja.periode_mulai <= $3::date
		  AND (ja.periode_selesai IS NULL OR ja.periode_selesai >= $3::date)
	`, userID, koperasiID, today)
	if err != nil {
		return Actor{}, err
	}
	for rows.Next() {
		var nama string
		if err := rows.Scan(&nama); err != nil {
			rows.Close()
			return Actor{}, err
		}
		if containsFold(nama, "pengawas") {
			actor.Pengawas = true
		} else {
			actor.Pengurus = true
		}
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return Actor{}, err
	}

	// Pengelola aktif pada koperasi ini.
	var pengelolaID, unitID *int
	err = s.pool.QueryRow(ctx, `
		SELECT p.id_karyawan, p.id_unit_kerja
		FROM pengelola p
		JOIN users u ON u.id_individu = p.id_individu
		WHERE u.id_user = $1 AND p.id_koperasi = $2 AND p.status = 'Aktif'
		ORDER BY p.id_karyawan
		LIMIT 1
	`, userID, koperasiID).Scan(&pengelolaID, &unitID)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return Actor{}, err
	}
	if pengelolaID != nil {
		actor.PengelolaID = pengelolaID
		if unitID != nil {
			actor.UnitIDs = append(actor.UnitIDs, *unitID)
		}
	}

	// Keanggotaan aktif.
	if idIndividu != nil {
		var anggotaID int
		err = s.pool.QueryRow(ctx, `
			SELECT id_anggota FROM anggota
			WHERE id_individu = $1 AND id_koperasi = $2 AND status_keanggotaan = 'Aktif'
			ORDER BY id_anggota LIMIT 1
		`, *idIndividu, koperasiID).Scan(&anggotaID)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return Actor{}, err
		}
		if err == nil {
			actor.IDAnggota = &anggotaID
		}
	}

	return actor, nil
}

// UserMayReadKoperasi memenuhi middleware.ScopeChecker: user boleh membaca
// data koperasi bila memegang jabatan aktif, menjadi anggota aktif, atau
// menjadi pengelola aktif di koperasi tersebut.
func (s *ScopeService) UserMayReadKoperasi(ctx context.Context, userID, koperasiID int) (bool, error) {
	actor, err := s.Resolve(ctx, userID, koperasiID)
	if errors.Is(err, ErrScopeNotFound) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	if actor.Pengurus || actor.Pengawas || actor.IsPengelola() || actor.IDAnggota != nil {
		return true, nil
	}
	return false, nil
}

// HasCooperativePermission memeriksa bahwa user memegang jabatan aktif pada
// koperasi DAN memiliki kode permission tersebut melalui hak akses jabatan
// (koperasi-wide) atau hak akses pengelola (scope unit).
func (s *ScopeService) HasCooperativePermission(
	ctx context.Context, actor Actor, permission string,
) (bool, error) {
	var allowed bool
	err := s.pool.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1
			FROM users u
			JOIN anggota a ON a.id_individu = u.id_individu
			JOIN jabatan_anggota ja ON ja.id_anggota = a.id_anggota
			JOIN struktural st
			  ON st.id_koperasi = a.id_koperasi
			 AND st.id_jabatan = ja.id_jabatan
			 AND st.status = 'Aktif'
			JOIN hak_akses_jabatan haj
			  ON haj.id_koperasi = a.id_koperasi
			 AND haj.id_jabatan = ja.id_jabatan
			 AND haj.kode_permission = $3
			WHERE u.id_user = $1 AND a.id_koperasi = $2
			  AND ja.status = 'Aktif'
			  AND ja.periode_mulai <= $4::date
			  AND (ja.periode_selesai IS NULL OR ja.periode_selesai >= $4::date)
			UNION ALL
			SELECT 1
			FROM pengelola p
			JOIN users u ON u.id_individu = p.id_individu
			JOIN hak_akses_pengelola hap ON hap.id_karyawan = p.id_karyawan
			WHERE u.id_user = $1 AND p.id_koperasi = $2 AND p.status = 'Aktif'
			  AND hap.kode_permission = $3
			UNION ALL
			SELECT 1
			FROM pengelola p
			JOIN users u ON u.id_individu = p.id_individu
			JOIN access_template_permission atp ON atp.id_template = p.id_template
			WHERE u.id_user = $1 AND p.id_koperasi = $2 AND p.status = 'Aktif'
			  AND atp.kode_permission = $3
		)
	`, actor.UserID, actor.KoperasiID, permission, jakartaTodayString()).Scan(&allowed)
	return allowed, err
}

// RequirePermission memaksa pemanggil memiliki permission pada koperasi.
func (s *ScopeService) RequirePermission(
	ctx context.Context, actor Actor, permission string,
) error {
	allowed, err := s.HasCooperativePermission(ctx, actor, permission)
	if err != nil {
		return err
	}
	if !allowed {
		return ErrScopeForbidden
	}
	return nil
}

// UserHasKoperasiPermission — varian yang dipakai middleware permission
// (menerima userID + koperasiID langsung dari request).
func (s *ScopeService) UserHasKoperasiPermission(
	ctx context.Context, userID, koperasiID int, permission string,
) (bool, error) {
	actor, err := s.Resolve(ctx, userID, koperasiID)
	if errors.Is(err, ErrScopeNotFound) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	return s.HasCooperativePermission(ctx, actor, permission)
}

// RequirePengurus — hanya pengurus (bukan pengawas).
func (a Actor) RequirePengurus() error {
	if !a.Pengurus {
		return ErrScopeForbidden
	}
	return nil
}

// RequireUnit memastikan unit milik koperasi dan boleh diakses pemanggil.
func (s *ScopeService) RequireUnit(
	ctx context.Context, actor Actor, unitID int,
) error {
	if unitID <= 0 {
		return ErrScopeNotFound
	}
	var unitKoperasi int
	err := s.pool.QueryRow(ctx,
		`SELECT id_koperasi FROM unit_kerja WHERE id_unit_kerja = $1`, unitID,
	).Scan(&unitKoperasi)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrScopeNotFound
	}
	if err != nil {
		return err
	}
	if unitKoperasi != actor.KoperasiID {
		return ErrScopeNotFound
	}
	if !actor.UnitAllowed(unitID) {
		return ErrScopeForbidden
	}
	return nil
}

// containsFold — pencarian substring tanpa peduli huruf besar/kecil.
func containsFold(haystack, needle string) bool {
	h := []rune(lowerASCII(haystack))
	n := []rune(lowerASCII(needle))
	if len(n) == 0 || len(h) < len(n) {
		return false
	}
	for i := 0; i+len(n) <= len(h); i++ {
		match := true
		for j := range n {
			if h[i+j] != n[j] {
				match = false
				break
			}
		}
		if match {
			return true
		}
	}
	return false
}

func lowerASCII(value string) string {
	out := make([]rune, 0, len(value))
	for _, r := range value {
		if r >= 'A' && r <= 'Z' {
			r = r + ('a' - 'A')
		}
		out = append(out, r)
	}
	return string(out)
}
