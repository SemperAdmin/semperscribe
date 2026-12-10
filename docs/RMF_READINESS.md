# SemperScribe RMF Readiness Pre-Draft

Pre-draft of artifacts an RMF Security Control Assessor would request, prepared voluntarily ahead of any DoD sponsorship. This is not an authorization package and does not substitute for one.

- Last reviewed: 2026-12-10
- Document version: 2.1
- System: SemperScribe Proof of Concept
- Repo: https://github.com/SemperAdmin/semperscribe
- Current ATO status: None. Not under RMF scope per DoDI 8510.01 paragraph 1.1.

## 1. RMF Step 1. Categorize

### System Description

SemperScribe is a client-side single-page application that helps users draft, format, and export USMC correspondence documents (letters, memoranda, directives, AMHS messages). The application processes only data the user enters in the browser. It performs no server-side processing. It maintains no system of records. It has no users in the access-control sense; anyone with a web browser can access the deployed static site.

Two facts postdate version 1.0 of this document and change the assessment.

**GunnyBot.** A planned AI assistant using GenAI.mil through a helper on the user's own machine. Since 2026-12-10 (POA&M 05) it is disabled and absent from every deployed build: the build-time flag `GENAI_ENABLED` must be the literal `true` to include it, and no deployed build sets it. With it unset, `next.config.ts` aliases `@/genai` to a notice-only stub (`src/genai/disabled.tsx`), so no GunnyBot module, GenAI.mil address or loopback address enters the bundle. `scripts/check-genai-strings.mjs` enforces that in CI and in both deploy workflows. The cloud.gov CSP is `connect-src 'self'`. The deployed system therefore has no runtime egress path and no interconnection. The source stays in `src/lib/gunnybot/` and the helper in `host-python/` and `host/`, for a future assessment. Anthropic was removed 2026-08-10 and Google Gemini 2026-12-08, both on policy rulings.

**EDMS handoff mode.** The USMC EDMS Power App, hosted on a DoD IL5 tenant, launches SemperScribe with a scalar-only prefill in a URL fragment. The handoff is inbound and one-way. The drafted document returns to EDMS as a file the user uploads by hand. SemperScribe holds no credential for EDMS, makes no call to it, and gains no access to it. EDMS remains outside the authorization boundary, per Section 8.

### FIPS 199 Categorization

Per FIPS PUB 199, "Standards for Security Categorization of Federal Information and Information Systems," and NIST SP 800-60.

| Security Objective | Potential Impact | Justification |
|--------------------|------------------|---------------|
| Confidentiality | Low | The system processes only user-entered text and stores none of it server-side. By design it does not collect PII or CUI. The deployed system has no egress path: GunnyBot is excluded at build time (POA&M 05). If GunnyBot is approved and enabled later, its egress path transmits user-selected text to GenAI.mil under the user's own key, on explicit action, and is reassessed then. |
| Integrity | Low | The system processes a document draft on behalf of the user. Unauthorized modification would result in a malformed draft, not corruption of an authoritative record. Federal records are created downstream when the user uses the output officially; that record handling is out of scope for this system. |
| Availability | Low | The system is static and reproducible from source. Loss of availability of one deployment (cloud.gov or GitHub Pages) would not prevent users from generating documents using a local clone or alternative deployment. |

**Overall Categorization. Low.**

Retained at Low after the GunnyBot and EDMS-mode reassessment. The reasoning is that this system aggregates and stores nothing. It has no backend, no database, and no persistent government data. GunnyBot is not in the deployed build. EDMS mode carries five non-sensitive scalars inbound and nothing outbound.

The categorization holds only while the following stay true. Each is a control, not an assumption.

1. The EDMS handoff payload stays scalar. Adding the subject line, the letter body, or any free-text field would place CUI in a URL and force reassessment at Moderate. Enforced by per-field validation in `src/lib/edms-handoff.ts` and by `tests/edms-handoff.test.ts`.
2. No direct write path to EDMS is built. A credential for an IL5 system held by this application would place it inside that system's boundary.
3. GunnyBot stays out of every deployed build until approved. Enforced by the `GENAI_ENABLED` alias in `next.config.ts`, `scripts/check-genai-strings.mjs` in CI and both deploy workflows, and `tests/genai-flag.test.tsx`. In a `GENAI_ENABLED=true` build, egress stays restricted to GenAI.mil (`src/lib/gunnybot/client.ts`, `tests/edms-egress-gate.test.ts`).

