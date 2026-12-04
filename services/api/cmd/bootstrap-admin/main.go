// bootstrap-admin is an operator-only, one-time initialization command.
// It is deliberately not reachable through HTTP.
package main

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"io"
	"net/mail"
	"os"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/term"

	"koperasi-api/pkg/hash"
)

type bootstrapInput struct {
	Name, NIK, Email, MemberNumber, SK, Password string
}

func validateInput(in bootstrapInput) error {
	if len(strings.TrimSpace(in.Name)) < 2 || len(in.Name) > 100 {
		return errors.New("nama wajib diisi (maks. 100 karakter)")
	}
	first, last, _ := strings.Cut(strings.TrimSpace(in.Name), " ")
	if len(first) > 50 || len(strings.TrimSpace(last)) > 50 {
		return errors.New("nama depan/belakang maksimal 50 karakter")
	}
	if len(in.NIK) != 16 {
		return errors.New("NIK harus 16 digit")
	}
	for _, digit := range in.NIK {
		if digit < '0' || digit > '9' {
			return errors.New("NIK harus 16 digit")
		}
	}
	addr, err := mail.ParseAddress(in.Email)
	if err != nil || addr.Address != in.Email || len(in.Email) > 255 {
		return errors.New("email tidak valid")
	}
	if len(strings.TrimSpace(in.MemberNumber)) == 0 || len(in.MemberNumber) > 50 {
		return errors.New("nomor anggota wajib diisi (maks. 50 karakter)")
	}
	if len(strings.TrimSpace(in.SK)) == 0 || len(in.SK) > 50 {
		return errors.New("nomor SK wajib diisi (maks. 50 karakter)")
	}
	if len(in.Password) < 16 || len(in.Password) > 128 || strings.TrimSpace(in.Password) == "" {
		return errors.New("kata sandi harus 16–128 karakter dan tidak boleh kosong")
	}
	return nil
}

func readInput(input io.Reader) (bootstrapInput, error) {
	if input != os.Stdin || !term.IsTerminal(int(os.Stdin.Fd())) {
		return bootstrapInput{}, errors.New("bootstrap membutuhkan terminal interaktif; jangan pipe kata sandi atau gunakan argumen/env")
	}
	reader := bufio.NewReader(input)
	ask := func(label string) (string, error) {
		fmt.Fprint(os.Stderr, label)
		value, err := reader.ReadString('\n')
		if err != nil {
			return "", err
		}
		return strings.TrimSpace(value), nil
	}
	var in bootstrapInput
	var err error
	for _, item := range []struct {
		label string
		dest  *string
	}{
		{"Nama lengkap Ketua pertama: ", &in.Name},
		{"NIK Ketua (16 digit): ", &in.NIK},
		{"Email login Ketua: ", &in.Email},
		{"Nomor anggota Ketua: ", &in.MemberNumber},
		{"Nomor SK pengangkatan: ", &in.SK},
	} {
		*item.dest, err = ask(item.label)
		if err != nil {
			return bootstrapInput{}, err
		}
	}
	fmt.Fprint(os.Stderr, "Kata sandi baru (min. 16 karakter, tidak ditampilkan): ")
	password, err := term.ReadPassword(int(os.Stdin.Fd()))
	fmt.Fprintln(os.Stderr)
	if err != nil {
		return bootstrapInput{}, err
	}
	fmt.Fprint(os.Stderr, "Ulangi kata sandi: ")
	confirmation, err := term.ReadPassword(int(os.Stdin.Fd()))
	fmt.Fprintln(os.Stderr)
	if err != nil {
		return bootstrapInput{}, err
	}
	in.Password = string(password)
	if in.Password != string(confirmation) {
		return bootstrapInput{}, errors.New("kata sandi tidak cocok")
	}
	return in, validateInput(in)
}

