package mail

import (
	"bytes"
	"log"
	"strings"
	"testing"
)

func TestStubSenderLogsMessageWithoutSMTP(t *testing.T) {
	var output bytes.Buffer
	previous := log.Writer()
	log.SetOutput(&output)
	t.Cleanup(func() { log.SetOutput(previous) })

	if err := NewSender("", "587", "", "", "").Send("person@example.test", "Test subject", "<p>Body</p>"); err != nil {
		t.Fatalf("stub Send() error = %v", err)
	}
	for _, expected := range []string{"[MAIL STUB]", "person@example.test", "Test subject", "<p>Body</p>"} {
		if !strings.Contains(output.String(), expected) {
			t.Errorf("stub log %q does not contain %q", output.String(), expected)
		}
	}
}

func TestEmailHelpersBuildExpectedLinksInStubMode(t *testing.T) {
	var output bytes.Buffer
	previous := log.Writer()
	log.SetOutput(&output)
	t.Cleanup(func() { log.SetOutput(previous) })

	sender := NewSender("", "", "", "", "")
	cases := []struct {
		name string
		send func() error
		link string
	}{
		{"verification", func() error {
			return sender.SendVerificationEmail("a@example.test", "verify-token", "https://app.test")
		}, "https://app.test/verify-email?token=verify-token"},
		{"password reset", func() error {
			return sender.SendResetPasswordEmail("a@example.test", "reset-token", "https://app.test")
		}, "https://app.test/reset-password?token=reset-token"},
		{"invite", func() error { return sender.SendInviteEmail("a@example.test", "invite-token", "https://app.test") }, "https://app.test/invite?token=invite-token"},
	}
	for _, test := range cases {
		t.Run(test.name, func(t *testing.T) {
			if err := test.send(); err != nil {
				t.Fatalf("send helper: %v", err)
			}
			if !strings.Contains(output.String(), test.link) {
				t.Errorf("stub log does not contain expected link %q", test.link)
			}
		})
	}
}
