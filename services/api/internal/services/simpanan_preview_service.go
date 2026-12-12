package services

import (
	"context"
	"fmt"
	"sort"

	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
)

func (s *SimpananService) PreviewConfiguration(
	ctx context.Context,
	koperasiID int,
	nominalPokok, nominalWajib int64,
	dueDay int,
	period string,
) (*models.PratinjauKonfigurasiSimpanan, error) {
	if koperasiID <= 0 || nominalPokok < 0 || nominalWajib < 0 ||
		dueDay < 1 || dueDay > 28 || !validSimpananPeriod(period) {
		return nil, ErrSimpananInvalidInput
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	repo := s.repo.WithTx(tx)
	if err := repo.ShareLockCooperative(ctx, koperasiID); err != nil {
		return nil, err
	}
	configs, err := repo.ConfigurationHistory(ctx, koperasiID)
	if err != nil {
		return nil, err
	}
	hypothetical := models.RiwayatKonfigurasiSimpanan{
		NominalPokok: nominalPokok, NominalWajib: nominalWajib,
		JatuhTempoHari: dueDay, BerlakuMulai: period,
	}
	replaced := false
	for index := range configs {
		if configs[index].BerlakuMulai == period {
			configs[index] = hypothetical
			replaced = true
			break
		}
	}
	if !replaced {
		configs = append(configs, hypothetical)
	}
	sortConfigurationHistory(configs)

	nowPeriod := currentSimpananPeriod()
	end := nowPeriod
	nextPeriod, err := repo.NextConfigurationPeriod(ctx, koperasiID, period)
	if err != nil {
		return nil, err
	}
	var periodEnd *string
	if nextPeriod != nil {
		previous := previousSimpananPeriod(*nextPeriod)
		periodEnd = &previous
		if previous < end {
			end = previous
		}
	}
	preview := &models.PratinjauKonfigurasiSimpanan{
		PeriodeBerlaku: period, PeriodeSelesai: periodEnd,
		DapatDisimpan: true, Konflik: make([]models.SimpananKonflik, 0),
	}
	affected := make(map[int]struct{})
	if period <= end {
		overrides, err := repo.Overrides(ctx, koperasiID)
		if err != nil {
			return nil, err
		}
		invoices, err := repo.InvoicesForRecalculation(ctx, koperasiID, period, end)
		if err != nil {
			return nil, err
		}
		for _, invoice := range invoices {
			config := effectiveConfigFor(configs, invoice.Periode)
			if config == nil {
				preview.TagihanTetap++
				continue
			}
			amount := config.NominalPokok
			if invoice.Jenis == "Wajib" {
				amount = config.NominalWajib
				if override, ok := overrides[invoice.Periode]; ok {
					amount = override
				}
			}
			// Tagihan `Lunas` pun ikut dihitung ulang agar pratinjau sama dengan
			// S2 (B1/B3) dan konflik terbayar terdeteksi walau tagihan lunas.
			if amount <= 0 {
				preview.TagihanTetap++
				continue
			}
			if invoice.Terbayar > amount {
				preview.KonflikTerbayar++
				preview.DapatDisimpan = false
				preview.Konflik = append(preview.Konflik, models.SimpananKonflik{
					IDAnggota: invoice.IDAnggota, NoAnggota: invoice.NoAnggota,
					Periode: invoice.Periode, JenisSimpanan: invoice.Jenis,
					Terbayar: invoice.Terbayar, NominalBaru: amount,
				})
				continue
			}
			due := dueDate(invoice.Periode, config.JatuhTempoHari)
			if amount != invoice.Nominal || due.Format("2006-01-02") != invoice.DueDate.Format("2006-01-02") {
				preview.TagihanDihitungUlang++
				affected[invoice.IDAnggota] = struct{}{}
			} else {
				preview.TagihanTetap++
			}
		}
		newCount, members, err := s.previewNewInvoices(ctx, repo, koperasiID, configs, overrides, period, end)
		if err != nil {
			return nil, err
		}
		preview.TagihanDibuat = newCount
		for memberID := range members {
			affected[memberID] = struct{}{}
		}
	}
	preview.AnggotaTerdampak = len(affected)
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return preview, nil
}

func (s *SimpananService) previewNewInvoices(
	ctx context.Context,
	repo *repositories.SimpananRepository,
	koperasiID int,
	configs []models.RiwayatKonfigurasiSimpanan,
	overrides map[string]int64,
	start, end string,
) (int, map[int]struct{}, error) {
	existing, err := repo.ExistingInvoiceKeys(ctx, koperasiID, start, end)
	if err != nil {
		return 0, nil, err
	}
	members, err := repo.ActiveMembers(ctx, koperasiID)
	if err != nil {
		return 0, nil, err
	}
	if len(configs) == 0 {
		return 0, map[int]struct{}{}, nil
	}
	firstConfig := configs[0].BerlakuMulai
	count := 0
	affected := make(map[int]struct{})
	for _, member := range members {
		memberStart := monthPeriod(member.TanggalMasuk)
		if memberStart < firstConfig {
			memberStart = firstConfig
		}
		if memberStart < start {
			memberStart = start
		}
		if memberStart > end {
			continue
		}
		hasPrincipal, err := repo.HasInvoiceForMemberType(ctx, member.IDAnggota, "Pokok")
		if err != nil {
			return 0, nil, err
		}
		for period := memberStart; period <= end; period = nextSimpananPeriod(period) {
			config := effectiveConfigFor(configs, period)
			if config == nil {
				continue
			}
			if !hasPrincipal && config.NominalPokok > 0 {
				key := invoiceKey(member.IDAnggota, "Pokok", period)
				if _, exists := existing[key]; !exists {
					count++
					affected[member.IDAnggota] = struct{}{}
					existing[key] = struct{}{}
				}
				hasPrincipal = true
			}
			amount := config.NominalWajib
			if override, ok := overrides[period]; ok {
				amount = override
			}
			if amount > 0 {
				key := invoiceKey(member.IDAnggota, "Wajib", period)
				if _, exists := existing[key]; !exists {
					count++
					affected[member.IDAnggota] = struct{}{}
					existing[key] = struct{}{}
				}
			}
		}
	}
	return count, affected, nil
}

func invoiceKey(memberID int, kind, period string) string {
	return fmt.Sprintf("%d:%s:%s", memberID, kind, period)
}

func sortConfigurationHistory(configs []models.RiwayatKonfigurasiSimpanan) {
	sort.Slice(configs, func(i, j int) bool {
		return configs[i].BerlakuMulai < configs[j].BerlakuMulai
	})
}
