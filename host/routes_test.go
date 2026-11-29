package main

import (
	"bufio"
	"context"
	"crypto/x509"
	"encoding/base64"
	"errors"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

// fakeProxy is an HTTP CONNECT proxy. legs scripts the sign-in: legs[i] is
// the Proxy-Authenticate header returned for the i-th CONNECT on one
// connection, and "" means accept with 200 and tunnel.
type fakeProxy struct {
	ln       net.Listener
	legs     []string
	accepts  atomic.Int32
	mu       sync.Mutex
	authSeen []string
	refuse   atomic.Bool  // close every connection without answering
	forbid   atomic.Bool  // answer CONNECT with 403
	body407  int          // bytes of body on each 407
	step     atomic.Int32 // sign-in step, counted across connections
}

func newFakeProxy(t *testing.T, legs ...string) *fakeProxy {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	p := &fakeProxy{ln: ln, legs: legs}
	go p.serve()
	t.Cleanup(func() { ln.Close() })
	return p
}

func (p *fakeProxy) url() *url.URL { return &url.URL{Scheme: "http", Host: p.ln.Addr().String()} }

func (p *fakeProxy) serve() {
	for {
		c, err := p.ln.Accept()
		if err != nil {
			return
		}
		p.accepts.Add(1)
		go p.handle(c)
	}
}

func (p *fakeProxy) handle(c net.Conn) {
	if p.refuse.Load() {
		c.Close()
		return
	}
	br := bufio.NewReader(c)
	for {
		req, err := http.ReadRequest(br)
		if err != nil {
			c.Close()
			return
		}
		p.mu.Lock()
		p.authSeen = append(p.authSeen, req.Header.Get("Proxy-Authorization"))
		p.mu.Unlock()
		if leg := int(p.step.Add(1)) - 1; leg < len(p.legs) && p.legs[leg] != "" {
			io.WriteString(c, "HTTP/1.1 407 Proxy Authentication Required\r\nProxy-Authenticate: "+p.legs[leg]+
				"\r\nContent-Length: "+strconv.Itoa(p.body407)+"\r\n\r\n"+strings.Repeat("x", p.body407))
			continue
		}
		if p.forbid.Load() {
			io.WriteString(c, "HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n")
			c.Close()
			return
		}
		up, err := net.Dial("tcp", req.Host)
		if err != nil {
			c.Close()
			return
		}
		io.WriteString(c, "HTTP/1.1 200 Connection established\r\n\r\n")
		go func() { io.Copy(up, br); up.Close() }()
		io.Copy(c, up)
		c.Close()
		return
	}
}

// scriptAuth is a fake SSPI exchange: Step(nil) returns first, and a
// challenge equal to want returns second.
type scriptAuth struct {
	first, want, second string
	closed              *bool
}

func (a *scriptAuth) Step(ch []byte) ([]byte, error) {
	if ch == nil {
		return []byte(a.first), nil
	}
	if string(ch) != a.want {
		return nil, errors.New("unexpected challenge " + string(ch))
	}
	return []byte(a.second), nil
}
func (a *scriptAuth) Close() { *a.closed = true }

func b64(s string) string { return base64.StdEncoding.EncodeToString([]byte(s)) }

// echoServer answers each TCP connection by echoing one line.
func echoServer(t *testing.T) string {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { ln.Close() })
	go func() {
		for {
			c, err := ln.Accept()
			if err != nil {
				return
			}
			go func() {
				line, _ := bufio.NewReader(c).ReadString('\n')
				io.WriteString(c, "echo:"+line)
				c.Close()
			}()
		}
	}()
	return ln.Addr().String()
}

func roundTrip(t *testing.T, c net.Conn) string {
	t.Helper()
	defer c.Close()
	io.WriteString(c, "hi\n")
	out, _ := io.ReadAll(c)
	return string(out)
}

func ctx5(t *testing.T) context.Context {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	t.Cleanup(cancel)
	return ctx
}

func TestDialViaProxyWithoutSignIn(t *testing.T) {
	p := newFakeProxy(t)
	c, err := dialViaProxy(ctx5(t), p.url(), echoServer(t), nil)
	if err != nil {
		t.Fatal(err)
	}
	if got := roundTrip(t, c); got != "echo:hi\n" {
		t.Fatalf("tunnel carried %q", got)
	}
}

