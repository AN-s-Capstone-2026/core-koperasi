package repositories

import (
	"context"

	"github.com/jackc/pgx/v5/pgxpool"
)

type PermissionRepository struct {
	db Querier
}

func NewPermissionRepository(db *pgxpool.Pool) *PermissionRepository {
	return &PermissionRepository{db: db}
}

// HasCooperativePermission memeriksa apakah user memiliki kode permission pada
// koperasi tertentu melalui salah satu dari lima jalur resmi yang terikat
// keanggotaan/afiliasi aktif koperasi: jabatan struktural aktif, jenis anggota
// aktif, izin langsung pengelola, template akses pengelola, atau delegasi
// hak_user_istimewa yang masih berlaku.
func HasCooperativePermission(
	ctx context.Context,
	db Querier,
	userID, koperasiID int,
	permission, today string,
) (bool, error) {
	var allowed bool
	err := db.QueryRow(ctx, `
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
			 AND haj.id_unit_kerja IS NULL
			WHERE u.id_user = $1
			  AND a.id_koperasi = $2
			  AND ja.status = 'Aktif'
			  AND ja.periode_mulai <= $4::date
			  AND (ja.periode_selesai IS NULL OR ja.periode_selesai >= $4::date)

			UNION ALL

			SELECT 1
			FROM users u
			JOIN anggota a ON a.id_individu = u.id_individu
			JOIN jenis_anggota_permission jap
			  ON jap.id_jenis_anggota = a.id_jenis_anggota
			 AND jap.kode_permission = $3
			WHERE u.id_user = $1
			  AND a.id_koperasi = $2
			  AND a.status_keanggotaan = 'Aktif'

			UNION ALL

			SELECT 1
			FROM pengelola p
			JOIN users u ON u.id_individu = p.id_individu
			JOIN hak_akses_pengelola hap ON hap.id_karyawan = p.id_karyawan
			WHERE u.id_user = $1
			  AND p.id_koperasi = $2
			  AND p.status = 'Aktif'
			  AND hap.kode_permission = $3

			UNION ALL

			SELECT 1
			FROM pengelola p
			JOIN users u ON u.id_individu = p.id_individu
			JOIN access_template_permission atp ON atp.id_template = p.id_template
			WHERE u.id_user = $1
			  AND p.id_koperasi = $2
			  AND p.status = 'Aktif'
			  AND atp.kode_permission = $3

			UNION ALL

			SELECT 1
			FROM hak_user_istimewa hui
			WHERE hui.id_user = $1
			  AND hui.kode_permission = $3
			  AND hui.status = 'Aktif'
			  AND hui.tanggal_mulai <= $4::date
			  AND (hui.tanggal_selesai IS NULL OR hui.tanggal_selesai >= $4::date)
			  AND (
				EXISTS (
					SELECT 1
					FROM users u
					JOIN anggota a ON a.id_individu = u.id_individu
					WHERE u.id_user = $1
					  AND a.id_koperasi = $2
					  AND a.status_keanggotaan = 'Aktif'
				)
				OR EXISTS (
					SELECT 1
					FROM users u
					JOIN pengelola p ON p.id_individu = u.id_individu
					WHERE u.id_user = $1
					  AND p.id_koperasi = $2
					  AND p.status = 'Aktif'
				)
			  )
		)
	`, userID, koperasiID, permission, today).Scan(&allowed)
	return allowed, err
}