### Information Types

Per NIST SP 800-60 Volume 2 information type mapping.

| Information Type | Confidentiality | Integrity | Availability |
|------------------|-----------------|-----------|--------------|
| C.3.5.4 General-Purpose Productivity Software (assistance) | Low | Low | Low |

No higher-impact information types apply because the system does not collect or store data on behalf of the Federal government.

## 2. RMF Step 2. Select Controls

NIST SP 800-53 Rev 5 Low baseline control selection. The status column indicates current implementation state.

### Access Control (AC)

| Control | Status | Notes |
|---------|--------|-------|
| AC-1 Policy and Procedures | Partial | SECURITY.md and Privacy Notice provide policy. Procedures live in COMPLIANCE_REMEDIATION_PLAN.md. |
| AC-2 Account Management | N/A | No accounts. Public static site with no authentication. |
| AC-3 Access Enforcement | N/A | No access control surface. |
| AC-7 Unsuccessful Logon Attempts | N/A | No logon. |
| AC-14 Permitted Actions Without ID/Auth | Compliant | All actions permitted without authentication, consistent with public read-only static site. |
| AC-22 Publicly Accessible Content | Compliant | Public content is reviewed via the audit pass. No CUI or sensitive information present. |

### Audit and Accountability (AU)

| Control | Status | Notes |
|---------|--------|-------|
| AU-1 Policy and Procedures | Partial | GitHub Actions workflow logs provide build and deploy audit trail. |
| AU-2 Event Logging | Partial | GitHub Actions retains workflow logs for 90 days by default. |
| AU-12 Audit Record Generation | Partial | Workflow logs plus git commit history. |

### Assessment, Authorization, and Monitoring (CA)

| Control | Status | Notes |
|---------|--------|-------|
| CA-1 Policy and Procedures | Compliant | COMPLIANCE.md plus this document. |
| CA-2 Control Assessments | Self-Assessed | This document is the self-assessment. |
| CA-5 Plan of Action and Milestones | Compliant | COMPLIANCE_REMEDIATION_PLAN.md tracks open and closed items. |
| CA-7 Continuous Monitoring | Compliant | CodeQL on every push and weekly. npm audit reviewable on demand. SBOM regenerated each deploy. |

### Configuration Management (CM)

| Control | Status | Notes |
|---------|--------|-------|
| CM-1 Policy and Procedures | Compliant | Git workflow with tagged baselines. |
| CM-2 Baseline Configuration | Compliant | Baseline tagged at `baseline-pre-compliance` SHA `4561cf5`. Pre-deletion snapshot at `pre-p2-2-orphan-removal`. |
| CM-3 Configuration Change Control | Compliant | All changes via git commits with descriptive messages. |
| CM-6 Configuration Settings | Compliant | next.config.ts, tsconfig.json, .nvmrc all version-controlled. |
| CM-8 System Component Inventory | Compliant | SBOM via CycloneDX on every deploy. LICENSES.md inventory. |

### Contingency Planning (CP)

| Control | Status | Notes |
|---------|--------|-------|
| CP-1 Policy and Procedures | Partial | Git history is the recovery mechanism. |
| CP-9 System Backup | Compliant | Git remote on github.com plus local clones. SBOM artifacts retained 90 days. |
| CP-10 System Recovery | Compliant | Reproducible from source. `git checkout baseline-pre-compliance && npm install && npm run build`. |

### Identification and Authentication (IA)

| Control | Status | Notes |
|---------|--------|-------|
| IA-1 Policy and Procedures | N/A | No authentication surface. |
| All IA-2 through IA-8 | N/A | System has no users in the IA sense. |

### Incident Response (IR)