// NTLM shape: offer, challenge, accept, all on one connection.
func TestDialViaProxyThreeLegSignIn(t *testing.T) {
	p := newFakeProxy(t, "NTLM", "NTLM "+b64("chal"))
	closed := false
	var gotScheme, gotHost string
	factory := func(scheme, host string) (proxyAuthenticator, error) {
		gotScheme, gotHost = scheme, host
		return &scriptAuth{first: "tok1", want: "chal", second: "tok2", closed: &closed}, nil
	}
	c, err := dialViaProxy(ctx5(t), p.url(), echoServer(t), factory)
	if err != nil {
		t.Fatal(err)
	}
	if got := roundTrip(t, c); got != "echo:hi\n" {
		t.Fatalf("tunnel carried %q", got)
	}
	if gotScheme != "NTLM" || gotHost != "127.0.0.1" {
		t.Errorf("factory got %q %q", gotScheme, gotHost)
	}
	if !closed {
		t.Error("authenticator not released")
	}
	want := []string{"", "NTLM " + b64("tok1"), "NTLM " + b64("tok2")}
	p.mu.Lock()
	seen := append([]string(nil), p.authSeen...)
	p.mu.Unlock()
	if strings.Join(seen, "|") != strings.Join(want, "|") {
		t.Errorf("proxy saw %q, want %q", seen, want)
	}
	if n := p.accepts.Load(); n != 1 {
		t.Errorf("sign-in used %d connections, NTLM needs exactly 1", n)
	}
}

// A 407 page with a body is read through on the same connection, and the
// next leg parses cleanly. Kerberos (Negotiate) shape, two legs.
func TestDialViaProxySignInWith407Body(t *testing.T) {
	p := newFakeProxy(t, "Negotiate")
	p.body407 = 3000
	closed := false
	factory := func(string, string) (proxyAuthenticator, error) {
		return &scriptAuth{first: "tok1", closed: &closed}, nil
	}
	c, err := dialViaProxy(ctx5(t), p.url(), echoServer(t), factory)
	if err != nil {
		t.Fatal(err)
	}
	if got := roundTrip(t, c); got != "echo:hi\n" {
		t.Fatalf("tunnel carried %q", got)
	}
	if n := p.accepts.Load(); n != 1 {
		t.Errorf("used %d connections, want 1", n)
	}
}

// A 407 body past the drain limit is not left half-read on a reused
// connection: the next leg opens a new one.
func TestDialViaProxyOversized407Redials(t *testing.T) {
	p := newFakeProxy(t, "Negotiate")
	p.body407 = maxDrain + 5000
	closed := false
	factory := func(string, string) (proxyAuthenticator, error) {
		return &scriptAuth{first: "tok1", closed: &closed}, nil
	}
	c, err := dialViaProxy(ctx5(t), p.url(), echoServer(t), factory)
	if err != nil {
		t.Fatal(err)
	}
	if got := roundTrip(t, c); got != "echo:hi\n" {
		t.Fatalf("tunnel carried %q", got)
	}
	if n := p.accepts.Load(); n != 2 {
		t.Errorf("used %d connections, want 2", n)
	}
}

func TestPickSchemePrefersNegotiate(t *testing.T) {
	if s := pickScheme([]string{"NTLM", "Negotiate", "Basic realm=x"}); s != "Negotiate" {
		t.Fatalf("got %q", s)
	}
	if s := pickScheme([]string{"Basic realm=x"}); s != "" {
		t.Fatalf("Basic must not be answered with Windows credentials, got %q", s)
	}
}

func TestDialViaProxyRejectedAccount(t *testing.T) {
	// Negotiate offered, token sent, proxy answers with the bare scheme.
	p := newFakeProxy(t, "Negotiate", "Negotiate")
	closed := false
	factory := func(string, string) (proxyAuthenticator, error) {
		return &scriptAuth{first: "tok1", closed: &closed}, nil
	}
	_, err := dialViaProxy(ctx5(t), p.url(), echoServer(t), factory)
	var pa *proxyAuthError
	if !errors.As(err, &pa) || !strings.Contains(pa.reason, "rejected") {
		t.Fatalf("got %v", err)
	}
}

