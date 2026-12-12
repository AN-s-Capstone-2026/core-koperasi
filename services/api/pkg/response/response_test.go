package response

import (
	"encoding/json"
	"net/http/httptest"
	"testing"

	"github.com/gofiber/fiber/v3"
)

func TestResponseHelpersProduceExpectedStatusAndJSON(t *testing.T) {
	tests := []struct {
		name   string
		status int
		call   func(fiber.Ctx) error
		check  func(t *testing.T, body map[string]any)
	}{
		{
			name: "OK", status: fiber.StatusOK,
			call: func(c fiber.Ctx) error { return OK(c, map[string]string{"id": "1"}) },
			check: func(t *testing.T, body map[string]any) {
				if body["success"] != true || body["data"].(map[string]any)["id"] != "1" {
					t.Fatalf("unexpected success body: %#v", body)
				}
			},
		},
		{
			name: "Created", status: fiber.StatusCreated,
			call: func(c fiber.Ctx) error { return Created(c, map[string]string{"id": "2"}) },
			check: func(t *testing.T, body map[string]any) {
				if body["success"] != true || body["data"].(map[string]any)["id"] != "2" {
					t.Fatalf("unexpected created body: %#v", body)
				}
			},
		},
		{
			name: "Message", status: fiber.StatusAccepted,
			call: func(c fiber.Ctx) error { return Message(c, fiber.StatusAccepted, "queued") },
			check: func(t *testing.T, body map[string]any) {
				if body["success"] != true || body["message"] != "queued" {
					t.Fatalf("unexpected message body: %#v", body)
				}
				if _, exists := body["data"]; exists {
					t.Fatalf("message response must omit data: %#v", body)
				}
			},
		},
		{
			name: "Fail", status: fiber.StatusBadRequest,
			call: func(c fiber.Ctx) error { return Fail(c, fiber.StatusBadRequest, "INVALID", "bad input") },
			check: func(t *testing.T, body map[string]any) {
				detail := body["error"].(map[string]any)
				if body["success"] != false || detail["code"] != "INVALID" || detail["message"] != "bad input" {
					t.Fatalf("unexpected error body: %#v", body)
				}
			},
		},
		{
			name: "FailWithDetails", status: fiber.StatusUnprocessableEntity,
			call: func(c fiber.Ctx) error {
				return FailWithDetails(c, fiber.StatusUnprocessableEntity, "INVALID", "bad fields", map[string]string{"name": "required"})
			},
			check: func(t *testing.T, body map[string]any) {
				detail := body["error"].(map[string]any)
				if detail["details"].(map[string]any)["name"] != "required" {
					t.Fatalf("unexpected error details: %#v", detail)
				}
			},
		},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			app := fiber.New()
			app.Get("/", test.call)
			response, err := app.Test(httptest.NewRequest("GET", "/", nil))
			if err != nil {
				t.Fatalf("Fiber test request: %v", err)
			}
			defer response.Body.Close()
			if response.StatusCode != test.status {
				t.Fatalf("status = %d, want %d", response.StatusCode, test.status)
			}
			var body map[string]any
			if err := json.NewDecoder(response.Body).Decode(&body); err != nil {
				t.Fatalf("decode response JSON: %v", err)
			}
			test.check(t, body)
		})
	}
}