| Control | Status | Notes |
|---------|--------|-------|
| IR-1 Policy and Procedures | Compliant | SECURITY.md establishes the disclosure process. |
| IR-4 Incident Handling | Best Effort | Per SECURITY.md, no formal SLA, best-effort triage. |
| IR-6 Incident Reporting | Compliant | GitHub Private Vulnerability Reporting + Security Advisories. |

### Planning (PL)

| Control | Status | Notes |
|---------|--------|-------|
| PL-1 Policy and Procedures | Compliant | COMPLIANCE_REMEDIATION_PLAN.md, COMPLIANCE.md, this document. |
| PL-2 System Security and Privacy Plans | Compliant | Privacy Notice at /privacy. Security and compliance posture in README. |
| PL-4 Rules of Behavior | Compliant | Persistent banner plus Privacy Notice plus README disclaimer establish user expectations. |

### PII Processing and Transparency (PT)

| Control | Status | Notes |
|---------|--------|-------|
| PT-1 Policy and Procedures | Compliant | Privacy Notice covers PII posture. |
| PT-2 Authority to Process PII | User's command | Four forms collect a Marine's EDIPI by design (NAVMC 10132, NAVMC 118(11), NAVMC 10274, Counseling Worksheet). The maintainer processes nothing: the data stays in the user's browser. The authority to collect it, and the SORN it files under, belong to the user's command (Privacy Notice Sections 4 and 7). |
| PT-4 Consent | Compliant | Deployed builds contain no GunnyBot. In a `GENAI_ENABLED=true` build GunnyBot is inert without a user-supplied key. The pre-send scan routes structured-identifier findings through an explicit consent dialog and fails closed when no handler is mounted (`lib/gunnybot/egress-gate.ts`). |
| PT-5 Privacy Notice | Compliant | /privacy route plus SECURITY.md. |

### Risk Assessment (RA)

| Control | Status | Notes |
|---------|--------|-------|
| RA-1 Policy and Procedures | Compliant | COMPLIANCE_REMEDIATION_PLAN.md is the risk register and remediation plan. |
| RA-3 Risk Assessment | Compliant | Audit pass documented in COMPLIANCE_REMEDIATION_PLAN.md. |
| RA-5 Vulnerability Monitoring and Scanning | Compliant | CodeQL plus npm audit. |

### System and Services Acquisition (SA)

| Control | Status | Notes |
|---------|--------|-------|
| SA-1 Policy and Procedures | Compliant | OSS Guidance compliance documented in LICENSES.md. |
| SA-4 Acquisition Process | Compliant | OSS acquisition via npm with license review. |
| SA-8 Security and Privacy Engineering Principles | Compliant | User-responsibility framing, no telemetry, no backend. Deployed builds have no runtime external touch (GunnyBot excluded at build time), and the EDMS handoff is scalar-only and inbound. |
| SA-9 External System Services | N/A in deployed builds | GunnyBot is excluded from deployed builds. If enabled later: GunnyBot providers are external services the user contracts with directly under their own key. No maintainer-side agreement, SLA, or data-processing terms exist with any provider. Disclosed in the settings panel and in `docs/PRIVACY_POSTURE.md` sections 8 and 9. Users with a residency or retention obligation select GenAI.mil. |
| SA-22 Unsupported System Components | Tracked | inflight memory leak and old glob versions documented as accepted residual where applicable. |

### System and Communications Protection (SC)

