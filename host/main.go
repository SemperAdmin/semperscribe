// SemperScribe local host.
//
// One executable. It serves the SemperScribe static build on loopback and
// forwards /api/* to the GenAI.mil gateway.
//
// WHY THIS SHAPE. api.genai.mil sends no CORS headers and refuses the
// anonymous preflight. Measured on government workstations, two machines,
// two network paths, and both published base URLs. See
// docs/GENAI_MIL_CORS_DEFECT_REPORT.md. A browser page on any other origin
// therefore cannot call it, and no application code changes that.
//
// Serving the page from this same binary makes the API call SAME-ORIGIN.
// Same-origin requests carry no CORS check, generate no preflight, need no
// Access-Control-Allow-Origin, and trigger no Chrome Local Network Access
// prompt. The problem stops existing rather than getting worked around.
//
// Build:
//
//	set DEPLOY_TARGET=cloudgov && npm run build      (produces out/)
//	xcopy /E /I /Y out webroot
//	set GOOS=windows& set GOARCH=amd64& set CGO_ENABLED=0
//	go build -trimpath -ldflags "-s -w" -o SemperScribe.exe
package main

import (
	"context"
	"embed"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"runtime"
	"strings"
	"time"
)

// The SemperScribe static export, compiled into the binary. Build it with
// DEPLOY_TARGET=cloudgov so next.config.ts resolves basePath to the empty
// string and the site is servable from a root.
//
//go:embed all:webroot
var webroot embed.FS

const upstream = "https://api.genai.mil"

// Paths this host is willing to forward. An open forwarder on loopback is
// a hazard, so the allowlist is explicit and short. Extend it deliberately.
var allowedPaths = map[string]string{
	"/api/v1/chat/completions": http.MethodPost,
	"/api/v1/embeddings":       http.MethodPost,
	"/api/v1/models":           http.MethodGet,
}

// Response headers copied from the gateway back to the page. STARK reports
// key expiry, credit and rate-limit state, and the support request ID in
// these. The list is explicit, never a blanket copy: a blanket copy would
// also pass Set-Cookie and any upstream CORS headers, and the absence of
// CORS headers on this host is a security control (see proxyHandler). The
// page is same-origin with this host, so it reads every one of these with
// no Access-Control-Expose-Headers. Needing one would mean the same-origin
// property is broken.
var forwardedResponseHeaders = []string{
	"x-request-id",
	"X-Stark-Key-Expires-At",
	"X-Stark-Key-Expiring-Soon",
	"X-RateLimit-Limit-Credits-Day",
	"X-RateLimit-Remaining-Credits-Day",
	"X-RateLimit-Reset-Credits-Day",
	"X-RateLimit-Credits-Used",
	"X-RateLimit-Limit-Tokens-Minute",
	"X-RateLimit-Remaining-Tokens-Minute",
	"X-RateLimit-Reset-Tokens-Minute",
	"X-RateLimit-Limit-Requests-Minute",
	"X-RateLimit-Remaining-Requests-Minute",
	"X-RateLimit-Reset-Requests-Minute",
	"Retry-After",
}

// sessionOrigin is the origin this process is serving, filled once the
// listener has a port. Every /api request must come from it.
var sessionOrigin string

