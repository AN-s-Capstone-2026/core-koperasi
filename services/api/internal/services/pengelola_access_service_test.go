package services

import (
	"errors"
	"testing"

	"koperasi-api/internal/models"
	"koperasi-api/internal/repositories"
)

func TestAccessNormalizePermissionCodes(t *testing.T) {
	t.Run("nil stays nil so patch can distinguish unchanged", func(t *testing.T) {
		got, err := accessNormalizePermissionCodes(nil)
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if got != nil {
			t.Fatalf("expected nil, got %#v", got)
		}
	})

	t.Run("empty slice becomes empty slice", func(t *testing.T) {
		got, err := accessNormalizePermissionCodes([]string{})
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if got == nil || len(got) != 0 {
			t.Fatalf("expected empty non-nil slice, got %#v", got)
		}
	})

	t.Run("trims deduplicates and sorts", func(t *testing.T) {
		got, err := accessNormalizePermissionCodes([]string{
			" unit_usaha.view ", "simpanan.view", "unit_usaha.view", "buku_kas.view",
		})
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		want := []string{"buku_kas.view", "simpanan.view", "unit_usaha.view"}
		if len(got) != len(want) {
			t.Fatalf("expected %v, got %v", want, got)
		}
		for i := range want {
			if got[i] != want[i] {
				t.Fatalf("expected %v, got %v", want, got)
			}
		}
	})

	t.Run("blank code is rejected", func(t *testing.T) {
		if _, err := accessNormalizePermissionCodes([]string{"simpanan.view", "   "}); err == nil {
			t.Fatal("expected validation error for blank permission code")
		}
	})
}

func TestAccessEffectivePermissions(t *testing.T) {
	unitA, unitB := 4, 9

	t.Run("template only", func(t *testing.T) {
		tmpl, direct, effective := accessEffectivePermissions(
			[]string{"unit_usaha.view", "buku_kas.view"}, nil, &unitA,
		)
		assertStrings(t, "template", tmpl, "buku_kas.view", "unit_usaha.view")
		assertStrings(t, "direct", direct)
		assertStrings(t, "effective", effective, "buku_kas.view", "unit_usaha.view")
	})

	t.Run("direct grant without unit applies everywhere", func(t *testing.T) {
		grants := []repositories.DirectGrant{{Code: "pemasok.manage"}}
		tmpl, direct, effective := accessEffectivePermissions(
			[]string{"unit_usaha.view"}, grants, &unitA,
		)
		assertStrings(t, "template", tmpl, "unit_usaha.view")
		assertStrings(t, "direct", direct, "pemasok.manage")
		assertStrings(t, "effective", effective, "pemasok.manage", "unit_usaha.view")
	})

	t.Run("unit scoped grant honoured for matching unit only", func(t *testing.T) {
		grants := []repositories.DirectGrant{{Code: "pemasok.manage", IDUnitKerja: &unitA}}
		_, direct, effective := accessEffectivePermissions(nil, grants, &unitA)
		assertStrings(t, "direct", direct, "pemasok.manage")
		assertStrings(t, "effective", effective, "pemasok.manage")

		_, directOther, effectiveOther := accessEffectivePermissions(nil, grants, &unitB)
		assertStrings(t, "direct other unit", directOther)
		assertStrings(t, "effective other unit", effectiveOther)
	})

	t.Run("unit scoped grant ignored when pengelola has no unit", func(t *testing.T) {
		grants := []repositories.DirectGrant{{Code: "pemasok.manage", IDUnitKerja: &unitA}}
		_, direct, effective := accessEffectivePermissions(nil, grants, nil)
		assertStrings(t, "direct", direct)
		assertStrings(t, "effective", effective)
	})

	t.Run("template and direct union without duplicates", func(t *testing.T) {
		grants := []repositories.DirectGrant{{Code: "buku_kas.view"}}
		_, _, effective := accessEffectivePermissions(
			[]string{"buku_kas.view", "unit_usaha.view"}, grants, &unitA,
		)
		assertStrings(t, "effective", effective, "buku_kas.view", "unit_usaha.view")
	})
}

func TestAccessTemplateCode(t *testing.T) {
	for _, test := range []struct{ name, want string }{
		{name: "Admin Toko", want: "ADMIN_TOKO"},
		{name: "  Administrasi   Unit  ", want: "ADMINISTRASI_UNIT"},
		{name: "Kepala Unit (Toko)", want: "KEPALA_UNIT_TOKO"},
		{name: "!!!", want: "CUSTOM"},
	} {
		if got := accessTemplateCode(test.name); got != test.want {
			t.Errorf("accessTemplateCode(%q) = %q, want %q", test.name, got, test.want)
		}
	}
}

