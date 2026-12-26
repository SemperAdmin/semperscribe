# SemperScribe Privacy Posture

Auditor-facing privacy posture statement. Complements the user-facing Privacy and Security Notice at `src/app/privacy/page.tsx` (rendered at the `/privacy` route).

- Last reviewed: 2026-12-10
- Document version: 2.5
- User-facing notice: https://semperscribe.app.cloud.gov/privacy and https://semperadmin.github.io/semperscribe/privacy

Version 2.0 corrects a material misstatement. Version 1.0 claimed zero outbound
transmission of user data at runtime. That claim was true when written and became
false when GunnyBot shipped. Sections 1, 2, 3, 8, and 9 are revised. Section 13 is
new and covers the EDMS handoff mode.

Version 2.1 (security review of 2026-10-21, item 7) brings sections 3, 7 and 9 to
the application as built: PII is entered at the user's discretion and scanned on
every export path, browser storage is three stores plus an optional folder on
disk, not `localStorage` alone, and the delete path is named with what it does
not reach.

Version 2.2 (counseling handoff of 2026-10-22, D-10) states what GunnyBot does
with the open document, and with a Counseling Worksheet in particular, in
section 2.

Version 2.3 (2026-11-10) brings three statements outside section 7 in line
with it. The control table, the Privacy Act statement, and the deletion right
still said `localStorage` alone after version 2.1 corrected section 7.

Version 2.4 (2026-12-08) corrects facts and removes a provider. Google Gemini is
removed from GunnyBot, so GenAI.mil is the only provider and no commercial AI host
is reachable from the browser (sections 1, 2, 8, 13). Hosting is stated as cloud.gov
and GitHub Pages, where it said GitHub Pages alone (section 5). Fonts are bundled
from local files, not downloaded from Google at build time (sections 2 and 8). The
one cookie the code could set, a sidebar open/closed flag from an unused interface
component, is removed, so section 7 stays true.

Version 2.5 (2026-12-10, POA&M 05) removes GunnyBot from every deployed build.
GunnyBot stays in the source as a planned capability, but a build-time flag,
`GENAI_ENABLED`, leaves it out of the bundle unless it is set to `true`, and
no deployed build sets it. The deployed application therefore transmits no
user data at runtime (sections 1, 2, 7, 8, 9). The cloud.gov Content Security
Policy is narrowed to `connect-src 'self'`. On load the deployed application
removes the assistant settings earlier builds stored. The GunnyBot controls in
section 2 and the EDMS provider rule in section 13 now describe a
`GENAI_ENABLED=true` build only.

## 1. Statement of Facts

SemperScribe processes only data the user enters or imports into the in-browser form. Document drafting, formatting, validation, and export all occur locally within the user's web browser. The application performs no server-side processing of user input and operates no backend.

**Deployed builds (cloud.gov and GitHub Pages) transmit no user data at runtime.** GunnyBot, the AI assistant, is a planned capability that is disabled and absent from every deployed build until the application is approved for official use (POA&M 05). `next.config.ts` aliases `@/genai` to a notice-only stub (`src/genai/disabled.tsx`) unless the build-time variable `GENAI_ENABLED` is the literal `true`, so no module under `src/lib/gunnybot/` or `src/components/gunnybot/` reaches the bundle. `scripts/check-genai-strings.mjs` fails CI and both deploy workflows if the GenAI.mil host, a loopback address or a helper port appears in the build output. The local helper is not offered for download.

In a `GENAI_ENABLED=true` build, which is for development and evaluation only and is not deployed, GunnyBot sends what the user submits, which includes correspondence content the user selected, to GenAI.mil under the user's own key, through a helper the user runs on their own machine (`127.0.0.1`), which forwards it to GenAI.mil. That build refuses any proxy that is not on the local machine. The provider is enumerated in `src/lib/gunnybot/providers.ts`.

| Provider (GENAI_ENABLED=true builds only) | Endpoint | Operator |
|----------|----------|----------|
| GenAI.mil | `https://api.genai.mil`, reached through the local helper on `127.0.0.1` | DoD |

