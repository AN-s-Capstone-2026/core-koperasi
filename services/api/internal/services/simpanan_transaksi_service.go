package services

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"regexp"
	"strings"
	"time"

	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
)

var idempotencyKeyPattern = regexp.MustCompile(`^[A-Za-z0-9._:-]{8,255}$`)

type AlokasiSimpananInput struct {
	Periode string `json:"periode"`
	Nominal int64  `json:"nominal"`
}

type CatatTransaksiSimpananInput struct {
	JenisSimpanan string                 `json:"jenis_simpanan"`
	Arah          string                 `json:"arah,omitempty"`
	IDAnggota     int                    `json:"id_anggota"`
	Alokasi       []AlokasiSimpananInput `json:"alokasi,omitempty"`
	Nominal       *int64                 `json:"nominal,omitempty"`
	TanggalBayar  string                 `json:"tanggal_bayar"`
	Metode        string                 `json:"metode"`
	Catatan       *string                `json:"catatan"`
}

type SimpananOperationError struct {
	HTTPStatus int
	Code       string
	Message    string
	Details    any
}

func (e *SimpananOperationError) Error() string {
	return e.Code + ": " + e.Message
}

type transactionResponseEnvelope struct {
	Success bool                           `json:"success"`
	Message string                         `json:"message,omitempty"`
	Data    *models.HasilTransaksiSimpanan `json:"data,omitempty"`
	Error   *transactionErrorEnvelope      `json:"error,omitempty"`
}

type transactionErrorEnvelope struct {
	Code    string `json:"code"`
	Message string `json:"message"`
	Details any    `json:"details,omitempty"`
}

type TransactionHTTPResult struct {
	StatusCode int
	Body       []byte
	Replayed   bool
	RetryAfter bool
}

type AllocationValidationDetail struct {
	Periode string `json:"periode"`
	Alasan  string `json:"alasan"`
	Sisa    *int64 `json:"sisa,omitempty"`
}

func ValidIdempotencyKey(key string) bool {
	return idempotencyKeyPattern.MatchString(key)
}

func CanonicalRequestHash(body []byte) string {
	decoder := json.NewDecoder(strings.NewReader(string(body)))
	decoder.UseNumber()
	var value any
	if err := decoder.Decode(&value); err == nil {
		var trailing any
		if err := decoder.Decode(&trailing); errors.Is(err, io.EOF) {
			if canonical, err := json.Marshal(value); err == nil {
				sum := sha256.Sum256(canonical)
				return hex.EncodeToString(sum[:])
			}
		}
	}
	sum := sha256.Sum256(body)
	return hex.EncodeToString(sum[:])
}

func (s *SimpananService) PersistIdempotencyFailure(
	ctx context.Context,
	koperasiID int,
	key, requestHash string,
	status int,
	code, message string,
) (*TransactionHTTPResult, error) {
	claimed, previous, err := s.repo.ClaimIdempotency(ctx, koperasiID, key, requestHash)
	if err != nil {
		return nil, err
	}
	if !claimed {
		return idempotencyReplay(previous, requestHash), nil
	}
	body, err := marshalTransactionError(status, code, message, nil)
	if err != nil {
		return nil, err
	}
	if err := s.repo.FinishIdempotency(ctx, koperasiID, key, "gagal", status, body); err != nil {
		return nil, err
	}
	return &TransactionHTTPResult{StatusCode: status, Body: body}, nil
}