func TestDialViaProxyNoPlatformSignIn(t *testing.T) {
	p := newFakeProxy(t, "Negotiate")
	_, err := dialViaProxy(ctx5(t), p.url(), echoServer(t), nil)
	var pa *proxyAuthError
	if !errors.As(err, &pa) {
		t.Fatalf("got %v", err)
	}
}

func TestDialViaProxyForbidden(t *testing.T) {
	p := newFakeProxy(t)
	p.forbid.Store(true)
	_, err := dialViaProxy(ctx5(t), p.url(), echoServer(t), nil)
	if err == nil || !strings.Contains(err.Error(), "403") {
		t.Fatalf("got %v", err)
	}
	var pa *proxyAuthError
	if errors.As(err, &pa) {
		t.Fatal("a 403 is a refusal, not a sign-in failure")
	}
}

func TestParseProxyMode(t *testing.T) {
	cases := map[string]string{
		"":                     "auto",
		"AUTO":                 "auto",
		"quan":                 "QUAN",
		"PNDL":                 "PNDL",
		"fstr":                 "FSTR",
		"none":                 "none",
		"direct":               "none",
		"http://10.1.2.3:8080": "10.1.2.3:8080",
	}
	for in, want := range cases {
		m, err := parseProxyMode(in)
		if err != nil || m.String() != want {
			t.Errorf("%q: got %v %v, want %s", in, m, err, want)
		}
	}
	for _, bad := range []string{"quantico", "https://x:1", "http://nohost", "ftp://x:1"} {
		if _, err := parseProxyMode(bad); err == nil {
			t.Errorf("%q accepted", bad)
		}
	}
}

func names(rs []route) string {
	var out []string
	for _, r := range rs {
		out = append(out, r.name)
	}
	return strings.Join(out, ",")
}

func TestPlanRoutes(t *testing.T) {
	target, _ := url.Parse("https://api.genai.mil/v1/chat/completions")
	sys := func(host string) func(*http.Request) (*url.URL, error) {
		return func(*http.Request) (*url.URL, error) {
			if host == "" {
				return nil, nil
			}
			return &url.URL{Scheme: "http", Host: host}, nil
		}
	}
	mode := func(s string) proxyMode { m, _ := parseProxyMode(s); return m }

	cases := []struct {
		mode string
		sys  string
		want string
	}{
		{"auto", "", "quanproxy:8080,quanproxy:8443,pndlproxy:8080,fstrproxy:8080,direct"},
		{"auto", "pac.example:3128", "system proxy pac.example:3128,quanproxy:8080,quanproxy:8443,pndlproxy:8080,fstrproxy:8080,direct"},
		// The MCEN PAC sends HTTPS to quan :8443, measured at 9.4 s against
		// 0.66 s on :8080. The same site's :8080 goes first, and :8443 is
		// not tried twice.
		{"auto", "quanproxy.mcdsus.mcds.usmc.mil:8443", "quanproxy:8080,quanproxy:8443,pndlproxy:8080,fstrproxy:8080,direct"},
		// A Pendleton workstation stays on its own site first.
		{"auto", "PNDLPROXY.mcdsus.mcds.usmc.mil:8443", "pndlproxy:8080,pndlproxy:8443,quanproxy:8080,fstrproxy:8080,direct"},
		// A site proxy on a port outside the known pair is kept, after them.
		{"auto", "fstrproxy.mcdsus.mcds.usmc.mil:3128", "fstrproxy:8080,fstrproxy:8443,system proxy fstrproxy.mcdsus.mcds.usmc.mil:3128,quanproxy:8080,pndlproxy:8080,direct"},
		{"pndl", "pac.example:3128", "pndlproxy:8080,pndlproxy:8443,direct"},
		{"none", "pac.example:3128", "direct"},
		{"http://10.1.2.3:8080", "", "10.1.2.3:8080,direct"},
	}
	for _, c := range cases {
		if got := names(planRoutes(mode(c.mode), target, sys(c.sys))); got != c.want {
			t.Errorf("%s/%s: got %s, want %s", c.mode, c.sys, got, c.want)
		}
	}
}

