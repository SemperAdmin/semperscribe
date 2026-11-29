package main

// Outbound routing to the GenAI.mil gateway.
//
// WHY THIS EXISTS. A Marine Corps Enterprise Network (MCEN) workstation
// reaches outside services through a site proxy that wants the user's
// Windows sign-in. Go's http.Transport speaks neither Kerberos nor NTLM to a
// proxy, and many MCEN machines leave the Windows proxy setting off, so the
// original host either connected direct or got HTTP 407 and stopped.
//
// The method follows the SIX client (installed 1.4.82, src/core/rawHttp.ts,
// as read from a workstation on 2026-11-29): the three MCEN site proxies,
// QUAN by default, Windows credentials, and a direct fallback for genai.mil.
// The host re-implements that method. No SIX code is copied.
//
// PORT ORDER, MEASURED on an MCEN workstation 2026-11-29 with curl.exe,
// GET https://api.genai.mil/v1/models with no key (401 means the gateway
// answered), one run each:
//
//	quanproxy:8080, no sign-in      401 in 0.66 s
//	quanproxy:8080, Negotiate       401 in 0.70 s
//	direct                          401 in 5.5 s
//	quanproxy:8443, Negotiate       401 in 9.4 s
//
// So :8080 goes first on every site, and it needed no sign-in for this
// host. The same workstation's PAC script (MCEN proxy.pac, modified
// 2026-06-25) sends HTTPS to the :8443 chain, quan, pndl, fstr, then
// DIRECT. That is the slow port, which is why auto does not simply follow
// the PAC. SIX's GenAI.mil key setup also uses :8080.

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"log"
	"net"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"
)

// MCEN site proxies, from the SIX client. The site names are SIX's own.
var mcenSites = map[string]string{
	"quan": "quanproxy.mcdsus.mcds.usmc.mil",
	"pndl": "pndlproxy.mcdsus.mcds.usmc.mil",
	"fstr": "fstrproxy.mcdsus.mcds.usmc.mil",
}

// Tried in this order on a site proxy. See PORT ORDER above.
var mcenPorts = []string{"8080", "8443"}

const (
	// How long a route that failed to connect is skipped.
	deadFor = 5 * time.Minute
	// Bound on opening one route: TCP connect plus the proxy CONNECT and
	// sign-in exchange. Keeps a dead route from eating the whole request.
	connectTimeout = 15 * time.Second
)

// route is one way out: through a proxy, or direct when proxy is nil.
type route struct {
	name  string
	proxy *url.URL
}

// proxyMode is the -proxy setting, parsed.
type proxyMode struct {
	kind   string // "auto", "site", "custom", "none"
	site   string // for "site": quan, pndl, fstr
	custom *url.URL
}

// parseProxyMode reads the -proxy flag or SEMPERSCRIBE_PROXY. The names
// match SIX's proxySite values so one instruction covers both tools.
func parseProxyMode(s string) (proxyMode, error) {
	v := strings.ToLower(strings.TrimSpace(s))
	switch {
	case v == "" || v == "auto":
		return proxyMode{kind: "auto"}, nil
	case v == "none" || v == "direct":
		return proxyMode{kind: "none"}, nil
	case mcenSites[v] != "":
		return proxyMode{kind: "site", site: v}, nil
	}
	u, err := url.Parse(strings.TrimSpace(s))
	if err != nil || u.Scheme != "http" || u.Hostname() == "" || u.Port() == "" {
		return proxyMode{}, fmt.Errorf("proxy setting %q is not auto, quan, pndl, fstr, none, or http://host:port", s)
	}
	return proxyMode{kind: "custom", custom: &url.URL{Scheme: "http", Host: u.Host}}, nil
}

func (m proxyMode) String() string {
	switch m.kind {
	case "site":
		return strings.ToUpper(m.site)
	case "custom":
		return m.custom.Host
	}
	return m.kind
}

func siteRoutes(site string) []route {
	host := mcenSites[site]
	out := make([]route, 0, len(mcenPorts))
	for _, p := range mcenPorts {
		out = append(out, route{
			name:  strings.SplitN(host, ".", 2)[0] + ":" + p,
			proxy: &url.URL{Scheme: "http", Host: net.JoinHostPort(host, p)},
		})
	}
	return out
}