// hostGuard is the DNS rebinding guard. A page on another site whose name is
// rebound to 127.0.0.1 reaches this port with its own name in Host. Only the
// address this host opened in the browser is served.
func hostGuard(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != strings.TrimPrefix(sessionOrigin, "http://") {
			http.Error(w, "Open this page at "+sessionOrigin+".", http.StatusMisdirectedRequest)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func main() {
	port := flag.Int("port", 0, "loopback port, 0 picks a free one")
	noOpen := flag.Bool("no-open", false, "do not launch a browser")
	proxyFlag := flag.String("proxy", os.Getenv("SEMPERSCRIBE_PROXY"),
		"outbound route: auto (default), quan, pndl, fstr, none, or http://host:port. Also read from SEMPERSCRIBE_PROXY.")
	flag.Parse()

	mode, err := parseProxyMode(*proxyFlag)
	if err != nil {
		log.Fatal(err)
	}
	outbound = newRouter(mode, systemProxy(), platformAuth)

	// Loopback ONLY. Binding 0.0.0.0 would publish a GenAI.mil forwarder to
	// the local network, which is the opposite of the point.
	ln, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", *port))
	if err != nil {
		log.Fatalf("cannot bind loopback: %v", err)
	}
	actual := ln.Addr().(*net.TCPAddr).Port
	sessionOrigin = fmt.Sprintf("http://127.0.0.1:%d", actual)

	sub, err := fs.Sub(webroot, "webroot")
	if err != nil {
		log.Fatalf("embedded webroot unreadable: %v", err)
	}

	mux := http.NewServeMux()
	mux.Handle("/api/", http.HandlerFunc(proxyHandler))
	mux.Handle("/", noStore(http.FileServer(http.FS(sub))))

	srv := &http.Server{
		Handler:           hostGuard(mux),
		ReadHeaderTimeout: 10 * time.Second,
	}

	// GunnyBot derives the proxy URL from the page origin when this host
	// serves the page (proxy-config.ts, defaultLoopbackProxyUrl), so the
	// user no longer copies it from here. It is still printed for a page
	// opened some other way.
	fmt.Println("SemperScribe is running at " + sessionOrigin)
	fmt.Println("GunnyBot detects its proxy automatically when opened from this address.")
	fmt.Println("Proxy URL, if you ever need it by hand: " + sessionOrigin + "/api")
	fmt.Println("Outbound proxy setting: " + mode.String() + ". Start with -proxy quan, pndl, fstr, or none to change it.")
	fmt.Println("Leave this window open. Close it to stop.")

	if !*noOpen {
		openBrowser(sessionOrigin + "/")
	}
	log.Fatal(srv.Serve(ln))
}

// noStore keeps a stale build out of the browser cache across upgrades.
func noStore(h http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		h.ServeHTTP(w, r)
	})
}

// outbound sends every gateway request. It is built in main from the
// -proxy setting. See routes.go for the route order and connect.go for the
// proxy sign-in.
//
// TLS TRUST. On Windows, Go builds and validates chains with
// CertGetCertificateChain, the same Windows API Chrome relies on, so roots
// an organization installs through policy are honored with no extra code
// and no certificate bundle shipped beside the binary. Do NOT set RootCAs:
// an explicit pool REPLACES the platform verifier and breaks every ordinary
// site.
var outbound *router

// The largest request body forwarded. The body is held in memory so the
// request can move to the next route when one cannot be opened. A chat
// request is a few hundred kilobytes at most.
const maxRequestBody = 8 << 20

func writeErr(w http.ResponseWriter, code int, msg string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(map[string]string{"error": msg})
}