func (s *SimpananService) RecordTransaction(
	ctx context.Context,
	koperasiID, userID int,
	key, requestHash string,
	input CatatTransaksiSimpananInput,
) (*TransactionHTTPResult, error) {
	if !ValidIdempotencyKey(key) {
		result, err := marshalTransactionError(400, "IDEMPOTENCY_KEY_INVALID",
			"Idempotency-Key harus memiliki panjang 8 sampai 255 karakter dan hanya berisi A-Z, a-z, 0-9, titik, garis bawah, titik dua, atau tanda hubung", nil)
		if err != nil {
			return nil, err
		}
		return &TransactionHTTPResult{StatusCode: 400, Body: result}, nil
	}
	claimed, previous, err := s.repo.ClaimIdempotency(ctx, koperasiID, key, requestHash)
	if err != nil {
		return nil, err
	}
	if !claimed {
		if previous == nil {
			return nil, fmt.Errorf("idempotency record is missing")
		}
		if previous.RequestHash != requestHash {
			body, err := marshalTransactionError(422, "IDEMPOTENCY_KEY_REUSED",
				"Idempotency-Key sudah digunakan untuk request berbeda", nil)
			if err != nil {
				return nil, err
			}
			return &TransactionHTTPResult{StatusCode: 422, Body: body}, nil
		}
		switch previous.Status {
		case "selesai", "gagal":
			if previous.HTTPStatus == nil || len(previous.Response) == 0 {
				return nil, fmt.Errorf("idempotency response is incomplete")
			}
			return &TransactionHTTPResult{
				StatusCode: *previous.HTTPStatus, Body: previous.Response, Replayed: true,
			}, nil
		case "in_progress":
			body, err := marshalTransactionError(409, "REQUEST_IN_PROGRESS",
				"request dengan Idempotency-Key ini masih diproses", nil)
			if err != nil {
				return nil, err
			}
			return &TransactionHTTPResult{StatusCode: 409, Body: body, RetryAfter: true}, nil
		default:
			return nil, fmt.Errorf("unknown idempotency state %q", previous.Status)
		}
	}

	result, status, apiErr, err := s.createTransaction(ctx, koperasiID, userID, key, input)
	if err != nil {
		deleteErr := s.repo.DeleteIdempotency(ctx, koperasiID, key)
		if deleteErr != nil {
			return nil, fmt.Errorf("transaction failed: %v; remove idempotency claim: %w", err, deleteErr)
		}
		return nil, err
	}
	if apiErr != nil {
		body, marshalErr := marshalTransactionError(
			apiErr.HTTPStatus, apiErr.Code, apiErr.Message, apiErr.Details,
		)
		if marshalErr != nil {
			_ = s.repo.DeleteIdempotency(ctx, koperasiID, key)
			return nil, marshalErr
		}
		if err := s.repo.FinishIdempotency(
			ctx, koperasiID, key, "gagal", apiErr.HTTPStatus, body,
		); err != nil {
			return nil, err
		}
		return &TransactionHTTPResult{StatusCode: apiErr.HTTPStatus, Body: body}, nil
	}
	body, err := json.Marshal(transactionResponseEnvelope{
		Success: true, Message: "Pembayaran tercatat", Data: result,
	})
	if err != nil {
		_ = s.repo.DeleteIdempotency(ctx, koperasiID, key)
		return nil, err
	}
	return &TransactionHTTPResult{StatusCode: status, Body: body}, nil
}