Google Gemini (`https://generativelanguage.googleapis.com`) was a listed provider, called directly from the browser, through 2026-12-07 and was removed from the code on 2026-12-08. No request to a Google AI host is reachable from any build after that date.

Anthropic (`https://api.anthropic.com`) was a listed provider through 2026-08-09 and was removed from the code on 2026-08-10 on a policy ruling: a commercial US vendor is not an acceptable egress destination on the DoD adoption path. No `api.anthropic.com` request is reachable from any build after that date.

No other runtime transmission exists. Telemetry, analytics, and third-party CDN fetches were removed in Phase 1 (commits 01237ec, 354c2a4) and have not returned.

Version 1.0 of this document stated the application "emits zero outbound transmissions of user data at runtime." That statement predated GunnyBot and was withdrawn in version 2.0. With GunnyBot out of the deployed builds (version 2.5) it is true again of every deployed build.

## 2. Architectural Privacy Controls

The privacy posture is enforced by architecture, not by policy alone.

| Control | Mechanism | Evidence |
|---------|-----------|----------|
| No backend processing | Static export via Next.js `output: 'export'` | `next.config.ts` |
| No AI assistant in deployed builds | `GENAI_ENABLED` unset aliases `@/genai` to a notice-only stub; the build output is scanned for GenAI strings in CI and before each deploy | `next.config.ts`, `src/genai/disabled.tsx`, `scripts/check-genai-strings.mjs` |
| Connections limited to the site | cloud.gov CSP `connect-src 'self'` | `public/nginx/conf/includes/security-headers.conf` |
| Assistant leftovers removed | On load, removes `gunnybot.*` localStorage keys (the saved proxy URL `gunnybot.proxy.v1`), `gunnybot-key-*` sessionStorage keys, and any `gunnybot*` key in IndexedDB `semperscribe`/`settings` | `src/lib/genai-storage-cleanup.ts` |
| No runtime telemetry | countapi.xyz beacons removed in P1-2 | commit `354c2a4` |
| AI egress is opt-in (GENAI_ENABLED=true builds only, as are the next three rows) | GunnyBot is inert without a user-supplied API key. Keys are session-only and never persisted | `lib/gunnybot/keyring.ts` |
| AI egress is pre-screened | Structured-identifier scan before every send, routed through a consent gate that fails closed with no handler mounted | `lib/gunnybot/redaction.ts`, `lib/gunnybot/egress-gate.ts` |
| AI egress is limited to GenAI.mil | The provider registry holds GenAI.mil alone. A provider the registry does not know is refused at the single `fetch` call site, in EDMS mode or not | `lib/gunnybot/providers.ts`, `lib/gunnybot/client.ts` |
| AI egress goes through the local machine | The send path accepts only a loopback (`127.0.0.1`) proxy and refuses a remote one | `lib/gunnybot/proxy-config.ts`, `lib/gunnybot/client.ts` |
| No EDMS or external storage | Supabase integration removed in P1-1 | commit `01237ec` |
| No third-party CDN at runtime | Fonts bundled from local files (`next/font/local`), Font Awesome removed | commit `01463dd`, deletion of `dod-seal-base64.tsx` |
| No analytics or tracking | StatsDisplay deleted in P1-2 | commit `354c2a4` |
| No external image fetches | placehold.co fetch replaced with local DOD seal | commit `02949fc` |
| Local-only persistence | Browser storage only (IndexedDB, `localStorage`, `sessionStorage`), scoped to same-origin, plus an optional user-chosen backup folder (section 7) | `document-library.ts`, `useUserProfile.ts`, `storage-utils.ts`, `auto-backup.ts` |
| Production console stripped | Diagnostic logs removed from production bundle | `next.config.ts` `compiler.removeConsole` |

In a deployed build no code path contacts a third-party host at runtime. In a `GENAI_ENABLED=true` build one code path does, and only on explicit user action: `streamChat` in `lib/gunnybot/client.ts`. It is the sole `fetch` call in the GunnyBot subsystem, which makes it the single enforcement point for every egress control described here. No other runtime third-party contact exists.