// proxyHandler forwards one allowlisted request to the gateway.
//
// DELIBERATELY NO CORS HEADERS. This is a security control, not an
// oversight. Any website the user visits is able to aim a request at
// loopback. Without Access-Control-Allow-Origin, a page on another origin
// fails its preflight and never gets to send the Authorization header, and
// is unable to read a response even where one came back. The SemperScribe
// page is served by this same process, so it is same-origin and needs
// nothing. Adding CORS here to "make it work" would open the forwarder to
// the whole web.
func proxyHandler(w http.ResponseWriter, r *http.Request) {
	// Second lock. Origin is set by the browser and is not forgeable by
	// page script. Same-origin fetches often omit it, so absent is allowed
	// and a foreign value is not.
	if o := r.Header.Get("Origin"); o != "" && o != sessionOrigin {
		writeErr(w, http.StatusForbidden, "This endpoint serves the local SemperScribe page only.")
		return
	}
	// Reject a cross-site navigation or form post outright.
	if s := r.Header.Get("Sec-Fetch-Site"); s != "" && s != "same-origin" && s != "none" {
		writeErr(w, http.StatusForbidden, "Cross-site request refused.")
		return
	}

	want, ok := allowedPaths[r.URL.Path]
	if !ok {
		writeErr(w, http.StatusNotFound, "Path "+r.URL.Path+" is not forwarded by this host.")
		return
	}
	if r.Method != want {
		writeErr(w, http.StatusMethodNotAllowed, "Use "+want+" on this path.")
		return
	}

	auth := r.Header.Get("Authorization")
	if auth == "" {
		writeErr(w, http.StatusUnauthorized, "No API key was sent. Save your GenAI.mil key in GunnyBot settings.")
		return
	}

	target := upstream + strings.TrimPrefix(r.URL.Path, "/api")
	if r.URL.RawQuery != "" {
		target += "?" + r.URL.RawQuery
	}

	ctx, cancel := context.WithTimeout(r.Context(), 115*time.Second)
	defer cancel()

	// The body is held in memory, never on disk, and never logged.
	var body []byte
	if r.Body != nil {
		b, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxRequestBody))
		if err != nil {
			writeErr(w, http.StatusRequestEntityTooLarge, "The request is larger than this host forwards.")
			return
		}
		body = b
	}
	// Forward only what the gateway needs. The key passes through and is
	// never stored, never written to disk, and never printed.
	header := http.Header{}
	header.Set("Authorization", auth)
	if ct := r.Header.Get("Content-Type"); ct != "" {
		header.Set("Content-Type", ct)
	}
	header.Set("Accept", "application/json")

	res, err := outbound.do(ctx, r.Method, target, body, header)
	if err != nil {
		writeErr(w, http.StatusBadGateway, explainDialFailure(err))
		return
	}
	defer res.Body.Close()

	// Copied before any branch below, so a 401 or 503 the host rewrites
	// still carries the expiry headers and the request ID.
	copyForwardedHeaders(w.Header(), res.Header)

	// A 401 carries the gateway's own reason, and for a locked key the
	// link that unlocks it. See explain401.
	if res.StatusCode == http.StatusUnauthorized {
		body, _ := io.ReadAll(io.LimitReader(res.Body, 64<<10))
		writeErr(w, http.StatusUnauthorized, withRequestID(explain401(body), res))
		return
	}

	// The fence. Measured 2026-09-20 from a commercial network: the gateway
	// answers with HTTP 503 and an HTML page reading "You have reached this
	// page because you are not authorized to visit GenAI.mil from outside of
	// DoW networks." Passing that HTML into a JSON client produces a parse
	// error and a useless message, so name the real cause instead.
	if res.StatusCode == http.StatusServiceUnavailable &&
		strings.Contains(res.Header.Get("Content-Type"), "text/html") {
		writeErr(w, http.StatusServiceUnavailable, withRequestID(
			"GenAI.mil returned its block page. This workstation is not on a government network right now. "+
				"Connect to the government network and retry. GenAI.mil is fenced and refuses everything outside it, "+
				"which is also why no cloud-hosted backend reaches it.",
			res))
		return
	}

	if ct := res.Header.Get("Content-Type"); ct != "" {
		w.Header().Set("Content-Type", ct)
	}
	w.WriteHeader(res.StatusCode)
	_, _ = io.Copy(w, res.Body)
}

// explain401 turns the gateway's 401 body into a message naming the fix.
//
// STARK keys LOCK and need a CAC unlock, as well as expiring. Measured on
// an MCEN workstation 2026-11-29, a locked key returned:
//
//	{"error":{"type":"unauthorized","message":"API key locked - visit the
//	 unlock URL to re-enable your key","param":null,"code":null,
//	 "unlock_url":"https://genai.mil/stark/user-ui/unlock/<uuid>"}}
//
// An earlier version of this host dropped that body and said only that
// keys expire, which hid the one link the user needed. The unlock URL is
// passed on only when it points at https://genai.mil/stark/, so a tampered
// body cannot put another link in front of the user.
func explain401(body []byte) string {
	var parsed struct {
		Error struct {
			Message   string `json:"message"`
			UnlockURL string `json:"unlock_url"`
		} `json:"error"`
	}
	_ = json.Unmarshal(body, &parsed)
	msg := cleanText(parsed.Error.Message, 300)
	if u := trustedUnlockURL(parsed.Error.UnlockURL); u != "" {
		reason := "GenAI.mil locked this key"
		if msg != "" {
			reason += " (" + msg + ")"
		}
		return reason + ". Open this link, sign in with your CAC to unlock the key, then retry: " + u
	}
	if msg != "" {
		return "GenAI.mil refused the key with 401: " + msg + ". Check, unlock or reissue the key at " +
			"https://genai.mil/stark/user-ui, then save it again in GunnyBot settings and retry."
	}
	return "GenAI.mil refused the key with 401. STARK keys expire and can be locked. Check, unlock or " +
		"reissue the key at https://genai.mil/stark/user-ui, then save it again in GunnyBot settings and retry."
}