func (s *SimpananService) createTransaction(
	ctx context.Context,
	koperasiID, userID int,
	key string,
	input CatatTransaksiSimpananInput,
) (*models.HasilTransaksiSimpanan, int, *SimpananOperationError, error) {
	if koperasiID <= 0 || userID <= 0 {
		return nil, 0, nil, fmt.Errorf("invalid cooperative or user id")
	}
	if err := validateTransactionInput(input); err != nil {
		return nil, 0, err, nil
	}
	today := jakartaToday()
	if !transactionDateAllowed(input.TanggalBayar, today) {
		return nil, 0, operationError(400, "VALIDATION_ERROR", "tanggal_bayar tidak boleh di masa depan", nil), nil
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, 0, nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)
	if err := repo.LockCooperative(ctx, koperasiID); err != nil {
		if errors.Is(err, repositories.ErrNotFound) {
			return nil, 0, operationError(404, "NOT_FOUND", "koperasi tidak ditemukan", nil), nil
		}
		return nil, 0, nil, err
	}
	member, err := repo.LockMember(ctx, koperasiID, input.IDAnggota)
	if errors.Is(err, repositories.ErrNotFound) {
		return nil, 0, operationError(404, "ANGGOTA_NOT_FOUND", "anggota tidak ditemukan pada koperasi ini", nil), nil
	}
	if err != nil {
		return nil, 0, nil, err
	}
	if input.JenisSimpanan == "Sukarela" && member.Status != "Aktif" {
		return nil, 0, operationError(409, "ANGGOTA_TIDAK_AKTIF", "setoran sukarela hanya dapat dicatat untuk anggota aktif", nil), nil
	}

	allocations := make([]models.AlokasiSimpanan, 0, len(input.Alokasi))
	affected := make([]models.TagihanTerdampakSimpanan, 0, len(input.Alokasi))
	var amount int64
	if input.JenisSimpanan == "Sukarela" {
		amount = *input.Nominal
	} else {
		firstConfig, err := repo.FirstConfigurationPeriod(ctx, koperasiID)
		if err != nil {
			return nil, 0, nil, err
		}
		overrides, err := repo.Overrides(ctx, koperasiID)
		if err != nil {
			return nil, 0, nil, err
		}
		for _, allocation := range input.Alokasi {
			if firstConfig == nil || allocation.Periode < *firstConfig {
				return nil, 0, operationError(409, "PERIODE_TIDAK_BERLAKU", "periode berada sebelum konfigurasi simpanan pertama", nil), nil
			}
			if allocation.Periode > addSimpananMonths(currentSimpananPeriod(), 11) {
				return nil, 0, operationError(400, "MELEBIHI_BATAS_PREPAYMENT", "periode setoran melebihi batas pembayaran di muka 11 bulan", nil), nil
			}
			if err := s.ensureMemberInvoice(ctx, repo, koperasiID, member, input.JenisSimpanan, allocation.Periode, *firstConfig, overrides); err != nil {
				var opErr *SimpananOperationError
				if errors.As(err, &opErr) {
					return nil, 0, opErr, nil
				}
				return nil, 0, nil, err
			}
			invoice, err := repo.MemberInvoice(ctx, koperasiID, member.ID, input.JenisSimpanan, allocation.Periode, true)
			if errors.Is(err, repositories.ErrNotFound) {
				// docs/api/06 A9 + 06-simpanan-perubahan §8: tagihan yang
				// diminta tidak ada → 404 TAGIHAN_NOT_FOUND. Galat jendela
				// periode tetap PERIODE_TIDAK_BERLAKU (di atas).
				return nil, 0, operationError(404, "TAGIHAN_NOT_FOUND",
					"tagihan untuk periode ini tidak ditemukan", nil), nil
			}
			if err != nil {
				return nil, 0, nil, err
			}
			if invoice.Terbayar >= invoice.Nominal {
				return nil, 0, operationError(409, "TAGIHAN_SUDAH_LUNAS", "tagihan sudah lunas", nil), nil
			}
			remaining := invoice.Nominal - invoice.Terbayar
			if allocation.Nominal > remaining {
				return nil, 0, operationError(400, "ALOKASI_TIDAK_VALID",
					"nominal alokasi melebihi sisa tagihan",
					[]AllocationValidationDetail{{Periode: allocation.Periode, Alasan: "nominal melebihi sisa", Sisa: &remaining}}), nil
			}
			if input.JenisSimpanan == "Pokok" && allocation.Nominal != remaining {
				return nil, 0, operationError(400, "NOMINAL_MISMATCH", "simpanan pokok harus dibayar lunas dalam satu kali setoran", nil), nil
			}
			if amount > math.MaxInt64-allocation.Nominal {
				return nil, 0, operationError(400, "VALIDATION_ERROR", "total alokasi terlalu besar", nil), nil
			}
			amount += allocation.Nominal
			allocations = append(allocations, models.AlokasiSimpanan{
				IDTagihan: invoice.IDTagihan, Periode: allocation.Periode, Nominal: allocation.Nominal,
			})
			newPaid := invoice.Terbayar + allocation.Nominal
			remainingAfter := invoice.Nominal - newPaid
			status := invoiceStatus(invoice.Nominal, newPaid, invoice.DueDate, today)
			affected = append(affected, models.TagihanTerdampakSimpanan{
				IDTagihan: invoice.IDTagihan, Periode: allocation.Periode,
				Sisa: remainingAfter, Status: status,
			})
		}
	}

	refPrefix := transactionReferencePrefix(input.JenisSimpanan, input.TanggalBayar)
	next, err := repo.NextTransactionSequence(ctx, refPrefix)
	if err != nil {
		return nil, 0, nil, err
	}
	transaction := models.TransaksiSimpanan{
		NoReferensi: fmt.Sprintf("%s%04d", refPrefix, next),
		IDAnggota:   member.ID, NoAnggota: member.NoAnggota, Nama: member.Nama,
		JenisSimpanan: input.JenisSimpanan, Nominal: amount,
		TanggalBayar: input.TanggalBayar, Metode: input.Metode,
		Catatan: input.Catatan, Alokasi: allocations,
	}
	if input.JenisSimpanan == "Sukarela" {
		before, err := repo.VoluntaryBalance(ctx, member.ID)
		if err != nil {
			return nil, 0, nil, err
		}
		if before > math.MaxInt64-amount {
			return nil, 0, operationError(400, "VALIDATION_ERROR", "saldo sukarela terlalu besar", nil), nil
		}
		after := before + amount
		transaction.SaldoSebelum = &before
		transaction.SaldoSesudah = &after
	}
	transactionID, err := repo.InsertTransaction(ctx, transaction, userID, key)
	if err != nil {
		return nil, 0, nil, err
	}
	for _, allocation := range allocations {
		if err := repo.InsertAllocation(ctx, transactionID, allocation.IDTagihan, allocation.Nominal); err != nil {
			return nil, 0, nil, err
		}
		if err := repo.AddInvoicePaid(ctx, allocation.IDTagihan, allocation.Nominal); err != nil {
			return nil, 0, nil, err
		}
	}
	var voluntaryBalance *models.SaldoSukarela
	if input.JenisSimpanan == "Sukarela" {
		if err := repo.RecomputeVoluntaryBalances(ctx, member.ID); err != nil {
			return nil, 0, nil, err
		}
		balance, err := repo.VoluntaryBalance(ctx, member.ID)
		if err != nil {
			return nil, 0, nil, err
		}
		voluntaryBalance = &models.SaldoSukarela{
			IDAnggota: member.ID, NoAnggota: member.NoAnggota, Nama: member.Nama,
			Saldo: balance, TotalSetoran: balance,
		}
	}
	transaction.IDTransaksi = transactionID
	savedTransaction, err := repo.TransactionByID(ctx, koperasiID, transactionID)
	if err != nil {
		return nil, 0, nil, err
	}
	transaction = *savedTransaction
	result := &models.HasilTransaksiSimpanan{
		Transaksi: transaction, TagihanTerdampak: affected, SaldoSukarela: voluntaryBalance,
	}
	envelopeBody, err := json.Marshal(transactionResponseEnvelope{
		Success: true, Message: "Pembayaran tercatat", Data: result,
	})
	if err != nil {
		return nil, 0, nil, err
	}
	if err := repo.FinishIdempotency(ctx, koperasiID, key, "selesai", 201, envelopeBody); err != nil {
		return nil, 0, nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, 0, nil, err
	}
	return result, 201, nil, nil
}

