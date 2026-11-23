package handlers

import (
	"encoding/json"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"

	"github.com/gofiber/fiber/v3"
)

func TestPendaftaranPaginationDefaultsAndValidation(t *testing.T) {
	tests := []struct {
		name      string
		target    string
		wantPage  int
		wantLimit int
		wantError bool
	}{
		{name: "defaults", target: "/", wantPage: 1, wantLimit: 20},
		{name: "custom", target: "/?page=3&limit=50", wantPage: 3, wantLimit: 50},
		{name: "minimum limit", target: "/?page=1&limit=1", wantPage: 1, wantLimit: 1},
		{name: "maximum limit", target: "/?page=1&limit=100", wantPage: 1, wantLimit: 100},
		{name: "non-numeric page", target: "/?page=abc", wantError: true},
		{name: "zero page", target: "/?page=0", wantError: true},
		{name: "zero limit", target: "/?limit=0", wantError: true},
		{name: "excessive limit", target: "/?limit=101", wantError: true},
		{name: "negative limit", target: "/?limit=-1", wantError: true},
		{name: "offset overflow", target: "/?page=9223372036854775807&limit=2", wantError: true},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			app := fiber.New()
			app.Get("/", func(c fiber.Ctx) error {
				page, limit, err := parsePagination(c)
				if err != nil {
					return c.SendStatus(fiber.StatusBadRequest)
				}
				return c.JSON([]int{page, limit})
			})
			response, err := app.Test(httptest.NewRequest("GET", test.target, nil))
			if err != nil {
				t.Fatal(err)
			}
			defer response.Body.Close()
			if test.wantError {
				if response.StatusCode != fiber.StatusBadRequest {
					t.Fatalf("status = %d, want 400", response.StatusCode)
				}
				return
			}
			var got []int
			if err := json.NewDecoder(response.Body).Decode(&got); err != nil {
				t.Fatal(err)
			}
			if !reflect.DeepEqual(got, []int{test.wantPage, test.wantLimit}) {
				t.Fatalf("pagination = %v, want [%d %d]", got, test.wantPage, test.wantLimit)
			}
		})
	}
}

func TestPendaftaranValidStatuses(t *testing.T) {
	for _, status := range []string{"Draft", "Submitted", "In_Review", "Approved", "Rejected", "Revision"} {
		if !validPendaftaranStatus(status) {
			t.Errorf("validPendaftaranStatus(%q) = false", status)
		}
	}
	for _, status := range []string{"", "draft", "Pending", "Approved "} {
		if validPendaftaranStatus(status) {
			t.Errorf("validPendaftaranStatus(%q) = true", status)
		}
	}
}

func TestApprovePendaftaranRequiresFinalMemberType(t *testing.T) {
	app := fiber.New()
	app.Use(func(c fiber.Ctx) error {
		c.Locals("user_id", 1)
		return c.Next()
	})
	handler := NewPendaftaranHandler(nil, nil, nil)
	app.Post("/:id/setujui", handler.Approve)

	for _, body := range []string{
		"",
		`{}`,
		`{"id_jenis_anggota":2}`,
		`{"id_jenis_anggota_final":0}`,
		`{"id_jenis_anggota_final":-1}`,
	} {
		request := httptest.NewRequest("POST", "/1/setujui", strings.NewReader(body))
		request.Header.Set("Content-Type", "application/json")
		response, err := app.Test(request)
		if err != nil {
			t.Fatalf("app.Test(%q) error = %v", body, err)
		}
		response.Body.Close()
		if response.StatusCode != fiber.StatusBadRequest {
			t.Errorf("approval body %q status = %d, want 400", body, response.StatusCode)
		}
	}
}

func TestAnggotaPaginationDefaultsAndBounds(t *testing.T) {
	tests := []struct {
		target string
		page   int
		limit  int
		bad    bool
	}{
		{target: "/", page: 1, limit: 20},
		{target: "/?page=4&limit=25", page: 4, limit: 25},
		{target: "/?page=0", bad: true},
		{target: "/?page=nope", bad: true},
		{target: "/?limit=0", bad: true},
		{target: "/?limit=101", bad: true},
	}
	for _, test := range tests {
		app := fiber.New()
		app.Get("/", func(c fiber.Ctx) error {
			page, limit, err := anggotaPage(c)
			if err != nil {
				return c.SendStatus(fiber.StatusBadRequest)
			}
			return c.JSON([]int{page, limit})
		})
		response, err := app.Test(httptest.NewRequest("GET", test.target, nil))
		if err != nil {
			t.Fatal(err)
		}
		if test.bad {
			response.Body.Close()
			if response.StatusCode != fiber.StatusBadRequest {
				t.Errorf("%s status = %d, want 400", test.target, response.StatusCode)
			}
			continue
		}
		var got []int
		if err := json.NewDecoder(response.Body).Decode(&got); err != nil {
			response.Body.Close()
			t.Fatal(err)
		}
		response.Body.Close()
		if !reflect.DeepEqual(got, []int{test.page, test.limit}) {
			t.Errorf("%s pagination = %v, want [%d %d]", test.target, got, test.page, test.limit)
		}
	}
}