| Control | Status | Notes |
|---------|--------|-------|
| SC-1 Policy and Procedures | Compliant | Architecture is static SPA with no backend. |
| SC-5 Denial of Service Protection | N/A | Static export, no compute to exhaust. |
| SC-7 Boundary Protection | Compliant | Boundary is the user's browser plus the static origin. Deployed builds have no runtime egress path; the cloud.gov CSP is `connect-src 'self'`. In a `GENAI_ENABLED=true` build (not deployed) one egress path exists: GunnyBot, on explicit user action with a user-supplied key. Single enforcement point at `streamChat` in `lib/gunnybot/client.ts`. Under EDMS mode, commercial providers are blocked there and only GenAI.mil is reachable. The gate fails closed on an unrecognised provider. |
| SC-7(5) Deny by Default | Compliant | cloud.gov CSP `connect-src 'self'` denies every other host (`tests/security-headers.test.ts`). In a `GENAI_ENABLED=true` build, a provider allowlist of one, in EDMS mode or not; anything not on it is refused before `fetch` (`tests/edms-egress-gate.test.ts`). |
| SC-8 Transmission Confidentiality and Integrity | Compliant | The provider endpoint is HTTPS. Inbound EDMS prefill rides the URL fragment, which browsers do not transmit to the server, so it does not appear in host access logs. |
| SC-18 Mobile Code | Compliant | Client-side JavaScript only, served from the static origin. No dynamic code loading at runtime. |
| SC-28 Protection of Information at Rest | Partial | Drafts rest in browser `localStorage` and IndexedDB. Encrypted share links use AES-256-GCM (`lib/crypto-utils.ts`). EDMS mode state is `sessionStorage` and expires with the tab. Provider-side retention of text sent through GunnyBot is outside this system's control and is disclosed to the user before a key is saved. |
| SC-13 Cryptographic Protection | Compliant | HTTPS only, via cloud.gov and GitHub Pages. No app-level crypto required. |
| SC-23 Session Authenticity | N/A | No sessions. |

### System and Information Integrity (SI)

| Control | Status | Notes |
|---------|--------|-------|
| SI-1 Policy and Procedures | Compliant | CodeQL plus npm audit plus TypeScript strict. |
| SI-2 Flaw Remediation | Compliant | npm audit reports zero findings. CodeQL findings triaged. |
| SI-3 Malicious Code Protection | Partial | Browser native sandboxing plus CodeQL. No app-layer scanning. |
| SI-4 System Monitoring | Compliant | GitHub Security tab plus weekly CodeQL plus workflow run logs. |
| SI-7 Software and Firmware Integrity | Compliant | Git commit SHAs plus SBOM hashes. |
| SI-10 Information Input Validation | Partial | Form schemas via Zod for typed inputs. Inbound EDMS prefill is validated field by field against explicit patterns, and a single malformed field drops the entire payload rather than half-populating the form (`lib/edms-handoff.ts`). Outbound GunnyBot text is screened for the SSN and EDIPI patterns only, routed through a consent gate. No CUI detection exists, by design and by disclosure. |

### Supply Chain Risk Management (SR)

| Control | Status | Notes |
|---------|--------|-------|
| SR-1 Policy and Procedures | Compliant | LICENSES.md plus npm overrides plus SBOM. |
| SR-2 SCRM Plan | Compliant | COMPLIANCE_REMEDIATION_PLAN.md Phase 3 covers SCRM. |
| SR-3 Supply Chain Controls and Processes | Compliant | Dependency review on each direct-dep change. CodeQL on every push. |
| SR-4 Provenance | Compliant | SBOM in CycloneDX format on each deploy. |
| SR-11 Component Authenticity | Compliant | npm install from npmjs.org with package-lock.json integrity hashes. |

## 3. RMF Step 3. Implement Controls

Implementation status summarized in the tables above. Detailed implementation evidence lives in:

- `docs/COMPLIANCE.md` (SSDF practice mapping)
- `docs/COMPLIANCE_REMEDIATION_PLAN.md` (audit trail)
- `.github/workflows/deploy.yml` (build, SBOM, deploy automation)
- `.github/workflows/codeql.yml` (static analysis)
- `SECURITY.md` (disclosure channel)
- `LICENSES.md` (third-party inventory)
- `LICENSE` (project license)
- `src/app/privacy/page.tsx` (privacy notice)

## 4. RMF Step 4. Assess Controls

Self-assessment posture only. No SCA has performed an independent assessment. If sponsored to ATO, an SCA would assess each control per the Status column above plus any supplementary controls the AO requires.

## 5. RMF Step 5. Authorize

Not authorized. No AO has reviewed this system. Use is at user discretion only.

If sponsored:

- Recommend Provisional Authorization based on Low impact categorization.
- Recommend conditional reciprocity for any subsequent DoD Component deployment.

## 6. RMF Step 6. Continuous Monitoring

