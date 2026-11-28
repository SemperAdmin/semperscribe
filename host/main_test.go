package main

import (
	"net/http"
	"strings"
	"testing"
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
