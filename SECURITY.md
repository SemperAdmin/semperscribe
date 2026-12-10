# Security Policy

## Status

SemperScribe is a non-official Proof of Concept (PoC) maintained on a personal basis. It is not official USMC software and carries no Authority to Operate. The repository is governed by the compliance posture documented in `docs/COMPLIANCE_REMEDIATION_PLAN.md`.

## Supported Versions

Only the latest commit on the `main` branch is supported. Older commits, tags, and branches are unsupported.

| Branch | Supported |
|--------|-----------|
| `main` (HEAD) | Yes |
| All other refs | No |

## Reporting a Vulnerability

Use GitHub's private vulnerability reporting workflow. Do not file public issues or pull requests for vulnerabilities.

1. Go to the repository Security tab at https://github.com/SemperAdmin/semperscribe/security
2. Click "Report a vulnerability"
3. Describe the issue, reproduction steps, affected commit SHA, and any proof-of-concept code

GitHub keeps the report private and only visible to the maintainer until disclosed.

## Response Expectations

This is a personal-time project. No formal Service Level Agreement applies. Reports are reviewed on a best-effort basis. For critical or high-severity findings, expect a response within a reasonable window. Lower-severity findings may be triaged in batch.

Reporters are welcome to escalate publicly after a reasonable disclosure window if no response is received.

## Out of Scope

The following are explicit non-concerns for this PoC.

- Findings against the live deployment URLs, cloud.gov and GitHub Pages (the site is a static export with no backend).
- Findings that require an attacker to first compromise the user's workstation, browser, or local file system.
- Findings against samples in `public/examples/`, `public/templates/`, and `sample-directive.nldp` which contain only fictional data per the audit pass.
- Advisories the CI audit gate already blocks. Every test run executes `npm audit --omit=dev --audit-level=high` against the production tree, and Dependabot files weekly updates for the rest. As of 2026-10-22 `npm audit` reports no finding at any severity in the production tree, and none at moderate or below anywhere: `postcss-selector-parser` is pinned to its patched 7.1.x under Tailwind 3 and `argparse` to 2.x under `mammoth` (whose command-line binary alone used it, and whose browser library the app imports does not), which removes `sprintf-js` from the tree. The development tree carries one unpatched advisory, `braces` 3.0.3 (GHSA-vfj7-8cjw-p6xm, no fixed release), reached only through the Tailwind 3 toolchain, `gh-pages` and the Next ESLint plugin at build time; none of that code ships, and the alert is closed by dismissal, not by a version, until upstream publishes one.

## In Scope

- Cross-site scripting, prototype pollution, path traversal, or code injection in the active SemperScribe source under `src/`.
- Supply chain integrity findings against direct dependencies in `package.json`.
- Unintended information leakage that routes input data (drafted correspondence content) to any third-party host. GunnyBot is absent from deployed builds (see below), so any AI-bound request from the deployed site, or any GenAI client code found in a deployed bundle, is in scope.
- License compliance gaps in the dependency tree.

## NLDP Data Packages

An `.nldp` export carries the drafter's asserted lifecycle in
`data.directiveMetadata.status`. It is an assertion, not evidence: the
file is plain JSON and anyone can hand-edit it. Treat a package claiming
`signed` or `promulgated` as a claim to be checked, never as proof. The
control lives on the receiving policy-as-data side, where a human
verifies the encoding against the authoritative source before anything
publishes.

The Release export (`.release.nldp`), which carried a SHA-256 of the
signed document and a human affirmation, was withdrawn on 2026-08-20.
The signed artifact never reached the receiving side, so its hash could
not be checked against anything and the gates around it duplicated
validation the ingest side already performs.

Exporting a data package does not change what may be typed into the app.
The CUI statement in the README still governs.

## Headless Companion Surface

The `companion/` directory holds an HTTP server and an MCP stdio server
which render documents outside the browser. Neither ships in the web
application, and neither runs unless an operator starts it.

The HTTP server binds `127.0.0.1` and carries no authentication by
design. Its trust boundary is the loopback interface and the operating
system account it runs under, so anything which reaches the socket
renders documents. `COMPANION_HOST` widens the bind, and a wider bind
publishes an unauthenticated renderer to whatever the new address
reaches. Put a reverse proxy which authenticates the caller in front of
it before widening it. The process prints a warning on startup when the
bind is not loopback. No CORS headers are sent, so a browser page from
another origin is refused the response.

Three controls sit inside the surface. The export sensitive-data scan is
mirrored, so a document with SSN, EDIPI, or clustered PHI hits is refused
with a 422 naming the findings until the caller sets
`acknowledgeSensitive`. File writes happen only under
`COMPANION_OUT_DIR`, resolved through realpath before the confinement
check, so traversal, absolute paths, planted symlinks, and symlinked
subdirectories are refused. Request bodies are capped at two megabytes
and each operation is bounded by a forty five second timer.

A path traversal, an injection, or a confinement bypass in `companion/`
is in scope for a report on the same terms as `src/`. The absence of
authentication on a loopback listener is the documented design and is
not a finding. See [`docs/COMPANION.md`](docs/COMPANION.md).

## GunnyBot (Planned, Disabled)