func (s *SimpananService) ensureMemberInvoice(
	ctx context.Context,
	repo *repositories.SimpananRepository,
	koperasiID int,
	member *repositories.SimpananMemberRecord,
	kind, targetPeriod, firstConfig string,
	overrides map[string]int64,
) error {
	if _, err := repo.MemberInvoice(ctx, koperasiID, member.ID, kind, targetPeriod, false); err == nil {
		return nil
	} else if !errors.Is(err, repositories.ErrNotFound) {
		return err
	}
	if member.Status != "Aktif" {
		return operationError(409, "ANGGOTA_TIDAK_AKTIF", "anggota nonaktif tidak dapat menerima tagihan baru", nil)
	}
	configs, err := repo.ConfigurationHistory(ctx, koperasiID)
	if err != nil {
		return err
	}
	config := effectiveConfigFor(configs, targetPeriod)
	if config == nil {
		return operationError(409, "KONFIGURASI_BELUM_DIATUR", "konfigurasi nominal belum tersedia untuk periode ini", nil)
	}
	if kind == "Wajib" {
		amount := config.NominalWajib
		if override, ok := overrides[targetPeriod]; ok {
			amount = override
		}
		if amount <= 0 {
			return operationError(409, "KONFIGURASI_BELUM_DIATUR", "nominal simpanan wajib belum diatur untuk periode ini", nil)
		}
		return repo.InsertMemberInvoice(ctx, member.ID,
			invoiceNumber(kind, targetPeriod, member.NoAnggota), kind, targetPeriod,
			amount, dueDate(targetPeriod, config.JatuhTempoHari))
	}
	exists, err := repo.HasInvoiceForMemberType(ctx, member.ID, "Pokok")
	if err != nil {
		return err
	}
	if exists {
		return nil
	}
	start := monthPeriod(member.TanggalMasuk)
	if start < firstConfig {
		start = firstConfig
	}
	for period := start; period <= targetPeriod; period = nextSimpananPeriod(period) {
		effective := effectiveConfigFor(configs, period)
		if effective == nil || effective.NominalPokok <= 0 {
			continue
		}
		if period != targetPeriod {
			return operationError(400, "PERIODE_TIDAK_BERLAKU", "tagihan simpanan pokok sudah seharusnya dibuat pada periode lebih awal", nil)
		}
		return repo.InsertMemberInvoice(ctx, member.ID,
			invoiceNumber(kind, period, member.NoAnggota), kind, period,
			effective.NominalPokok, dueDate(period, effective.JatuhTempoHari))
	}
	return operationError(409, "KONFIGURASI_BELUM_DIATUR", "nominal simpanan pokok belum diatur untuk periode ini", nil)
}