func TestAnggotaValidStatuses(t *testing.T) {
	for _, status := range []string{"Aktif", "Tidak Aktif", "Calon", "Keluar"} {
		if !validAnggotaStatusRequest(status) {
			t.Errorf("validAnggotaStatusRequest(%q) = false", status)
		}
	}
	for _, status := range []string{"", "aktif", "Nonaktif", "Keluar "} {
		if validAnggotaStatusRequest(status) {
			t.Errorf("validAnggotaStatusRequest(%q) = true", status)
		}
	}
}

func TestValidateTeleponTrimsDeduplicatesAndEnforcesCount(t *testing.T) {
	got, err := validateTelepon([]string{" 0812 ", "", "0813", "0812"})
	if err != nil {
		t.Fatalf("validateTelepon() error = %v", err)
	}
	want := []string{"0812", "0813"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("validateTelepon() = %v, want %v", got, want)
	}

	for _, input := range [][]string{
		{"", "   "},
		{"1", "2", "3", "4", "5", "6"},
	} {
		if _, err := validateTelepon(input); err == nil {
			t.Errorf("validateTelepon(%v) expected validation error", input)
		}
	}
}

func TestAuditMaskingHelpers(t *testing.T) {
	for _, test := range []struct {
		input string
		want  string
		call  func(string) string
	}{
		{"budi@example.test", "bu***@example.test", maskEmail},
		{"ab@example.test", "***@example.test", maskEmail},
		{"invalid-email", "***", maskEmail},
		{"1234567890123456", "1234********3456", maskNIK},
		{"1234567", "***", maskNIK},
		{"+6281234567890", "+62812****7890", maskPhone},
		{"1234567", "***", maskPhone},
	} {
		if got := test.call(test.input); got != test.want {
			t.Errorf("mask helper(%q) = %q, want %q", test.input, got, test.want)
		}
	}
}

func TestValidDokumenJenisRequest(t *testing.T) {
	for _, value := range []string{"KTP", "KK", "Pas_Foto", "Surat_Kerja", "Slip_Gaji", "NPWP", "Lainnya"} {
		if !validDokumenJenisRequest(value) {
			t.Errorf("validDokumenJenisRequest(%q) = false", value)
		}
	}
	for _, value := range []string{"", "ktp", "Passport"} {
		if validDokumenJenisRequest(value) {
			t.Errorf("validDokumenJenisRequest(%q) = true", value)
		}
	}
}

func TestDokumenIDParserRejectsInvalidIDs(t *testing.T) {
	for _, test := range []struct {
		path string
		want int
		bad  bool
	}{
		{path: "/9", want: 9},
		{path: "/0", bad: true},
		{path: "/-4", bad: true},
		{path: "/nope", bad: true},
	} {
		app := fiber.New()
		app.Get("/:id", func(c fiber.Ctx) error {
			id, err := parseDokumenID(c)
			if err != nil {
				return c.SendStatus(fiber.StatusBadRequest)
			}
			return c.JSON(id)
		})
		response, err := app.Test(httptest.NewRequest("GET", test.path, nil))
		if err != nil {
			t.Fatal(err)
		}
		wantStatus := fiber.StatusOK
		if test.bad {
			wantStatus = fiber.StatusBadRequest
		}
		if response.StatusCode != wantStatus {
			response.Body.Close()
			t.Errorf("path %q status = %d, want %d", test.path, response.StatusCode, wantStatus)
			continue
		}
		if !test.bad {
			var got int
			if err := json.NewDecoder(response.Body).Decode(&got); err != nil {
				response.Body.Close()
				t.Fatal(err)
			}
			if got != test.want {
				t.Errorf("parsed ID = %d, want %d", got, test.want)
			}
		}
		response.Body.Close()
	}
}

func TestPendaftaranIDParserRejectsInvalidIDs(t *testing.T) {
	for _, test := range []struct {
		path string
		want int
		bad  bool
	}{
		{path: "/1", want: 1},
		{path: "/0", bad: true},
		{path: "/-1", bad: true},
		{path: "/abc", bad: true},
	} {
		app := fiber.New()
		app.Get("/:id", func(c fiber.Ctx) error {
			id, err := parsePendaftaranID(c)
			if err != nil {
				return c.SendStatus(fiber.StatusBadRequest)
			}
			return c.JSON(id)
		})
		response, err := app.Test(httptest.NewRequest("GET", test.path, nil))
		if err != nil {
			t.Fatal(err)
		}
		wantStatus := fiber.StatusOK
		if test.bad {
			wantStatus = fiber.StatusBadRequest
		}
		if response.StatusCode != wantStatus {
			response.Body.Close()
			t.Errorf("path %q status = %d, want %d", test.path, response.StatusCode, wantStatus)
			return
		}
		if !test.bad {
			var got int
			if err := json.NewDecoder(response.Body).Decode(&got); err != nil {
				response.Body.Close()
				t.Fatal(err)
			}
			if got != test.want {
				response.Body.Close()
				t.Errorf("path %q parsed ID = %d, want %d", test.path, got, test.want)
			}
		}
		response.Body.Close()
	}
}