// UserHasPermission — cek apakah user punya permission tertentu.
// Gabungan jalur: jabatan (struktural aktif), jenis anggota, pengelola
// (langsung + template akses), dan delegasi/exception.
func (r *PermissionRepository) UserHasPermission(ctx context.Context, idUser int, kodePermission string) (bool, error) {
	q := `
	SELECT EXISTS (
		-- Jalur 1: jabatan struktural aktif
		SELECT 1
		FROM jabatan_anggota ja
		JOIN anggota a ON a.id_anggota = ja.id_anggota
		JOIN users u ON u.id_individu = a.id_individu
		JOIN struktural st
			ON st.id_koperasi = a.id_koperasi
			AND st.id_jabatan = ja.id_jabatan
			AND st.status = 'Aktif'
		JOIN hak_akses_jabatan haj
			ON haj.id_koperasi = a.id_koperasi
			AND haj.id_jabatan = ja.id_jabatan
			AND haj.kode_permission = $2
			AND haj.id_unit_kerja IS NULL
		WHERE u.id_user = $1
		  AND ja.status = 'Aktif'
		  AND CURRENT_DATE BETWEEN ja.periode_mulai
		      AND COALESCE(ja.periode_selesai, '9999-12-31')

		UNION

		-- Jalur 2: jenis anggota
		SELECT 1
		FROM anggota a
		JOIN users u ON u.id_individu = a.id_individu
		JOIN jenis_anggota_permission jap
			ON jap.id_jenis_anggota = a.id_jenis_anggota
			AND jap.kode_permission = $2
		WHERE u.id_user = $1
		  AND a.status_keanggotaan = 'Aktif'

		UNION

		-- Jalur 3a: pengelola (izin langsung)
		SELECT 1
		FROM pengelola p
		JOIN users u ON u.id_individu = p.id_individu
		JOIN hak_akses_pengelola hap
			ON hap.id_karyawan = p.id_karyawan
			AND hap.kode_permission = $2
		WHERE u.id_user = $1
		  AND p.status = 'Aktif'

		UNION

		-- Jalur 3b: pengelola (template hak akses)
		SELECT 1
		FROM pengelola p
		JOIN users u ON u.id_individu = p.id_individu
		JOIN access_template_permission atp
			ON atp.id_template = p.id_template
			AND atp.kode_permission = $2
		WHERE u.id_user = $1
		  AND p.status = 'Aktif'

		UNION

		-- Jalur 4: exception (delegasi/override)
		SELECT 1
		FROM hak_user_istimewa hui
		WHERE hui.id_user = $1
		  AND hui.kode_permission = $2
		  AND hui.status = 'Aktif'
		  AND CURRENT_DATE BETWEEN hui.tanggal_mulai
		      AND COALESCE(hui.tanggal_selesai, '9999-12-31')
	)`

	var has bool
	err := r.db.QueryRow(ctx, q, idUser, kodePermission).Scan(&has)
	return has, err
}

// ListUserPermissions — ambil semua permission user (untuk /me response).
func (r *PermissionRepository) ListUserPermissions(ctx context.Context, idUser int) ([]string, error) {
	q := `
	SELECT DISTINCT kode_permission FROM (
		-- Jalur 1: jabatan struktural aktif
		SELECT haj.kode_permission
		FROM jabatan_anggota ja
		JOIN anggota a ON a.id_anggota = ja.id_anggota
		JOIN users u ON u.id_individu = a.id_individu
		JOIN struktural st
			ON st.id_koperasi = a.id_koperasi
			AND st.id_jabatan = ja.id_jabatan
			AND st.status = 'Aktif'
		JOIN hak_akses_jabatan haj
			ON haj.id_koperasi = a.id_koperasi
			AND haj.id_jabatan = ja.id_jabatan
			AND haj.id_unit_kerja IS NULL
		WHERE u.id_user = $1
		  AND ja.status = 'Aktif'
		  AND CURRENT_DATE BETWEEN ja.periode_mulai
		      AND COALESCE(ja.periode_selesai, '9999-12-31')

		UNION

		-- Jalur 2: jenis anggota
		SELECT jap.kode_permission
		FROM anggota a
		JOIN users u ON u.id_individu = a.id_individu
		JOIN jenis_anggota_permission jap
			ON jap.id_jenis_anggota = a.id_jenis_anggota
		WHERE u.id_user = $1
		  AND a.status_keanggotaan = 'Aktif'

		UNION

		-- Jalur 3a: pengelola (izin langsung)
		SELECT hap.kode_permission
		FROM pengelola p
		JOIN users u ON u.id_individu = p.id_individu
		JOIN hak_akses_pengelola hap ON hap.id_karyawan = p.id_karyawan
		WHERE u.id_user = $1
		  AND p.status = 'Aktif'

		UNION

		-- Jalur 3b: pengelola (template hak akses)
		SELECT atp.kode_permission
		FROM pengelola p
		JOIN users u ON u.id_individu = p.id_individu
		JOIN access_template_permission atp ON atp.id_template = p.id_template
		WHERE u.id_user = $1
		  AND p.status = 'Aktif'

		UNION

		-- Jalur 4: exception
		SELECT hui.kode_permission
		FROM hak_user_istimewa hui
		WHERE hui.id_user = $1
		  AND hui.status = 'Aktif'
		  AND CURRENT_DATE BETWEEN hui.tanggal_mulai
		      AND COALESCE(hui.tanggal_selesai, '9999-12-31')
	) AS all_perms
	ORDER BY kode_permission`

	rows, err := r.db.Query(ctx, q, idUser)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	result := []string{}
	for rows.Next() {
		var kode string
		if err := rows.Scan(&kode); err != nil {
			return nil, err
		}
		result = append(result, kode)
	}
	return result, rows.Err()
}
