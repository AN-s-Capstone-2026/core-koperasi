package middleware

import (
	"encoding/json"
	"net/http/httptest"
	"testing"

	"github.com/gofiber/fiber/v3"

	"koperasi-api/pkg/response"
)

func TestAuthRequiredRejectsMissingAndMalformedAuthorizationHeaders(t *testing.T) {
	tests := []struct {
		name   string
		header string
	}{
		{name: "missing"},
		{name: "missing bearer scheme", header: "token"},
		{name: "wrong scheme", header: "Basic token"},
		{name: "empty bearer token", header: "Bearer "},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			app := fiber.New()
			app.Get("/", AuthRequired(nil), func(c fiber.Ctx) error {
				return response.OK(c, nil)
			})
			request := httptest.NewRequest("GET", "/", nil)
			if test.header != "" {
				request.Header.Set("Authorization", test.header)
			}
			result, err := app.Test(request)
			if err != nil {
				t.Fatal(err)
			}
			defer result.Body.Close()
			if result.StatusCode != fiber.StatusUnauthorized {
				t.Fatalf("status = %d, want 401", result.StatusCode)
			}
			var body map[string]any
			if err := json.NewDecoder(result.Body).Decode(&body); err != nil {
				t.Fatal(err)
			}
			if body["success"] != false {
				t.Fatalf("expected failure response, got %#v", body)
			}
		})
	}
}

func TestRequirePermissionRejectsRequestWithoutAuthenticatedUser(t *testing.T) {
	app := fiber.New()
	app.Get("/", RequirePermission(nil, "member.read"), func(c fiber.Ctx) error {
		return response.OK(c, nil)
	})
	result, err := app.Test(httptest.NewRequest("GET", "/", nil))
	if err != nil {
		t.Fatal(err)
	}
	defer result.Body.Close()
	if result.StatusCode != fiber.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", result.StatusCode)
	}
}