func TestAccessCustomTemplateID(t *testing.T) {
	got := accessCustomTemplateID(3, "ADMIN_TOKO")
	if got != "custom:3:admin-toko" {
		t.Fatalf("expected custom:3:admin-toko, got %q", got)
	}
}

func TestAccessValidateTemplateName(t *testing.T) {
	if err := accessValidateTemplateName("Admin Toko"); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	for _, name := range []string{"", "ab", string(make([]rune, 81))} {
		if err := accessValidateTemplateName(name); err == nil {
			t.Fatalf("expected validation error for %q", name)
		}
	}
}

func TestAccessTrimOptional(t *testing.T) {
	if got := accessTrimOptional(nil); got != nil {
		t.Fatalf("expected nil, got %v", *got)
	}
	blank := "   "
	if got := accessTrimOptional(&blank); got != nil {
		t.Fatalf("expected nil for blank string, got %q", *got)
	}
	value := "  Administrasi khusus toko  "
	got := accessTrimOptional(&value)
	if got == nil || *got != "Administrasi khusus toko" {
		t.Fatalf("unexpected trimmed value: %v", got)
	}
}

func TestAccessGroupCatalogPreservesModuleOrder(t *testing.T) {
	modules := accessGroupCatalog([]models.AccessPermissionItem{
		{Code: "simpanan.view", Modul: "simpanan", Aksi: "view"},
		{Code: "unit_usaha.view", Modul: "unit_usaha", Aksi: "view"},
		{Code: "simpanan.record", Modul: "simpanan", Aksi: "record"},
	})
	if len(modules) != 2 {
		t.Fatalf("expected 2 modules, got %d", len(modules))
	}
	if modules[0].Modul != "simpanan" || modules[1].Modul != "unit_usaha" {
		t.Fatalf("unexpected module order: %v, %v", modules[0].Modul, modules[1].Modul)
	}
	if len(modules[0].Permissions) != 2 {
		t.Fatalf("expected 2 permissions in simpanan, got %d", len(modules[0].Permissions))
	}
	if modules[1].Label != "Unit Usaha" {
		t.Fatalf("expected label 'Unit Usaha', got %q", modules[1].Label)
	}
}

func TestAccessModuleLabel(t *testing.T) {
	for _, test := range []struct{ modul, want string }{
		{modul: "access_template", want: "Access Template"},
		{modul: "buku_kas", want: "Buku Kas"},
		{modul: "unit_usaha", want: "Unit Usaha"},
	} {
		if got := accessModuleLabel(test.modul); got != test.want {
			t.Errorf("accessModuleLabel(%q) = %q, want %q", test.modul, got, test.want)
		}
	}
}

func TestAccessGroupGrants(t *testing.T) {
	unit := 4
	grouped := accessGroupGrants([]repositories.DirectGrant{
		{IDKaryawan: 1, Code: "buku_kas.view"},
		{IDKaryawan: 1, Code: "pemasok.manage", IDUnitKerja: &unit},
		{IDKaryawan: 2, Code: "simpanan.view"},
	})
	if len(grouped[1]) != 2 {
		t.Fatalf("expected 2 grants for pengelola 1, got %d", len(grouped[1]))
	}
	if len(grouped[2]) != 1 {
		t.Fatalf("expected 1 grant for pengelola 2, got %d", len(grouped[2]))
	}
}

func TestAccessOperationErrorCarriesContractCode(t *testing.T) {
	err := accessOpError(409, "TEMPLATE_IN_USE", "template masih dipakai", map[string]any{"n": 1})
	var target *AccessOperationError
	if !errors.As(error(err), &target) {
		t.Fatal("expected *AccessOperationError")
	}
	if target.HTTPStatus != 409 || target.Code != "TEMPLATE_IN_USE" {
		t.Fatalf("unexpected operation error: %+v", target)
	}
	if err.Error() != "TEMPLATE_IN_USE: template masih dipakai" {
		t.Fatalf("unexpected Error() string: %q", err.Error())
	}
}

func assertStrings(t *testing.T, label string, got []string, want ...string) {
	t.Helper()
	if len(got) != len(want) {
		t.Fatalf("%s: expected %v, got %v", label, want, got)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("%s: expected %v, got %v", label, want, got)
		}
	}
}