Active controls reviewed on the cadence below.

| Activity | Cadence | Trigger |
|----------|---------|---------|
| CodeQL static analysis | Every push, every PR, weekly Monday | Automatic via GitHub Actions |
| npm audit | On dependency change | Manual `npm audit` |
| SBOM generation | Every deploy | Workflow `Generate SBOM` step |
| License inventory review | On direct dependency change | Manual update to LICENSES.md |
| Compliance plan refresh | When material policy or architecture changes occur | Manual |
| RMF readiness review | Annually or on material policy or architecture change | Manual |

## 7. Boundary Diagram

Text representation of the system boundary.

```
+------------------------------------------------------------+
|                  User's Web Browser                        |
|  (Browser sandbox is the authorization boundary)           |
|                                                            |
|   +-----------------+        +----------------------+      |
|   |  SemperScribe   |        |  Browser localStorage|      |
|   |  static bundle  |<------>|  (user drafts only)  |      |
|   |  (HTML/JS/CSS)  |        +----------------------+      |
|   +-----------------+                                      |
|           ^     |                                          |
|           |                                                |
|           |   No AI egress: GunnyBot is excluded from      |
|           |   deployed builds (GENAI_ENABLED, POA&M 05).   |
+-----------|------------------------------------------------+
            |
            | HTTPS (same origin)
            |
+-----------v------------------------------------------------+
|  cloud.gov (semperscribe.app.cloud.gov) and GitHub Pages   |
|  (https://semperadmin.github.io/semperscribe)              |
|  Serves static HTML, JS, CSS, woff2 font files.            |
|  No backend logic. No database. No API endpoint.           |
+------------------------------------------------------------+
```

Inbound, outside the boundary: the USMC EDMS Power App launches this application with a scalar-only `#edms=` fragment. One-way. The drafted document returns to EDMS as a file the user uploads by hand. No network path from this application to EDMS exists.

Build-time only. The CI/CD pipeline contacts the npm registry, and GitHub Actions infrastructure. None of these are contacted at runtime by users.

## 8. Authorization Boundary Definition

For the purpose of FIPS 199 and NIST SP 800-37 RMF, the authorization boundary is.

- The static export bundle hosted on cloud.gov and github.io.
- The browser-side localStorage where user drafts persist.
- The user's browser session.

Out of the boundary.