func validateTransactionInput(input CatatTransaksiSimpananInput) *SimpananOperationError {
	if input.Arah != "" && input.Arah != "Setor" {
		return operationError(400, "VALIDATION_ERROR", "arah hanya mendukung Setor; penarikan simpanan belum tersedia", nil)
	}
	if input.IDAnggota <= 0 {
		return operationError(400, "VALIDATION_ERROR", "id_anggota harus berupa bilangan positif", nil)
	}
	if input.TanggalBayar == "" {
		return operationError(400, "VALIDATION_ERROR", "tanggal_bayar wajib diisi", nil)
	}
	if _, err := time.Parse("2006-01-02", input.TanggalBayar); err != nil {
		return operationError(400, "VALIDATION_ERROR", "tanggal_bayar harus berformat YYYY-MM-DD", nil)
	}
	if input.Metode != "Tunai" && input.Metode != "Transfer" {
		return operationError(400, "VALIDATION_ERROR", "metode harus Tunai atau Transfer", nil)
	}
	switch input.JenisSimpanan {
	case "Pokok":
		if len(input.Alokasi) != 1 || input.Nominal != nil {
			return operationError(400, "VALIDATION_ERROR", "simpanan pokok memerlukan tepat satu alokasi dan tidak menerima field nominal", nil)
		}
	case "Wajib":
		if len(input.Alokasi) == 0 || input.Nominal != nil {
			return operationError(400, "VALIDATION_ERROR", "simpanan wajib memerlukan alokasi dan tidak menerima field nominal", nil)
		}
	case "Sukarela":
		if input.Nominal == nil || *input.Nominal <= 0 || len(input.Alokasi) != 0 {
			return operationError(400, "VALIDATION_ERROR", "simpanan sukarela memerlukan nominal positif tanpa alokasi", nil)
		}
	default:
		return operationError(400, "VALIDATION_ERROR", "jenis_simpanan tidak valid", nil)
	}
	seen := make(map[string]struct{}, len(input.Alokasi))
	for _, allocation := range input.Alokasi {
		if !validSimpananPeriod(allocation.Periode) || allocation.Nominal <= 0 {
			return operationError(400, "ALOKASI_TIDAK_VALID", "periode atau nominal alokasi tidak valid",
				[]AllocationValidationDetail{{Periode: allocation.Periode, Alasan: "periode atau nominal tidak valid"}})
		}
		if _, exists := seen[allocation.Periode]; exists {
			return operationError(400, "ALOKASI_TIDAK_VALID", "periode alokasi tidak boleh duplikat",
				[]AllocationValidationDetail{{Periode: allocation.Periode, Alasan: "periode duplikat"}})
		}
		seen[allocation.Periode] = struct{}{}
	}
	return nil
}