// tlsBackend is the stand-in gateway. hits counts requests that reached it.
func tlsBackend(t *testing.T, h http.HandlerFunc) (*httptest.Server, *tlsTrust) {
	t.Helper()
	srv := httptest.NewTLSServer(h)
	t.Cleanup(srv.Close)
	pool := x509.NewCertPool()
	pool.AddCert(srv.Certificate())
	return srv, &tlsTrust{pool: pool}
}

func TestRouterFailsOverAndRemembersDeadRoutes(t *testing.T) {
	var hits atomic.Int32
	srv, trust := tlsBackend(t, func(w http.ResponseWriter, r *http.Request) {
		hits.Add(1)
		io.WriteString(w, "ok")
	})
	dead := newFakeProxy(t)
	dead.refuse.Store(true)

	m, _ := parseProxyMode(dead.url().String())
	rt := newRouter(m, nil, nil)
	rt.tlsTrust = trust
	now := time.Now()
	rt.now = func() time.Time { return now }

	send := func() {
		t.Helper()
		res, err := rt.do(ctx5(t), http.MethodPost, srv.URL+"/v1/chat/completions", []byte(`{"x":1}`), http.Header{})
		if err != nil {
			t.Fatal(err)
		}
		res.Body.Close()
	}

	send()
	if dead.accepts.Load() != 1 || hits.Load() != 1 {
		t.Fatalf("first send: proxy accepts %d, backend hits %d", dead.accepts.Load(), hits.Load())
	}
	send()
	if dead.accepts.Load() != 1 {
		t.Fatalf("dead route retried inside its cooldown")
	}
	now = now.Add(deadFor + time.Second)
	send()
	if dead.accepts.Load() != 2 {
		t.Fatalf("dead route not retried after its cooldown")
	}
	if hits.Load() != 3 {
		t.Fatalf("backend hits %d, want 3", hits.Load())
	}
}

// A request that reached the gateway is never sent on a second route, even
// when the connection then fails: a chat completion bills credits.
func TestRouterNeverReplaysADeliveredRequest(t *testing.T) {
	var hits atomic.Int32
	srv, trust := tlsBackend(t, func(w http.ResponseWriter, r *http.Request) {
		hits.Add(1)
		hj, ok := w.(http.Hijacker)
		if !ok {
			t.Error("no hijacker")
			return
		}
		c, _, _ := hj.Hijack()
		c.Close()
	})
	srv.EnableHTTP2 = false
	tunnel := newFakeProxy(t)

	m, _ := parseProxyMode(tunnel.url().String())
	rt := newRouter(m, nil, nil)
	rt.tlsTrust = trust
	_, err := rt.do(ctx5(t), http.MethodPost, srv.URL+"/v1/chat/completions", []byte(`{}`), http.Header{})
	if err == nil {
		t.Fatal("expected an error")
	}
	var de *dialError
	if errors.As(err, &de) {
		t.Fatalf("a delivered request was classed as a dial failure: %v", err)
	}
	if n := hits.Load(); n != 1 {
		t.Fatalf("gateway received the request %d times", n)
	}
}

func TestRouterReportsEveryRouteTried(t *testing.T) {
	a := newFakeProxy(t)
	a.refuse.Store(true)
	m, _ := parseProxyMode(a.url().String())
	rt := newRouter(m, nil, nil)
	// Direct to a closed port fails too.
	ln, _ := net.Listen("tcp", "127.0.0.1:0")
	addr := ln.Addr().String()
	ln.Close()
	_, err := rt.do(ctx5(t), http.MethodPost, "https://"+addr+"/v1/chat/completions", nil, http.Header{})
	var ar *allRoutesError
	if !errors.As(err, &ar) || len(ar.tried) != 2 {
		t.Fatalf("got %v", err)
	}
	msg := explainDialFailure(err)
	if !strings.Contains(msg, a.url().Host) || !strings.Contains(msg, "direct") {
		t.Fatalf("message does not name the routes: %s", msg)
	}
}