The scope of the pre-send scan is narrow by design and stated plainly here so no reader over-reads it. `redaction.ts` screens for two high-confidence structured identifiers, the SSN digit pattern and a bare 10-digit EDIPI. It does not screen for names, ranks, unit designators, duty status, subject lines, or free-text body content. Those pass to the chosen provider untouched. The PHI keyword list in `security-utils.ts` is deliberately not consulted, because bare-substring matching flagged ordinary correspondence vocabulary constantly. The control is a consent prompt, not a filter.

What each GunnyBot path sends is fixed by `lib/gunnybot/context-builder.ts`: the document type, the subject line, the letter paragraphs and the typed question, and nothing else. The assistant panel sends the typed question and the conversation so far, never the open document, and states this under its title. Draft and Rewrite exist only in the letter paragraph editor. Review, inside the Proofread checklist, sends the subject and paragraphs. A Counseling Worksheet has no subject and no paragraphs of its own, and none of its fields (the Marine's name, EDIPI, targets, duties, marks) pass through the context builder. Paragraphs left in state from a letter the drafter switched away from would, so the review is closed on the worksheet (`lib/gunnybot/document-scope.ts`), and a browser test (`tests/e2e/counseling-gunnybot-egress.spec.ts`) holds that drafting a worksheet, opening the panel, sending without a key and opening the checklist makes no request off the application's origin.

## 3. Information Handling Categories

| Category | Processed by SemperScribe? | Notes |
|----------|-----------------------------|-------|
| Personally Identifiable Information (PII) | Yes, at the user's discretion and risk. | Several document types ask for a Marine's EDIPI (NAVMC 10132, NAVMC 118(11), NAVMC 10274, Counseling Worksheet). The user decides what to enter, on a computer approved for it. The data is held in the browser only (section 7). Every path which writes a document out of the browser (PDF, DOCX, official form, batch ZIP, data package, AMHS message, NAVMC 10132 sheets, package merge, backup-folder copy) and every GunnyBot send first scans for the SSN and EDIPI digit patterns, exports also for clusters of medical keywords, and asks; by the owner's ruling nothing is blocked and nothing is rewritten. Text sent through GunnyBot leaves the browser for the chosen provider. |
| Controlled Unclassified Information (CUI) | No, by design. | User responsibility not to enter. Reference DoDI 5200.48. GunnyBot performs no CUI detection of any kind. A user who enters CUI and invokes GunnyBot has sent it to GenAI.mil. |
| Protected Health Information (PHI) | No. | Not applicable to USMC correspondence drafts. |
| Classified information | No. | Public unclassified system. |
| Government records (post-creation) | Output only, not stored | User responsibility per 44 USC 3301 and MCO 5210.11F. |

## 4. Privacy Act of 1974 Posture

The Privacy Act of 1974 (5 USC 552a) applies to a "system of records," defined in subsection (a)(5) as a group of records under agency control retrieved by an individual identifier.

SemperScribe does not maintain a system of records.

- The application has no database, no backend, no persistent storage beyond the user's own browser.
- Browser storage (section 7) is not a Federal record system. It is user-controlled local storage, equivalent to a temp file on the user's workstation.
- No retrieval mechanism by individual identifier exists or could exist absent a backend.

Accordingly, the Privacy Act's substantive requirements (notice, accuracy, security, accounting, redress) do not directly bind the application as operated.

5 USC 552a(e)(10) requires appropriate administrative, technical, and physical safeguards. The application's safeguards are architectural (no backend, no telemetry, no PII collection). These exceed the (e)(10) baseline by removing the data-handling surface entirely.

If a user enters real PII into the form fields, the user assumes any resulting Privacy Act obligations personally. The application does not provide a safe harbor for such use.

## 5. SECNAVINST 5211.5F Mapping

SECNAVINST 5211.5F, DON Privacy Program, dated 20 May 2019, paragraph 5b requires that PII maintained by or for the DON be relevant, collected directly, maintained per authority, covered by a SORN, reviewed annually, protected from unauthorized access, and safeguarded with appropriate controls.

SemperScribe does not collect or maintain PII on behalf of the DON. None of paragraph 5b applies as a binding obligation. The architectural posture nonetheless mirrors the controls.

- Relevance. The application does not collect or retain data at all. No relevance assessment is required.
- Direct collection. N/A; user enters or imports their own draft text.
- Authority. N/A; no PII processed.
- SORN coverage. N/A; no system of records.
- Annual review. This document and the Privacy Notice are reviewed per the Refresh Cadence section in `docs/COMPLIANCE.md`.
- Unauthorized access protection. Same-origin policy of the browser. HTTPS via the hosting platforms, cloud.gov and GitHub Pages.
- Safeguards. Browser-level controls plus the architectural decisions documented above.

## 6. MCO 5211.5 Mapping

MCO 5211.5, USMC Privacy Program, dated 28 August 2024, paragraph 5b on PII protection. SemperScribe does not handle PII. The MCO 5211.5 obligations attach to USMC personnel handling PII, not to a personal PoC that processes no PII. The user-responsibility framing in the in-app banner and Privacy Notice reinforces this.

## 7. Browser Storage Disclosure

The application keeps user data in three browser stores and, at the user's option, one folder on disk. All of it is scoped to the application's origin and this browser profile, and none of it is read by the maintainer.

- `IndexedDB`, database `semperscribe`: the document library (object store `documents`, the full contents of every saved document), the settings store (the autosaved working copy of each open tab, and the handle of the backup folder when one is chosen), and the uploaded files store (`enclosureFiles`: enclosure PDFs, scanned forms and other files the user binds to a document).
- `localStorage`: user profile defaults (signature line, unit, originator code), UI preferences (theme, font selection), the disclaimer acknowledgement, the autosave session marker, and, in a `GENAI_ENABLED=true` build only, the GunnyBot proxy address. A deployed build stores no assistant setting and removes the proxy address an earlier build stored, on load. The GunnyBot API key was only ever held in memory.
- `sessionStorage`, per tab: the EDMS handoff context (request number, RUC, SSIC, document type) while an EDMS draft is open.
- The optional backup folder (File System Access API, Chromium browsers): on every library save the application writes the newest five snapshots of each document to a folder the user chose. The folder is on the user's disk, outside the browser's storage, and the application warns when the folder name suggests a sync client, because a synced folder does leave the machine. The backup copy runs the same pre-export scan as any other export, once per document per session.

No cookies are set by SemperScribe. No third-party cookies are loaded. No fingerprinting libraries are present.

Settings, Data, "Delete all local data" clears every store named above and reloads. It does not delete files already written to the backup folder, nor any exported file; those are the user's files on the user's disk.

## 8. Cross-Border Data Transfer

A deployed build transfers no user data across a network boundary. A `GENAI_ENABLED=true` build (not deployed) does so only through GunnyBot, and only on explicit user action with a user-supplied key.

For such a build, where that data comes to rest is a property of GenAI.mil, not of this application. Neither this application nor its maintainer controls or attests to the residency, retention, or training use of text a user sends to it. Users with a data-residency obligation do not use GunnyBot.

The application is served from two places, cloud.gov (`semperscribe.app.cloud.gov`) and GitHub Pages. Both serve the same static files, and each keeps standard web server access logs of page requests. Neither receives anything the user enters.

Build-time external touches (npm registry, GitHub Actions infrastructure) are developer-side and involve no user data.

## 9. Data Retention

The maintainer retains no user data: there is no maintainer-side data store. What the application keeps in the browser (section 7) persists until the user removes it. Nothing expires on its own.

The retention and disposition of the records a user produces belong to the user's command's records schedule, through the command records manager; the application applies none. A Counseling Worksheet is destroyed when the senior and junior relationship ends (NAVMC 2795 paragraph 3005.1.i), and it is the user's action, not the application's, which does that.

The delete path is Settings, Data, "Delete all local data", which clears the document library, the uploaded files, the working copies, the profile and preferences, and the stored proxy address, then reloads. Clearing the form or starting a new case deletes the uploaded file bound to that document. Deleting a document from the library removes it and its bound files. None of these reach a copy the user has made outside the browser: exported PDFs, data packages, or the snapshots in the backup folder remain until the user deletes them.

Deployed builds send nothing to GunnyBot. In a `GENAI_ENABLED=true` build, text sent through GunnyBot is retained per the selected provider's own policy. The application has no visibility into, and no control over, that retention. This is disclosed in the GunnyBot settings panel before a key is saved.

## 10. User Rights

Users of the application have full control over the data they enter.

- Access. The user enters and views their own data in their own browser.
- Correction. The user edits their own data in their own browser.
- Deletion. The user clears their own browser storage via browser controls or Settings, Data, "Delete all local data". Deleting a saved document deletes its files. The working copy of an attached file is deleted the next time the app opens after its tab has closed, once no saved or recoverable document refers to it (`src/lib/abandoned-files.ts`). Files in the backup folder and exported files stay on the user's disk until the user deletes them (section 7).
- Portability. Users can export their drafts as NLDP files for sharing or backup.
- No appeal mechanism is required because no maintainer-side processing occurs.

## 11. Compliance References

- Privacy Act of 1974, 5 USC 552a, in particular subsections (a)(5) (system of records definition) and (e)(10) (safeguards).
- SECNAVINST 5211.5F, DON Privacy Program, 20 May 2019, paragraph 5b.
- MCO 5211.5, USMC Privacy Program, 28 August 2024.
- DoDI 5200.48, Controlled Unclassified Information, 6 March 2020.
- NIST SP 800-53 Rev 5 controls in the PT (PII Processing and Transparency) family.
- W3C Web Storage specification (browser `localStorage` scoping).

## 13. EDMS Handoff Mode

SemperScribe is launched from the USMC EDMS Power App through a `#edms=` URL fragment. The handoff is inbound only and the payload is deliberately scalar: request ID, unit RUC, SSIC, document type, and reviewing section. It carries no subject line, no names, and no letter body. Implementation and per-field validation live in `lib/edms-handoff.ts`.

The design constraint driving that narrowness: a subject line on a naval letter routinely names a Marine. Placing one in a URL puts it in browser history and in any TLS-inspecting proxy log on the path. Excluding it keeps the categorization in `docs/RMF_READINESS.md` intact at the cost of the drafter typing the subject.

While EDMS mode is active, three controls apply, all enforced in code rather than by setting.

1. GunnyBot egress (`GENAI_ENABLED=true` builds only; deployed builds have none) is restricted to GenAI.mil. It is the only provider the application has, and this holds in EDMS mode or not. `streamChat`, the single `fetch` call site, covers every caller: draft, rewrite, proofread, QA, and the connection probe. Unrecognised providers are blocked, not allowed.
2. Share-link generation is suppressed. A share URL carries the whole letter, and mailing one out of an EDMS context routes a record around the records system.
3. Exports take the EDMS filename convention so each artifact correlates to its originating request.

EDMS mode is held in `sessionStorage`, never `localStorage`, so it expires with the browser tab. A stale EDMS context surviving into an unrelated draft would mislabel that draft's export.

EDMS mode is a usability guard, not a security boundary, and it is accepted as such (audit P2-7, 2026-09-07). The fragment is unsigned and the flag is tab-scoped, so anyone enters the mode with a crafted link and leaves it by opening a new tab. The three controls above catch a drafter's mistakes. They do not stop a user who wants around them, and nothing sensitive depends on them: the mode carries no credential, grants no access, and opens no data path.

The generated document leaves SemperScribe as a file the user downloads and uploads to EDMS by hand. No direct write path to EDMS exists, and none is planned. This preserves the no-backend posture in Section 2.

## 12. Policy Review

This posture is reviewed annually or when material changes to the application's data handling occur. The GunnyBot revision in version 2.0 is the reference case for what counts as material: a new runtime egress path requires a same-release document update, not a deferred one. The Last reviewed date at the top of this document reflects the most recent review. Substantive revisions also bump the Document version field.