func transactionReferencePrefix(kind, date string) string {
	code := "SS"
	switch kind {
	case "Pokok":
		code = "SP"
	case "Wajib":
		code = "SW"
	}
	return fmt.Sprintf("TRX/%s/%s/", code, strings.ReplaceAll(date[:7], "-", "/"))
}

func invoiceStatus(nominal, paid int64, due, today time.Time) string {
	switch {
	case nominal-paid <= 0:
		return "Lunas"
	case today.After(due):
		return "Jatuh Tempo"
	case paid > 0:
		return "Dibayar Sebagian"
	default:
		return "Belum Dibayar"
	}
}

func addSimpananMonths(period string, months int) string {
	parsed, err := time.Parse("2006-01", period)
	if err != nil {
		return period
	}
	return parsed.AddDate(0, months, 0).Format("2006-01")
}

func operationError(status int, code, message string, details any) *SimpananOperationError {
	return &SimpananOperationError{HTTPStatus: status, Code: code, Message: message, Details: details}
}

func marshalTransactionError(status int, code, message string, details any) ([]byte, error) {
	return json.Marshal(transactionResponseEnvelope{
		Success: false,
		Error:   &transactionErrorEnvelope{Code: code, Message: message, Details: details},
	})
}

func idempotencyReplay(
	record *repositories.IdempotencyRecord,
	requestHash string,
) *TransactionHTTPResult {
	if record == nil {
		body, _ := marshalTransactionError(500, "INTERNAL_ERROR", "terjadi kesalahan pada simpanan", nil)
		return &TransactionHTTPResult{StatusCode: 500, Body: body}
	}
	if record.RequestHash != requestHash {
		body, _ := marshalTransactionError(422, "IDEMPOTENCY_KEY_REUSED",
			"Idempotency-Key sudah digunakan untuk request berbeda", nil)
		return &TransactionHTTPResult{StatusCode: 422, Body: body}
	}
	if record.Status == "in_progress" {
		body, _ := marshalTransactionError(409, "REQUEST_IN_PROGRESS",
			"request dengan Idempotency-Key ini masih diproses", nil)
		return &TransactionHTTPResult{StatusCode: 409, Body: body, RetryAfter: true}
	}
	if record.HTTPStatus == nil || len(record.Response) == 0 {
		body, _ := marshalTransactionError(500, "INTERNAL_ERROR", "respons idempotensi tidak lengkap", nil)
		return &TransactionHTTPResult{StatusCode: 500, Body: body}
	}
	return &TransactionHTTPResult{
		StatusCode: *record.HTTPStatus, Body: record.Response, Replayed: true,
	}
}

func (s *SimpananService) ListTransactions(
	ctx context.Context,
	koperasiID int,
	filter repositories.TransaksiFilter,
) ([]models.TransaksiSimpanan, int, error) {
	if koperasiID <= 0 || filter.Limit < 1 || filter.Limit > 100 || filter.Offset < 0 ||
		(filter.Kind != "" && filter.Kind != "Pokok" && filter.Kind != "Wajib" && filter.Kind != "Sukarela") ||
		(filter.From != nil && !validSimpananDate(*filter.From)) ||
		(filter.Through != nil && !validSimpananDate(*filter.Through)) ||
		(filter.From != nil && filter.Through != nil && *filter.From > *filter.Through) {
		return nil, 0, ErrSimpananInvalidInput
	}
	return s.repo.ListTransactions(ctx, koperasiID, filter)
}

