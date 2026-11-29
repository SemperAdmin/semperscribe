package main

// Tunnel through an HTTP proxy with Windows sign-in.
//
// http.Transport can send a static Proxy-Authorization header, but Kerberos
// and NTLM are challenge and response: the proxy answers 407 with a token,
// and the client's next token has to go back on the SAME connection. So
// this host opens the tunnel itself and hands the transport a finished
// connection, and the transport runs TLS to api.genai.mil inside it. The
// proxy sees only the CONNECT line. The API key, which rides inside TLS,
// never reaches it.

import (
	"bufio"
	"context"
	"crypto/tls"
	"crypto/x509"
	"encoding/base64"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"strings"
	"time"
)

// proxyAuthenticator produces the tokens for one sign-in exchange.
type proxyAuthenticator interface {
	// Step takes the proxy's challenge, nil on the first leg, and returns
	// the token to send next.
	Step(challenge []byte) ([]byte, error)
	Close()
}

// authFactory starts an exchange for a scheme the proxy offered
// ("Negotiate" or "NTLM") against proxyHost. Nil where the platform has no
// Windows sign-in, which leaves a 407 as a plain failure.
type authFactory func(scheme, proxyHost string) (proxyAuthenticator, error)

// proxyAuthError is a 407 the host could not satisfy.
type proxyAuthError struct {
	offered string
	reason  string
}

func (e *proxyAuthError) Error() string {
	return "proxy requires sign-in (HTTP 407, offered " + e.offered + "): " + e.reason
}

// Sign-in exchanges are short: Kerberos takes one token, NTLM two.
const maxAuthLegs = 4

// The most of a 407 body read before the connection is given up on.
const maxDrain = 64 << 10

func dialViaProxy(ctx context.Context, proxy *url.URL, target string, newAuth authFactory) (net.Conn, error) {
	var d net.Dialer
	var conn net.Conn
	// One reader per connection, kept across sign-in legs. A reader made
	// fresh on each leg would drop anything the previous one had buffered.
	var br *bufio.Reader
	var auth proxyAuthenticator
	var scheme string
	var token []byte
	defer func() {
		if auth != nil {
			auth.Close()
		}
	}()

	for leg := 0; leg <= maxAuthLegs; leg++ {
		if conn == nil {
			c, err := d.DialContext(ctx, "tcp", proxy.Host)
			if err != nil {
				return nil, err
			}
			conn = c
			br = bufio.NewReader(conn)
		}
		if dl, ok := ctx.Deadline(); ok {
			_ = conn.SetDeadline(dl)
		}

		req := &http.Request{
			Method: http.MethodConnect,
			URL:    &url.URL{Opaque: target},
			Host:   target,
			Header: http.Header{},
		}
		if token != nil {
			req.Header.Set("Proxy-Authorization", scheme+" "+base64.StdEncoding.EncodeToString(token))
		}
		if err := req.Write(conn); err != nil {
			conn.Close()
			return nil, err
		}
		res, err := http.ReadResponse(br, req)
		if err != nil {
			conn.Close()
			return nil, err
		}

		if res.StatusCode == http.StatusOK {
			_ = conn.SetDeadline(time.Time{})
			if br.Buffered() > 0 {
				return &bufferedConn{Conn: conn, r: br}, nil
			}
			return conn, nil
		}

		// Drain so the connection is reusable for the next leg. A body past
		// the limit is not read to the end, so that connection is not reused.
		n, _ := io.Copy(io.Discard, io.LimitReader(res.Body, maxDrain+1))
		res.Body.Close()
		drained := n <= maxDrain

		if res.StatusCode != http.StatusProxyAuthRequired {
			conn.Close()
			return nil, fmt.Errorf("proxy answered CONNECT with %s", res.Status)
		}

		offered := res.Header.Values("Proxy-Authenticate")
		if auth == nil {
			scheme = pickScheme(offered)
			if scheme == "" {
				conn.Close()
				return nil, &proxyAuthError{offered: strings.Join(offered, "; "), reason: "no Windows sign-in scheme offered"}
			}
			if newAuth == nil {
				conn.Close()
				return nil, &proxyAuthError{offered: scheme, reason: "Windows sign-in is available only in the Windows build"}
			}
			a, err := newAuth(scheme, proxy.Hostname())
			if err != nil {
				conn.Close()
				return nil, &proxyAuthError{offered: scheme, reason: err.Error()}
			}
			auth = a
			if token, err = auth.Step(nil); err != nil {
				conn.Close()
				return nil, &proxyAuthError{offered: scheme, reason: err.Error()}
			}
		} else {
			challenge := challengeFor(offered, scheme)
			if challenge == nil {
				// The proxy rejected a finished exchange: wrong account or
				// no permission, not a protocol problem.
				conn.Close()
				return nil, &proxyAuthError{offered: scheme, reason: "the proxy rejected this Windows account"}
			}
			if token, err = auth.Step(challenge); err != nil {
				conn.Close()
				return nil, &proxyAuthError{offered: scheme, reason: err.Error()}
			}
		}

		if res.Close || !drained {
			// A fresh connection for the next leg. Kerberos survives that.
			// NTLM does not, and fails on the next leg with a clear error.
			conn.Close()
			conn = nil
			br = nil
		}
	}
	if conn != nil {
		conn.Close()
	}
	return nil, &proxyAuthError{offered: scheme, reason: "sign-in did not finish"}
}

// pickScheme prefers Negotiate (Kerberos, falling back to NTLM inside
// SSPI) over bare NTLM, as Windows clients do.
func pickScheme(offered []string) string {
	has := func(name string) bool {
		for _, h := range offered {
			f := strings.Fields(h)
			if len(f) > 0 && strings.EqualFold(f[0], name) {
				return true
			}
		}
		return false
	}
	switch {
	case has("Negotiate"):
		return "Negotiate"
	case has("NTLM"):
		return "NTLM"
	}
	return ""
}

// challengeFor returns the decoded token after "<scheme> ", or nil when
// the proxy sent the bare scheme name, which means it refused the last
// token.
func challengeFor(offered []string, scheme string) []byte {
	for _, h := range offered {
		f := strings.Fields(h)
		if len(f) == 2 && strings.EqualFold(f[0], scheme) {
			b, err := base64.StdEncoding.DecodeString(f[1])
			if err == nil && len(b) > 0 {
				return b
			}
		}
	}
	return nil
}

// bufferedConn returns bytes the CONNECT reader already pulled off the wire
// before reading the connection itself.
type bufferedConn struct {
	net.Conn
	r *bufio.Reader
}

func (c *bufferedConn) Read(p []byte) (int, error) { return c.r.Read(p) }

// tlsTrust is a test seam only. Production leaves it nil and uses the
// platform verifier; setting RootCAs would replace it.
type tlsTrust struct{ pool *x509.CertPool }

func (t *tlsTrust) config() *tls.Config { return &tls.Config{RootCAs: t.pool} }