func bootstrap(ctx context.Context, pool *pgxpool.Pool, in bootstrapInput) error {
	if err := validateInput(in); err != nil {
		return err
	}
	encoded, err := hash.HashPassword(in.Password)
	if err != nil {
		return fmt.Errorf("gagal membuat hash kata sandi: %w", err)
	}
	tx, err := pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	// Serialize bootstraps with each other AND with normal user registration.
	// A populated database is never modified by this command.
	if _, err = tx.Exec(ctx, "LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE"); err != nil {
		return err
	}
	var exists bool
	if err = tx.QueryRow(ctx, "SELECT EXISTS (SELECT 1 FROM users)").Scan(&exists); err != nil {
		return err
	}
	if exists {
		return errors.New("database sudah memiliki user; bootstrap ditolak (jangan hapus data untuk mengulang)")
	}

	var koperasiID, jabatanID, jenisID, permissionCount int
	// Seed contains exactly one koperasi. Refuse ambiguous deployments.
	var koperasiCount int
	if err = tx.QueryRow(ctx, "SELECT count(*), min(id_koperasi) FROM koperasi").Scan(&koperasiCount, &koperasiID); err != nil {
		return fmt.Errorf("seed koperasi belum tersedia: %w", err)
	}
	if koperasiCount != 1 {
		return errors.New("bootstrap membutuhkan tepat satu koperasi dari seed")
	}
	if err = tx.QueryRow(ctx, `SELECT j.id_jabatan FROM jabatan j
		JOIN struktural s ON s.id_jabatan = j.id_jabatan AND s.id_koperasi = $1
		WHERE j.nama_jabatan = 'Ketua' AND s.status = 'Aktif'`, koperasiID).Scan(&jabatanID); err != nil {
		return fmt.Errorf("jabatan Ketua belum aktif: %w", err)
	}
	if err = tx.QueryRow(ctx, `SELECT id_jenis_anggota FROM jenis_anggota
		WHERE id_koperasi = $1 AND nama_jenis = 'Anggota Penuh' AND status = 'Aktif'`, koperasiID).Scan(&jenisID); err != nil {
		return fmt.Errorf("jenis Anggota Penuh belum tersedia: %w", err)
	}
	if err = tx.QueryRow(ctx, "SELECT count(*) FROM permission").Scan(&permissionCount); err != nil {
		return err
	}
	if permissionCount == 0 {
		return errors.New("seed permission belum tersedia")
	}

	first, last, _ := strings.Cut(strings.TrimSpace(in.Name), " ")
	var individuID, userID, anggotaID int
	if err = tx.QueryRow(ctx, `INSERT INTO individu (nama_depan, nama_belakang, nik)
		VALUES ($1, $2, $3) RETURNING id_individu`, first, strings.TrimSpace(last), in.NIK).Scan(&individuID); err != nil {
		return fmt.Errorf("gagal membuat individu: %w", err)
	}
	if err = tx.QueryRow(ctx, `INSERT INTO users (id_individu, email, password, email_terverifikasi, status)
		VALUES ($1, $2, $3, TRUE, 'Aktif') RETURNING id_user`,
		individuID, in.Email, encoded).Scan(&userID); err != nil {
		return fmt.Errorf("gagal membuat akun: %w", err)
	}
	if err = tx.QueryRow(ctx, `INSERT INTO anggota (id_koperasi, id_individu, id_jenis_anggota, no_anggota, tanggal_masuk, status_keanggotaan)
		VALUES ($1, $2, $3, $4, CURRENT_DATE, 'Aktif') RETURNING id_anggota`,
		koperasiID, individuID, jenisID, in.MemberNumber).Scan(&anggotaID); err != nil {
		return fmt.Errorf("gagal membuat anggota: %w", err)
	}
	if _, err = tx.Exec(ctx, `INSERT INTO jabatan_anggota (id_anggota, id_jabatan, periode_mulai, periode_selesai, no_sk, tanggal_sk, status)
		VALUES ($1, $2, CURRENT_DATE, CURRENT_DATE + INTERVAL '2 years', $3, CURRENT_DATE, 'Aktif')`,
		anggotaID, jabatanID, in.SK); err != nil {
		return fmt.Errorf("gagal mengangkat Ketua: %w", err)
	}
	if _, err = tx.Exec(ctx, `INSERT INTO keputusan (entitas, id_entitas, jenis, dasar, status, catatan)
		VALUES ('jabatan_anggota', $1, 'angkat', 'bootstrap', 'sementara',
		'Pengurus pertama - menunggu ratifikasi Rapat Anggota Pertama')`, anggotaID); err != nil {
		return fmt.Errorf("gagal mencatat keputusan: %w", err)
	}
	tag, err := tx.Exec(ctx, `INSERT INTO hak_akses_jabatan
		(id_koperasi, id_jabatan, kode_permission, id_unit_kerja, ditetapkan_oleh, tanggal_ditetapkan)
		SELECT $1, $2, kode_permission, NULL, $3, CURRENT_DATE FROM permission`,
		koperasiID, jabatanID, userID)
	if err != nil || tag.RowsAffected() != int64(permissionCount) {
		return errors.New("gagal memberikan seluruh permission ke Ketua")
	}
	return tx.Commit(ctx)
}

func main() {
	url := os.Getenv("DATABASE_URL")
	if url == "" {
		fmt.Fprintln(os.Stderr, "DATABASE_URL wajib tersedia")
		os.Exit(1)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		fmt.Fprintln(os.Stderr, "koneksi database gagal")
		os.Exit(1)
	}
	defer pool.Close()

	// Check prior to prompting too; bootstrap() rechecks under a DB lock.
	var exists bool
	if err = pool.QueryRow(ctx, "SELECT EXISTS (SELECT 1 FROM users)").Scan(&exists); err != nil {
		fmt.Fprintln(os.Stderr, "database belum siap")
		os.Exit(1)
	}
	if exists {
		fmt.Fprintln(os.Stderr, "database sudah memiliki user; bootstrap ditolak")
		os.Exit(1)
	}
	in, err := readInput(os.Stdin)
	if err == nil {
		err = bootstrap(ctx, pool, in)
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, "bootstrap gagal:", err)
		os.Exit(1)
	}
	fmt.Fprintln(os.Stdout, "Bootstrap Ketua pertama berhasil. Simpan kredensial secara aman dan ratifikasi pada Rapat Anggota Pertama.")
}