var directRoute = route{name: "direct"}

// The MCEN PAC's own fallback order.
var siteOrder = []string{"quan", "pndl", "fstr"}

// siteOf names the MCEN site whose proxy host this is, or "".
func siteOf(host string) string {
	h := strings.ToLower(strings.TrimSuffix(host, "."))
	for site, name := range mcenSites {
		if h == name {
			return site
		}
	}
	return ""
}

// planRoutes lists the routes to try for one request, in order.
//
// auto follows the site the Windows setting or PAC script names, on the
// faster port. When the PAC names an MCEN site proxy, that site's :8080
// and :8443 come first, then the PAC's own entry if it names another port,
// then the other sites on :8080, as the PAC's fallback chain does. A PAC
// naming a non-MCEN proxy keeps that proxy first, then QUAN. With no
// system proxy, QUAN leads. Off MCEN the site names do not resolve, fail
// fast, and are skipped for deadFor.
//
// Every mode ends in direct except none, which is only direct. SIX lets
// genai.mil fall back to direct even with a proxy set, and so does this.
func planRoutes(m proxyMode, target *url.URL, system func(*http.Request) (*url.URL, error)) []route {
	var out []route
	switch m.kind {
	case "none":
		return []route{directRoute}
	case "custom":
		out = append(out, route{name: m.custom.Host, proxy: m.custom})
	case "site":
		out = append(out, siteRoutes(m.site)...)
	default:
		lead := "quan"
		var pac *route
		if system != nil {
			if p, err := system(&http.Request{URL: target}); err == nil && p != nil && p.Host != "" {
				pac = &route{name: "system proxy " + p.Host, proxy: &url.URL{Scheme: "http", Host: p.Host}}
			}
		}
		if pac != nil {
			if site := siteOf(pac.proxy.Hostname()); site != "" {
				lead = site
				out = append(out, siteRoutes(site)...)
				out = append(out, *pac)
			} else {
				out = append(out, *pac)
				out = append(out, siteRoutes("quan")...)
			}
		} else {
			out = append(out, siteRoutes("quan")...)
		}
		for _, s := range siteOrder {
			if s != lead {
				out = append(out, siteRoutes(s)[0])
			}
		}
	}
	out = append(out, directRoute)
	// A PAC script naming QUAN itself would list it twice.
	seen := map[string]bool{}
	uniq := make([]route, 0, len(out))
	for _, r := range out {
		key := "direct"
		if r.proxy != nil {
			key = strings.ToLower(r.proxy.Host)
		}
		if !seen[key] {
			seen[key] = true
			uniq = append(uniq, r)
		}
	}
	return uniq
}

// router holds the per-route clients and remembers which routes are dead.
type router struct {
	mode    proxyMode
	system  func(*http.Request) (*url.URL, error)
	newAuth authFactory
	now     func() time.Time
	// Test seam: lets a test trust its own TLS server. Nil in production,
	// where the platform verifier is used (see the TLS TRUST note in main.go).
	tlsTrust *tlsTrust

	mu      sync.Mutex
	dead    map[string]time.Time
	clients map[string]*http.Client
	lastOK  string
}

func newRouter(m proxyMode, system func(*http.Request) (*url.URL, error), newAuth authFactory) *router {
	return &router{
		mode:    m,
		system:  system,
		newAuth: newAuth,
		now:     time.Now,
		dead:    map[string]time.Time{},
		clients: map[string]*http.Client{},
	}
}

func (rt *router) clientFor(r route) *http.Client {
	rt.mu.Lock()
	defer rt.mu.Unlock()
	if c, ok := rt.clients[r.name]; ok {
		return c
	}
	tr := &http.Transport{
		// Proxy stays nil: the dialer below opens the tunnel itself, so it
		// can answer the proxy's sign-in challenge on the same connection.
		DialContext:         rt.dialer(r),
		MaxIdleConns:        10,
		IdleConnTimeout:     90 * time.Second,
		TLSHandshakeTimeout: 20 * time.Second,
		ForceAttemptHTTP2:   true,
	}
	if rt.tlsTrust != nil {
		tr.TLSClientConfig = rt.tlsTrust.config()
	}
	c := &http.Client{Timeout: 120 * time.Second, Transport: tr}
	rt.clients[r.name] = c
	return c
}

