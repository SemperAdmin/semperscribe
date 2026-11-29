package main

import (
	"net/http"
	"strings"
	"testing"
	"unicode/utf8"
)

// The allowlist forwards STARK's operational headers and nothing else. A
// forwarded Set-Cookie or Access-Control-* header would undo the security
// controls documented on proxyHandler.
func TestCopyForwardedHeadersIsAnAllowlist(t *testing.T) {
	src := http.Header{}
	src.Set("x-request-id", "req-123")
	src.Set("X-Stark-Key-Expiring-Soon", "true")
	src.Set("X-RateLimit-Remaining-Credits-Day", "41")
	src.Set("Retry-After", "30")
	src.Set("Set-Cookie", "session=abc")
	src.Set("Access-Control-Allow-Origin", "*")
	src.Set("Access-Control-Expose-Headers", "x-request-id")
	src.Set("Server", "gateway")

	dst := http.Header{}
	copyForwardedHeaders(dst, src)

	for _, name := range []string{"x-request-id", "X-Stark-Key-Expiring-Soon", "X-RateLimit-Remaining-Credits-Day", "Retry-After"} {
		if dst.Get(name) != src.Get(name) {
			t.Errorf("%s not forwarded", name)
		}
	}
	for _, name := range []string{"Set-Cookie", "Access-Control-Allow-Origin", "Access-Control-Expose-Headers", "Server"} {
		if dst.Get(name) != "" {
			t.Errorf("%s forwarded, must not be", name)
		}
	}
}

func TestWithRequestID(t *testing.T) {
	with := &http.Response{Header: http.Header{}}
	with.Header.Set("x-request-id", "req-123")
	if got := withRequestID("Refused.", with); !strings.Contains(got, "req-123") {
		t.Errorf("request ID missing: %q", got)
	}
	without := &http.Response{Header: http.Header{}}
	if got := withRequestID("Refused.", without); got != "Refused." {
		t.Errorf("message changed with no request ID: %q", got)
	}
}

// The measured locked-key body, 2026-11-29.
const lockedBody = `{"error":{"type":"unauthorized","message":"API key locked - visit the unlock URL to re-enable your key","param":null,"code":null,"unlock_url":"https://genai.mil/stark/user-ui/unlock/9a6aca68-5668-4e56-bf9f-e0e32cd7b927"}}`

func TestExplain401LockedKeyGivesUnlockLink(t *testing.T) {
	got := explain401([]byte(lockedBody))
	for _, want := range []string{"locked", "CAC", "https://genai.mil/stark/user-ui/unlock/9a6aca68-5668-4e56-bf9f-e0e32cd7b927"} {
		if !strings.Contains(got, want) {
			t.Errorf("missing %q in %q", want, got)
		}
	}
}

func TestExplain401RefusesForeignUnlockLink(t *testing.T) {
	for _, bad := range []string{
		"https://evil.example/stark/unlock/1",
		"http://genai.mil/stark/user-ui/unlock/1",
		"https://genai.mil.evil.example/stark/user-ui/unlock/1",
		"https://user@genai.mil/stark/user-ui/unlock/1",
		"https://genai.mil/other/unlock/1",
	} {
		body := `{"error":{"message":"API key locked","unlock_url":"` + bad + `"}}`
		got := explain401([]byte(body))
		if strings.Contains(got, bad) || strings.Contains(got, "Open this link") {
			t.Errorf("passed on %q: %q", bad, got)
		}
		if !strings.Contains(got, "API key locked") {
			t.Errorf("dropped the gateway message: %q", got)
		}
	}
}

func TestExplain401WithoutBody(t *testing.T) {
	got := explain401(nil)
	if !strings.Contains(got, "expire and can be locked") {
		t.Errorf("got %q", got)
	}
	got = explain401([]byte(`{"error":{"message":"bad\nkey\u0007"}}`))
	if strings.ContainsAny(got, "\n\a") {
		t.Errorf("control characters kept: %q", got)
	}
}

func TestCleanTextCutsOnCharacters(t *testing.T) {
	got := cleanText(strings.Repeat("—", 10), 3)
	if got != "———..." || !utf8.ValidString(got) {
		t.Errorf("got %q", got)
	}
}