- GitHub.com itself (handled by GitHub's separate compliance posture).
- The user's workstation operating system.
- Any network the user is on.
- Any downstream system the user routes a generated document through (e.g., email, EDMS, official records repositories).
- GenAI.mil. Not reachable from deployed builds; listed for a future `GENAI_ENABLED=true` assessment. The user would contract with the provider directly under their own key. Provider-side handling, retention, and residency are governed by that provider's own posture.
- The USMC EDMS Power App and its SharePoint document library, which carry their own DoD IL5 authorization. The handoff is a URL launch and a manual file upload, not an interconnection this system holds credentials for.

### Response Security Headers (SC)

The cloud.gov deployment sets Content-Security-Policy (`frame-ancestors 'self'`, own-origin framing only, since the app frames its own blob: previews and WebKit enforces the inherited policy on them), X-Frame-Options, X-Content-Type-Options, Strict-Transport-Security, Referrer-Policy, Permissions-Policy, and Cross-Origin-Opener-Policy through the staticfile buildpack (`public/Staticfile`, `public/nginx/conf/includes/security-headers.conf`), closing audit 2026-09-08 finding 1 for that host. GitHub Pages cannot set response headers; the Pages mirror is a public demonstration and any sensitive use belongs on cloud.gov. See SECURITY.md. Deploys run from the "Deploy to cloud.gov" GitHub Actions workflow with a space-deployer service account; Windows workstation builds are refused by `scripts/check-export.mjs`.

## 9. Risks Accepted

| Risk | Severity | Rationale for Acceptance |
|------|----------|--------------------------|
| Deprecated inflight package transitive | Low | Memory leak only impacts long-running Node processes. SemperScribe build is short. |
| MPL-2.0 axe-core transitive | Low | Dev-only dependency, not in production bundle. Approval gap closes if PoC moves to formal release. |
| No formal SLA for vulnerability response | Low | Personal PoC. Documented in SECURITY.md. |
| No coordinated disclosure process | Low | Documented in SECURITY.md. Best-effort triage. |
| GunnyBot transmits user-entered text to GenAI.mil | Closed for deployed builds 2026-12-10 | GunnyBot is excluded from every deployed build (POA&M 05). Retained here for a future `GENAI_ENABLED=true` assessment: opt-in, requires a user-supplied key, disclosed in the settings panel, the privacy notice, and `docs/PRIVACY_POSTURE.md` section 1. Users under a residency or retention obligation select GenAI.mil. Under EDMS mode, commercial providers are blocked in code. |
| The pre-send scan detects SSN and EDIPI patterns only | Moderate | Names, ranks, units, subject lines, and body text pass untouched. Keyword matching was removed because bare-substring matches flagged ordinary correspondence vocabulary constantly, producing alert fatigue. The control is informed consent, not filtering, and it is documented as such rather than overclaimed. |
| No maintainer-side agreement with any AI provider | Moderate | The user is the contracting party. No maintainer-side data-processing terms exist or are claimed. |
| EDMS mode is a usability guard, not a security boundary | Low | Accepted 2026-09-07 (audit P2-7). The mode rests on an unsigned `#edms=` fragment and a tab-scoped flag: anyone enters it with a crafted link and leaves it by opening a new tab. Its three controls (GenAI.mil only, no share links, EDMS filenames) reduce mistakes by a drafter working an EDMS request. They do not stop a user who wants around them, and nothing sensitive rides on the mode: no credential, no access, no data path. Documented the same way in `docs/PRIVACY_POSTURE.md` Section 13. |
| `eslint@9` is registry-deprecated | Low | Recorded 2026-09-07 (audit P7-3). Dev-only, never shipped. eslint 10 was tried and fails at load: `eslint-plugin-react@7.37.5`, pinned by `eslint-config-next@16.3.4`, calls `context.getFilename`, removed in 10. The upgrade waits on eslint-config-next. `.github/dependabot.yml` carries the note. |
| `pdf-lib@1.17.1` is unmaintained | Low | Recorded 2026-09-07 (audit P7-1). Single maintainer, last published 2021-11-06, parses every uploaded PDF. Zero advisories at the pinned version. The maintained fork `@cantoo/pdf-lib` is already a dependency for incremental saves, so the fix path for a future advisory is consolidation onto the fork, deferred until the NAVMC 10132 Acrobat round trip is re-proven for another reason. Uploads are capped at 10 MB and parsed in the browser sandbox, so the blast radius of a parser fault is the user's own tab. |
| Commands use the tool for real correspondence without an ATO | Moderate | Stated by the owner 2026-09-07 (audit P9-2). The tool is not a system of record and holds no records; every output is filed by the user's command under its own records schedule and SORN. Each command's authorizing official decides whether the tool is permitted on its systems and for which data (Privacy Notice Section 4). The system owner is the maintainer, Semper Admin. No command is named as sponsor. |
| A user pastes CUI into the form and invokes a commercial provider | Moderate | No technical control detects CUI. Mitigated by the persistent banner, the settings-panel warning, and the EDMS-mode restriction on the workflow where CUI is most likely. Residual risk accepted and disclosed. |

## 10. Conditions for Authorization

If a DoD Component sponsors this PoC for ATO, the following gaps would need closure.

- Formal vulnerability response SLA aligned with the sponsoring Component's expectations.
- Component CIO approval for MPL-2.0 axe-core per OSS Guidance paragraph 3G.
- Records management EIS registration per MCO 5210.11F if the tool is to be used officially.
- Privacy Impact Assessment (PIA) per OMB M-03-22. Four forms collect an EDIPI by design, so the sponsoring Component decides whether a PIA is owed for a tool which holds the data only in the user's browser.
- Migration from github.io public hosting to a DoD-approved hosting environment per the sponsoring Component's policies.
- Continuous monitoring tied to the Component's RMF Knowledge Service tooling.