func trustedUnlockURL(raw string) string {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || u.Scheme != "https" || u.Host != "genai.mil" ||
		!strings.HasPrefix(u.Path, "/stark/") || u.User != nil || u.Fragment != "" {
		return ""
	}
	return u.String()
}

// cleanText drops control characters and caps the length of text taken
// from a response body before it is shown to the user.
func cleanText(s string, max int) string {
	s = strings.Map(func(r rune) rune {
		if r < 0x20 || r == 0x7f {
			return -1
		}
		return r
	}, strings.TrimSpace(s))
	// Cut on characters, not bytes, so a multibyte character is never split.
	if r := []rune(s); len(r) > max {
		s = string(r[:max]) + "..."
	}
	return s
}

// copyForwardedHeaders copies the allowlisted gateway headers, and only
// those, onto the response to the page.
func copyForwardedHeaders(dst, src http.Header) {
	for _, name := range forwardedResponseHeaders {
		if v := src.Get(name); v != "" {
			dst.Set(name, v)
		}
	}
}

// withRequestID appends the gateway's x-request-id to a host-written error
// where the gateway supplied one. STARK asks for that ID on support
// tickets, and a rewritten error body would otherwise lose it.
func withRequestID(msg string, res *http.Response) string {
	if id := res.Header.Get("x-request-id"); id != "" {
		return msg + " Request ID " + id + ", quote it on a STARK support ticket."
	}
	return msg
}

// explainDialFailure turns a transport error into something a Marine is
// able to act on. A bare "Post: dial tcp: i/o timeout" tells nobody
// anything, which is the same failure of legibility that made the browser
// CORS abort so expensive to diagnose.
func explainDialFailure(err error) string {
	var pa *proxyAuthError
	if errors.As(err, &pa) {
		return "The site proxy asked for a Windows sign-in and refused it (" + pa.reason + "). " +
			"Confirm you are logged on with your network account, or start SemperScribe with -proxy set to " +
			"another site (quan, pndl, fstr) or to none."
	}
	prefix := ""
	var ar *allRoutesError
	if errors.As(err, &ar) {
		prefix = "No route reached api.genai.mil (tried " + strings.Join(ar.tried, ", ") + "). Last failure: "
	}
	return prefix + explainTransport(err)
}

func explainTransport(err error) string {
	var ne net.Error
	if errors.As(err, &ne) && ne.Timeout() {
		return "No answer from api.genai.mil within the timeout. Confirm you are on the government network, " +
			"then check the proxy settings this workstation uses."
	}
	s := err.Error()
	switch {
	case strings.Contains(s, "certificate"):
		return "TLS trust failure reaching api.genai.mil. The workstation's certificate store is missing a root " +
			"this connection needs. Report this, it is a machine configuration problem rather than an app problem."
	case strings.Contains(s, "no such host"):
		return "api.genai.mil did not resolve. Confirm you are on the government network."
	case strings.Contains(s, "proxyconnect"), strings.Contains(s, "Forbidden"):
		return "The site proxy refused the connection to api.genai.mil. This host is fenced to government networks."
	}
	return "Could not reach api.genai.mil: " + s
}

func openBrowser(raw string) {
	u, err := url.Parse(raw)
	if err != nil || u.Hostname() != "127.0.0.1" {
		return
	}
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		cmd = exec.Command("rundll32", "url.dll,FileProtocolHandler", raw)
	case "darwin":
		cmd = exec.Command("open", raw)
	default:
		cmd = exec.Command("xdg-open", raw)
	}
	_ = cmd.Start()
}
