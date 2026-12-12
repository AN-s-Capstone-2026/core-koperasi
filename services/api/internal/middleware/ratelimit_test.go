package middleware

import (
	"encoding/json"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gofiber/fiber/v3"
)

func TestExtractIdentity(t *testing.T) {
	tests := []struct {
		name string
		body string
		want string
	}{
		{name: "identity present", body: `{"identity":"person@example.test"}`, want: "person@example.test"},
		{name: "missing body", body: "", want: "unknown"},
		{name: "invalid JSON", body: `{`, want: "unknown"},
		{name: "missing identity", body: `{"email":"person@example.test"}`, want: "unknown"},
		{name: "empty identity", body: `{"identity":""}`, want: "unknown"},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			app := fiber.New()
			app.Post("/", func(c fiber.Ctx) error {
				return c.JSON(fiber.Map{"identity": extractIdentity(c)})
			})
			request := httptest.NewRequest("POST", "/", strings.NewReader(test.body))
			request.Header.Set("Content-Type", "application/json")
			response, err := app.Test(request)
			if err != nil {
				t.Fatal(err)
			}
			defer response.Body.Close()
			var body map[string]string
			if err := json.NewDecoder(response.Body).Decode(&body); err != nil {
				t.Fatal(err)
			}
			if body["identity"] != test.want {
				t.Fatalf("identity = %q, want %q", body["identity"], test.want)
			}
		})
	}
}