GunnyBot, an AI assistant that would use GenAI.mil through a helper on the user's own computer, is a planned capability. It is disabled and absent from every deployed build until the application is approved for official use (POA&M 05). No data leaves the browser for GenAI.mil or any other AI service.

- **Build-time flag.** `GENAI_ENABLED` is read by `next.config.ts` at build time. Unless it is the literal `true`, `@/genai` is aliased to `src/genai/disabled.tsx`, so no module under `src/lib/gunnybot/` or `src/components/gunnybot/` enters the bundle. Settings, Assistant shows a notice only, with no input, button or link. Deployed builds leave the flag unset.
- **Guard.** `scripts/check-genai-strings.mjs` scans the build output for `api.genai.mil`, `127.0.0.1`, `localhost:87` and the helper ports `:8443`, `:8765` to `:8768`, and fails on any hit. It runs in CI and in both deploy workflows after the build.
- **Leftovers.** On load the default build removes the assistant settings earlier versions stored: localStorage keys starting `gunnybot.` (the saved proxy URL, `gunnybot.proxy.v1`), sessionStorage keys starting `gunnybot-key-`, and any `gunnybot` key in the IndexedDB `semperscribe` database's `settings` store (`src/lib/genai-storage-cleanup.ts`).
- **Helper.** The helper source stays in `host-python/` and `host/`; it is not offered for download from the site.

## Response Security Headers

The cloud.gov deployment sets response security headers through the
staticfile buildpack. `public/Staticfile` carries `force_https` and a
`location_include` directive, and `public/nginx/conf/includes/security-headers.conf`
sets, on every response, a Content-Security-Policy with `frame-ancestors 'self'`,
`X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`,
`Strict-Transport-Security` (one year, includeSubDomains), `Referrer-Policy: no-referrer`,
a `Permissions-Policy` denying the device APIs the app does not use, and
`Cross-Origin-Opener-Policy: same-origin`. Both files ship in `public/`,
so `next build` copies them into the export root the manifest pushes.

The CSP keeps `script-src` and `style-src` at `'unsafe-inline'`. Next.js
App Router static export emits inline streaming-payload scripts and has
no per-request nonce, so a nonce-based policy needs server rendering the
static export does not do. `script-src` also carries `'wasm-unsafe-eval'`,
since the PDF preview and export run through a WebAssembly layout engine
(@react-pdf/renderer's yoga). That keyword permits WASM compilation only,
not general `eval`, and is honored by current Chromium, Firefox, and
Safari. `frame-ancestors` is `'self'`, not `'none'`: the app frames its
own blob: PDF previews, a blob: document inherits the creating page's
CSP, and WebKit enforces the inherited `frame-ancestors` on that iframe
(measured 2026-09-10; `'none'` blanked the preview on iPhone Safari).
Third-party framing stays refused. `frame-ancestors`, `object-src 'none'`,
`base-uri 'self'`, `form-action 'self'`, and the constrained
`connect-src 'self'` carry the policy's
protective weight. The app has no HTML injection sink, verified in the
2026-09-08 review, so the inline allowance carries no known live risk.

GitHub Pages cannot set response headers, so these controls apply to the
cloud.gov deployment only. The GitHub Pages mirror is a public format
demonstration. Any use with real personnel data belongs on cloud.gov.

Deploys to cloud.gov run from the "Deploy to cloud.gov" GitHub Actions
workflow (`.github/workflows/deploy-cloudgov.yml`) using a cloud.gov
space-deployer service account, not an SSO user; a Windows workstation
build is refused by `scripts/check-export.mjs` (see CHANGELOG.md,
"Fixed, 2026-09-09"). The workflow builds in one job, hands the export
to a second job as an artifact, and that second job, which runs on main
only, never checks the repository out or runs anything from npm, pushes
it and logs out. The credential lives in the `cloudgov` environment. The
GitLab mirror runs on pushes to main and tags, nightly, and on dispatch
from main, never on a feature-branch push, and the release job accepts
only a semver version string. A static test
(`tests/workflow-pins.test.ts`) holds these rules: every action pinned
to a commit, every job with declared permissions, and every job holding
a secret guarded to main, inside an environment, with no npm step.

## Compliance References

Vulnerability handling for this repository follows.

- DoD CIO Memorandum, "Software Development and Open Source Software," dated 24 January 2022, Attachment 2 paragraph 3F. Vulnerability information about OSS shall be handled at Impact Level 2 in accordance with the DoD Cloud Computing Security Requirements Guide.
- NIST Special Publication 800-218 (SSDF v1.1), practices PW.7 (review and analyze code) and RV.1 (identify and confirm vulnerabilities).
- DoD CIO Memorandum, "Accelerating Secure Software and the SWFT Initiative," dated 14 April. Establishes the rigorous software security verification expectation.

## What This Policy Does Not Promise

- A formal coordinated disclosure process. Add one if and when the PoC moves to a sponsoring DoD Component.
- An ATO, RMF artifacts, or DoD-side accreditation. The PoC is currently outside RMF scope per the compliance plan's analysis.
- That this project is authorized for CUI. All processing is in the browser, so CUI authorization attaches to the system and the authorizing official's approval of this application on it (DoDI 5200.48 paragraphs 3.3.c and 3.10.b), never to the project. PII a user enters stays in the browser and is scanned before export, but the project makes no accreditation claim for it. The PoC is a format demonstration only.