func (rt *router) dialer(r route) func(context.Context, string, string) (net.Conn, error) {
	if r.proxy == nil {
		d := &net.Dialer{Timeout: connectTimeout, KeepAlive: 30 * time.Second}
		return func(ctx context.Context, network, addr string) (net.Conn, error) {
			c, err := d.DialContext(ctx, network, addr)
			if err != nil {
				return nil, &dialError{route: r.name, err: err}
			}
			return c, nil
		}
	}
	proxy := r.proxy
	return func(ctx context.Context, _ string, addr string) (net.Conn, error) {
		cctx, cancel := context.WithTimeout(ctx, connectTimeout)
		defer cancel()
		c, err := dialViaProxy(cctx, proxy, addr, rt.newAuth)
		if err != nil {
			return nil, &dialError{route: r.name, err: err}
		}
		return c, nil
	}
}

func (rt *router) isDead(name string) bool {
	rt.mu.Lock()
	defer rt.mu.Unlock()
	until, ok := rt.dead[name]
	return ok && rt.now().Before(until)
}

func (rt *router) markDead(name string) {
	rt.mu.Lock()
	rt.dead[name] = rt.now().Add(deadFor)
	rt.mu.Unlock()
}

func (rt *router) markOK(name string) {
	rt.mu.Lock()
	delete(rt.dead, name)
	changed := rt.lastOK != name
	rt.lastOK = name
	rt.mu.Unlock()
	if changed {
		log.Printf("GenAI.mil reached via %s (proxy setting %s)", name, rt.mode)
	}
}

// ordered puts live routes first and dead ones after, so a route whose
// cooldown has not expired is still tried as a last resort rather than the
// request failing outright.
func (rt *router) ordered(routes []route) []route {
	live := make([]route, 0, len(routes))
	var dead []route
	for _, r := range routes {
		if rt.isDead(r.name) {
			dead = append(dead, r)
		} else {
			live = append(live, r)
		}
	}
	return append(live, dead...)
}

// do sends one request, moving to the next route ONLY when a route could
// not be opened. Once a connection is open the request may have reached the
// gateway, and a chat completion bills credits, so it is never replayed.
func (rt *router) do(ctx context.Context, method, target string, body []byte, header http.Header) (*http.Response, error) {
	u, err := url.Parse(target)
	if err != nil {
		return nil, err
	}
	routes := rt.ordered(planRoutes(rt.mode, u, rt.system))
	var tried []string
	var lastErr error
	for _, r := range routes {
		req, err := http.NewRequestWithContext(ctx, method, target, bytes.NewReader(body))
		if err != nil {
			return nil, err
		}
		req.Header = header.Clone()
		res, err := rt.clientFor(r).Do(req)
		if err == nil {
			rt.markOK(r.name)
			return res, nil
		}
		var de *dialError
		if !errors.As(err, &de) || ctx.Err() != nil {
			return nil, err
		}
		log.Printf("route %s unavailable: %v", r.name, de.err)
		rt.markDead(r.name)
		tried = append(tried, r.name)
		lastErr = err
	}
	return nil, &allRoutesError{tried: tried, last: lastErr}
}

// dialError marks a failure to OPEN a route, the only failure that is
// safe to retry on another route.
type dialError struct {
	route string
	err   error
}

func (e *dialError) Error() string { return e.route + ": " + e.err.Error() }
func (e *dialError) Unwrap() error { return e.err }

type allRoutesError struct {
	tried []string
	last  error
}

func (e *allRoutesError) Error() string {
	return "no route reached api.genai.mil (tried " + strings.Join(e.tried, ", ") + "): " + e.last.Error()
}
func (e *allRoutesError) Unwrap() error { return e.last }
