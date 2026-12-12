package main

import (
	"strings"
	"testing"
)

func TestValidateBootstrapInput(t *testing.T) {
	valid := bootstrapInput{
		Name: "Ketua Baru", NIK: "3201234567890002",
		Email: "ketua@example.org", MemberNumber: "A-002",
		SK: "SK-2026-001", Password: "A-unique-private-passphrase-2026",
	}
	if err := validateInput(valid); err != nil {
		t.Fatalf("valid input: %v", err)
	}
	cases := []struct {
		name string
		edit func(*bootstrapInput)
	}{
		{"empty name", func(i *bootstrapInput) { i.Name = "" }},
		{"invalid NIK", func(i *bootstrapInput) { i.NIK = "123" }},
		{"invalid email", func(i *bootstrapInput) { i.Email = "not-an-email" }},
		{"invalid member number", func(i *bootstrapInput) { i.MemberNumber = "" }},
		{"invalid SK", func(i *bootstrapInput) { i.SK = "" }},
		{"short password", func(i *bootstrapInput) { i.Password = "short" }},
		{"whitespace password", func(i *bootstrapInput) { i.Password = "              " }},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			in := valid
			tc.edit(&in)
			if err := validateInput(in); err == nil {
				t.Fatal("expected rejection")
			}
		})
	}
}

func TestReadPromptRejectsMissingTerminal(t *testing.T) {
	_, err := readInput(strings.NewReader("not a terminal\n"))
	if err == nil || !strings.Contains(err.Error(), "terminal") {
		t.Fatalf("expected terminal-only refusal, got %v", err)
	}
}