func (s *SimpananService) TransactionDetails(
	ctx context.Context,
	koperasiID int,
	transactionID int64,
) (*models.TransaksiSimpanan, error) {
	if koperasiID <= 0 || transactionID <= 0 {
		return nil, ErrSimpananInvalidInput
	}
	return s.repo.TransactionByID(ctx, koperasiID, transactionID)
}

func (s *SimpananService) MemberForUser(
	ctx context.Context,
	koperasiID, userID int,
) (*repositories.SimpananMemberRecord, error) {
	if koperasiID <= 0 || userID <= 0 {
		return nil, ErrSimpananInvalidInput
	}
	return s.repo.MemberForUser(ctx, koperasiID, userID)
}

func (s *SimpananService) MemberSavings(
	ctx context.Context,
	koperasiID, memberID int,
) (*models.RingkasanSimpananAnggota, error) {
	if koperasiID <= 0 || memberID <= 0 {
		return nil, ErrSimpananInvalidInput
	}
	member, err := s.repo.MemberSavingsInfo(ctx, koperasiID, memberID)
	if err != nil {
		return nil, err
	}
	today := jakartaToday()

	// Generator tagihan lazy: dashboard anggota memakai S8, jadi tanpa
	// pemanggilan ini tagihan periode berjalan baru muncul setelah seorang
	// pengurus membuka halaman tagihan. Pola sama dengan ListInvoices/
	// InvoiceSummary: kunci koperasi, generate di dalam transaksi, lalu baca.
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	txRepo := s.repo.WithTx(tx)
	if err := txRepo.LockCooperative(ctx, koperasiID); err != nil {
		return nil, err
	}
	if _, _, _, err := generateInvoices(ctx, txRepo, koperasiID, currentSimpananPeriod(), ""); err != nil {
		return nil, err
	}
	outstanding, err := txRepo.MemberInvoices(ctx, memberID, today, true, true)
	if err != nil {
		return nil, err
	}
	allInvoices, err := txRepo.MemberInvoices(ctx, memberID, today, false, false)
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	totalOverdue, err := s.repo.MemberOverdueTotal(ctx, memberID, today)
	if err != nil {
		return nil, err
	}
	filled, err := s.repo.EffectiveConfigurationFilled(ctx, koperasiID, currentSimpananPeriod())
	if err != nil {
		return nil, err
	}
	balance, err := s.repo.VoluntaryBalance(ctx, memberID)
	if err != nil {
		return nil, err
	}
	var voluntary *models.SaldoSukarela
	if balance > 0 {
		voluntary = &models.SaldoSukarela{
			IDAnggota: member.ID, NoAnggota: member.NoAnggota, Nama: member.Nama,
			Saldo: balance, TotalSetoran: balance,
		}
	}
	transactions, _, err := s.repo.ListTransactions(ctx, koperasiID, repositories.TransaksiFilter{
		MemberID: memberID, Limit: 10,
	})
	if err != nil {
		return nil, err
	}
	return &models.RingkasanSimpananAnggota{
		Anggota: models.AnggotaSimpanan{
			IDAnggota: member.ID, NoAnggota: member.NoAnggota, Nama: member.Nama,
			StatusKeanggotaan: member.Status, TanggalMasuk: member.TanggalMasuk.Format("2006-01-02"),
		},
		KonfigurasiTerisi: filled, TotalTunggakan: totalOverdue,
		TagihanOutstanding: outstanding, Tagihan: allInvoices,
		SaldoSukarela: voluntary, RiwayatTransaksi: transactions,
	}, nil
}

func validSimpananDate(value string) bool {
	parsed, err := time.Parse("2006-01-02", value)
	return err == nil && parsed.Format("2006-01-02") == value
}

func transactionDateAllowed(value string, today time.Time) bool {
	paidAt, err := time.ParseInLocation("2006-01-02", value, jakartaLocation())
	return err == nil && !paidAt.After(today)
}
