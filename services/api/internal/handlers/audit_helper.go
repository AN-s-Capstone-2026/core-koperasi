package handlers

import "strings"

// maskEmail — budi@example.com → bu***@example.com
func maskEmail(email string) string {
	parts := strings.SplitN(email, "@", 2)
	if len(parts) != 2 {
		return "***"
	}
	if len(parts[0]) <= 2 {
		return "***@" + parts[1]
	}
	return parts[0][:2] + "***@" + parts[1]
}

// maskNIK — 3201234567890123 → 3201********0123
func maskNIK(nik string) string {
	if len(nik) < 8 {
		return "***"
	}
	return nik[:4] + "********" + nik[len(nik)-4:]
}

// maskPhone — +6281234567890 → +62812****7890
func maskPhone(phone string) string {
	if len(phone) < 8 {
		return "***"
	}
	return phone[:6] + "****" + phone[len(phone)-4:]
}
