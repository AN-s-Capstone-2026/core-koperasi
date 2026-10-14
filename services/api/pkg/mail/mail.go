package mail

import (
	"fmt"
	"log"
	"net/smtp"
)

// Sender mengirim email via SMTP.
// Kalau host kosong, fallback ke mode stub (log ke console).
type Sender struct {
	host     string
	port     string
	user     string
	password string
	from     string
}

// NewSender bikin instance Sender.
func NewSender(host, port, user, password, from string) *Sender {
	return &Sender{
		host:     host,
		port:     port,
		user:     user,
		password: password,
		from:     from,
	}
}

// Send mengirim email HTML.
// Kalau SMTP tidak dikonfigurasi (host kosong), email di-log ke console.
func (s *Sender) Send(to, subject, htmlBody string) error {
	// Stub mode — belum ada SMTP
	if s.host == "" {
		log.Printf("[MAIL STUB]\nTo: %s\nSubject: %s\nBody:\n%s\n", to, subject, htmlBody)
		return nil
	}

	// Konstruksi pesan MIME
	msg := []byte(fmt.Sprintf(
		"From: %s\r\n"+
			"To: %s\r\n"+
			"Subject: %s\r\n"+
			"MIME-Version: 1.0\r\n"+
			"Content-Type: text/html; charset=UTF-8\r\n"+
			"\r\n"+
			"%s",
		s.from, to, subject, htmlBody,
	))

	auth := smtp.PlainAuth("", s.user, s.password, s.host)
	addr := s.host + ":" + s.port

	if err := smtp.SendMail(addr, auth, s.from, []string{to}, msg); err != nil {
		return fmt.Errorf("send mail: %w", err)
	}
	return nil
}

func (s *Sender) SendVerificationEmail(to, token, frontendURL string) error {
	// Link ke API GET endpoint (sementara, sampai frontend jadi)
	link := fmt.Sprintf("%s/verify-email?token=%s", frontendURL, token)
	body := fmt.Sprintf(`
		<h2>Verifikasi Email</h2>
		<p>Halo,</p>
		<p>Terima kasih sudah mendaftar di Koperasi.</p>
		<p>Klik link berikut untuk memverifikasi email Anda:</p>
		<p><a href="%s">%s</a></p>
		<p>Link berlaku 24 jam.</p>
		<p>Kalau Anda tidak mendaftar, abaikan email ini.</p>
	`, link, link)
	return s.Send(to, "Verifikasi Email Koperasi", body)
}


// SendResetPasswordEmail kirim link reset password.
func (s *Sender) SendResetPasswordEmail(to, token, frontendURL string) error {
	link := fmt.Sprintf("%s/reset-password?token=%s", frontendURL, token)

	body := fmt.Sprintf(`
		<h2>Reset Password</h2>
		<p>Halo,</p>
		<p>Kami menerima permintaan reset password untuk akun Anda.</p>
		<p>Klik link berikut untuk membuat password baru:</p>
		<p><a href="%s">%s</a></p>
		<p>Link berlaku 30 menit.</p>
		<p>Kalau Anda tidak meminta reset password, abaikan email ini.</p>
	`, link, link)

	return s.Send(to, "Reset Password Koperasi", body)
}

// SendInviteEmail kirim link undangan untuk set password pertama.
func (s *Sender) SendInviteEmail(to, token, frontendURL string) error {
	link := fmt.Sprintf("%s/invite?token=%s", frontendURL, token)

	body := fmt.Sprintf(`
		<h2>Undangan Bergabung</h2>
		<p>Halo,</p>
		<p>Anda diundang untuk bergabung di Koperasi.</p>
		<p>Klik link berikut untuk mengatur password akun Anda:</p>
		<p><a href="%s">%s</a></p>
		<p>Link berlaku 7 hari.</p>
	`, link, link)

	return s.Send(to, "Undangan Bergabung Koperasi", body)
}
