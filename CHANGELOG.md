# Changelog

All notable changes to Semper Scribe are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions follow
semantic versioning. A version bump in `package.json` on `main` creates the
matching GitHub release with this file's section as the notes.

## [Unreleased]

### Security

- The Go host builds with Go 1.26.12 and `golang.org/x/net` 0.64.0. The weekly `govulncheck` run found three standard library vulnerabilities its code can reach (GO-2026-7049, GO-2026-7051 and GO-2026-7052).
- Development tooling clears every open npm advisory: `vite` 8.4.6 (critical), `@cyclonedx/cyclonedx-npm` 7.0.1, which drops `tar` and 95 other packages, `minimatch`, `parse5`, `postcss-selector-parser` and `semver`. No package the app ships with was affected.
- The SBOM script pins CycloneDX 1.6, the version already published, so a generator update cannot change the format unnoticed.
- GunnyBot is disabled and absent from every deployed build until the app is approved for official use (POA&M 05). A build-time flag, `GENAI_ENABLED`, builds it in only when set to `true`; otherwise `@/genai` resolves to a stub and no GenAI client code (proxy calls, key handling, the GenAI.mil and loopback addresses) reaches the bundle. Settings, Assistant shows a notice and nothing else; the header button, the Review and mobile menu items, the panel, and the draft, rewrite and review controls are gone, and the How-To library drops the GunnyBot video. On load the app removes the assistant settings earlier builds stored (localStorage `gunnybot.*`, sessionStorage `gunnybot-key-*`, any `gunnybot*` key in the IndexedDB settings store).
- The cloud.gov Content Security Policy narrows `connect-src` to `'self'`. It no longer allows GenAI.mil or loopback addresses. The Python helper's own policy matches.
- `scripts/check-genai-strings.mjs` (`npm run check:genai`) fails a build output that carries the GenAI.mil host, `127.0.0.1`, `localhost:87` or a helper port. It runs in CI on every pull request and in both deploy workflows right after the build.
- The GunnyBot proxy URL example (enabled builds only) names the helper's real default address, port 8765 with `/api`. It showed port 8443, where no helper listens.
- CI now builds, vets and vulnerability-scans the Go host in `host/`, for Linux and Windows, and CodeQL and Dependabot cover it. Until now no check looked at it.
- The Go host moves to Go 1.26.10, `golang.org/x/net` 0.55.0 and `golang.org/x/text` 0.39.0. The first `govulncheck` runs found 26 reachable standard library vulnerabilities on Go 1.24 and one reachable `x/text` vulnerability in the Windows build.
- The production `npm audit` gate fails on moderate advisories, not only high.
- `minimatch` under `@typescript-eslint/typescript-estree` is overridden for GHSA-g3hv-75wg-m249. Dev tooling only.

### Fixed

- Combat Logistics Regiment 27 (RUC 27101, MCC 15B) letterheads now print "COMBAT LOGISTICS REGIMENT 27" and "2D MARINE LOGISTICS GROUP, FMF" over PSC BOX 20125, CAMP LEJEUNE NC 28542-0125. They printed the abbreviated "CLR 27 2D MLG". Unit search still matches the abbreviation.
- A decision paper downloads as `Decision Paper - …`, not `Letter Draft - …`, and Browse Templates lists its sample paper.
- The sample position and decision papers title their first paragraph Purpose, as MCO 5216.20B Figure 13-3 does. They used BLUF, which the figure gives as the way to write that paragraph. A new blank paper titles its second paragraph Major Points, not Main Points.
- Decision paper headings are underlined in title case, as MCO 5216.20B Figure 13-3 shows and the other staffing papers already did. They were bold capitals.
- A paper with several recommendations follows Figure 13-6: each item is indented as a subparagraph, and the final decision is plain, with no extra gap above it.
- The sample information paper no longer lists enclosures, which the order says these papers do not refer to. The sample staffing papers no longer print a rank twice.
- A position paper lists its enclosures as `Encl: (1)`, like the other staffing papers. It listed them as lettered tabs, a heading MCO 5216.20B does not have.
- The form for all three staffing papers shows the Enclosures section. The papers printed enclosures that nobody could edit or remove.
- A paper whose decision block nearly fills the page no longer gets a blank last page in Word, and the PDF no longer closes up the gaps in that block.
- Recommendations past the 26th are lettered aa, ab and so on.
- The decision block of a position or decision paper has the same layout in the PDF and in Word: labels at the left margin, each option against its own signature line at the right.
- Word keeps the text of the Recommendation paragraph when a paper puts several recommendations. It was dropped.
- The PDF prints the decision block at the end when no paragraph is titled Recommendation, as Word does. It was left out.
- The PDF styles the Recommendation heading like every other heading. In Word, staffing paper titles and the Prepared by and Approved by labels are plain, as in the PDF, and the CUI block sits beside the bottom marking.
- Turning on Classification Markings for an information, position or decision paper no longer makes the PDF export fail or drops the marking in Word.
- Staffing papers have one classification control, the Classification Markings panel. The separate dropdown could reset a CUI marking to UNCLASSIFIED on the next edit to the form. Papers saved with the dropdown keep their marking, and one saved as CUI now prints the CUI designation block to fill in.
- Staffing papers carry their marking at the top and bottom of every page, in the PDF and in Word. Later pages had gaps in both.
- The Prepared by block sits at the foot of the last page in both exports, and moves to a new page rather than printing over the text.
- In Word a recommendation stays on the same page as its decision block, as it does in the PDF.
- Word exports are US Letter. No page size was set, so letters, papers and directives came out on A4 and wrapped and paged differently from the PDF.
- Blank lines in Word exports are full 12 point lines, so spacing matches the PDF. They were 10 point. The letterhead, continuation header and heading gaps now sit where the PDF puts them.
- Information, position and decision papers in Word carry the originator code, date, references and enclosures or tabs. They were left out.
- A position paper in Word prints its decision block once. It printed twice.
- An order in Word lists its required reports when a paragraph also says "Reports Required". The list was dropped.
- DLA letters and memorandums in Word have one blank line between paragraphs, not two.
- The PDF prints a heading that has no text of its own on every document type. Outside directives it was dropped and the paragraphs after it were renumbered.
- Scripts and actions inside a letter uploaded for a same-page endorsement no longer reach the exported PDF. They were kept when the endorsement fit on the signature page, and document-level scripts were kept either way.
- A batch roster (.xlsx) with a cell reference past Excel's last column is refused with a message. It could exhaust memory and close the tab.
- Print in the live preview shows the same sensitive-data warning an export does.
- Attached files no longer stay in browser storage after their document is gone. Saving, or loading a template over a document, left the working copy of each attachment behind for good, and deleting the saved document did not remove it. Once the tab that attached a file has closed and no saved or recoverable document refers to it, the file is deleted the next time the app opens.
- Loading a template or data package no longer keeps the previous document's attached files. They stayed attached by position and could go out inside the new document. Any list the incoming document leaves out now starts blank.
- Undo reverses a finished edit in one press, not two, and undoing an enclosure reorder keeps each file with its own enclosure.
- The JAGMAN form renderer prints "§". It printed "?".
- Correspondence Guide: every form now has an entry - AA Form, Page 11, NAVMC 10922, NAVMC 10132, NAVMC 11106, DD 368, TLA Packet and Counseling Worksheet. A form showed no guidance of its own.
- The empty preview names the document type ("your Conditional Release (DD 368) appears here") instead of calling every type a letter, and asks for a paragraph and a signature name only on types that have them. Page 11, the NAVMC forms and DD 368 have neither.
- Template samples on the personal forms read as samples. The NAVMC 10922 and 11106 templates carried realistic names, a real battalion, its RUC and a street address, and the NAVMC 10132, DD 368 and AA Form samples paired realistic names with real battalions and installations. They now use "SAMPLE, MARINE A", "TRAINING DEMO COMMAND" and "SAMPLE INSTALLATION", and the 10922 and 11106 name and unit placeholders show the format instead of a person. A test holds the personal-form templates to sample values.
- Page 11: both remarks columns carry Insert template and Clear column. Only the right column did, so an entry could not be inserted into the left column, where a page's first entry goes.
- Change Transmittal now shows the Distribution and Reports Required sections, as Marine Corps Orders and Bulletins do. The form hid both while the PDF and Word exports printed them, so the transmittal printed a distribution the drafter could not edit.
- Change Transmittal, SECNAV Instruction and SECNAV Notice no longer offer the letter-style Distribution and Copy To in the closing block. Both exports skip those fields for every directive, so whatever was typed there never printed. The directive Distribution section is the one that prints.
- I-Type: the Entity, Address, Category, Signing Authority, Controlling Office and Control fields take a typed value. They suggest the listed values and keep any other value as typed, so an entity or office the list lacks can be entered.
- Export filenames for orders, bulletins and SECNAV directives keep the point in the SSIC ("MCO 5215.1K", not "MCO 521510K"). SECNAV instructions and notices are named by their designation ("SECNAVINST 5216.5F - ...") instead of "Letter 52165F - ...".
- Change Transmittal: the Change Number field refused every entry with "expected number, received string", because the number box hands the form text. It now accepts the number typed. MCO Chapter Number had the same fault and is fixed with it.
- Change Transmittal: the PDF and Word exports built the identification block and the designation line from the SSIC alone, so the parent directive and the change number never printed and an SSIC of "1500" printed "MCO 1500" twice. Both lines now read the parent directive and the change, written "W/CH-n", for example "MCO 1500.61 W/CH-2" (the export filename uses "W-CH-2", since a filename cannot carry the slash), and a directive title stored by the template no longer overrides them. The export filename keeps the point in the parent directive number.
- Change Transmittal now has a button in the sidebar's Directives group. It could be opened only from the command palette. A test now requires a sidebar button for every document type.
- Correspondence Guide: opening it on a type with no entry showed the last entry viewed. Such a type now shows a note naming it. New entries cover Change Transmittal, SECNAV Instruction, SECNAV Notice, Volume and I-Type.
- I-Type: the Entity, Address, Category, Signing Authority, Controlling Office and Control lists offered fill-in placeholders ("Xxxxx", "## Street Address") which printed as typed. They are removed.
- 2d Intelligence Battalion (RUC 20362) letterheads now print "2D INTELLIGENCE BATTALION" and "II MARINE EXPEDITIONARY FORCE INFORMATION GROUP" over PSC BOX 20139, CAMP LEJEUNE NC 28542-0139. They printed the abbreviated "2D INTEL BN MIG II MEF". Unit search still matches the abbreviation.
- The landing page said "26 document types". It now counts the types from the document registry (32 today), so the count stays in step with the sidebar. The coverage strip lists every form, and the offline card no longer says nothing ever leaves the machine, since the opt-in GunnyBot assistant does send text.
- Exported data packages (.nldp) record "Semper Scribe" as the creating app, not the earlier name "Marine Corps Directives Formatter". Packages carrying the old name still import.
- The page description in the browser now describes the app. It read "Generated by Semper Admin".
- README, the marketing details and the privacy posture brought up to date: 32 document types in 10 sidebar groups, the Volume, NAVMC 10922, NAVMC 10132, DD 368, TLA Packet and Counseling Worksheet types, the IndexedDB document library in place of localStorage drafts, the Data and Assistant settings tabs, and the current component tree. The marketing details had described the first, directives-only version of the app.
- `.gitattributes` keeps text files LF in every checkout. Windows checkouts converted them to CRLF and failed the template and PDF worker tests that compare exact content.

### Changed

- TLA Packet: the request now states facts only. The per diem rates, the computed ceiling, M&IE and TLA, the first and last day checks, the written guidance field and the mention of a local form are gone, and each lodging period names its own location. The packet is the request, and finance sets the per diem from the location and dates and computes the amount.

### Added

- Investigation Report, in a new Investigations sidebar group: a guided JAGMAN (JAGINST 5800.7G) command investigation report. Add enclosures and Add findings write and number the citations, and files follow their enclosure. It includes a line of duty step, JAGMAN checks that never block export, and the A-2-h and A-2-j interview forms, whose details are not saved.
- Six investigation letters in Browse Templates, with an Investigations filter: preliminary inquiry appointment, report and endorsement, command investigation convening order, convening authority endorsement, and extension request.
- NAVMC 11106, a new document type under Forms for a Cost-of-Living Allowance application (PRIUM 80102; FMR Vol 7A Ch 68; MCO 1300.8 Ch 6). It fills the official AcroForm, with EDIPI in block 4, and leaves Part D and both signature blocks open for the commander. Part A is worked out from the dependents entered, the sponsorship basis of each dependent drives block C10 and the generated Remarks, and the suggested effective date is shown with its basis. Rule checks sit on screen and in Proofread with their authority. The export refuses, in plain words, a character the form font cannot print (such as Ễ, Ł or 沖) and any entry over its block limit, and never transliterates a name. Enclosures and signature fields left over from another document type are not added to this form. An unsaved form is offered for recovery.
- Thirteen NAVMC 11106 example templates in Browse Templates, one for each case the form handles: member only, member only with MALT Plus, installation approved, birth, adoption placement, CMC tour conversion, command award, spouse separated overseas, sponsorship not required, dependents only with dual COLA, dependents in CONUS, dependents not command sponsored, and an active-duty spouse. Each carries sample data to replace before use.
- TLA Packet, a new document type under Forms for a Temporary Lodging Allowance request (DoD FMR Vol 7A Ch 68; FPM Vol 1 para 0703; MARADMIN 373/20). The drafter enters the Marine, the situation, who is in the lodging, where they lodged, what it cost and the GTCC split. It prints the request, a housing search statement, only the certifications the situation calls for, and a routing checklist. Rule checks (60-day and 10-day limits, 15-day increments, receipts, the GTCC split, housing log gaps) sit on screen and in Proofread with their authority, and none blocks an export. It supports the command's NAVMC 11116 and does not replace it.
- Five TLA Packet templates in the template picker: arrival with family, an additional period for late household goods, departure with early housing termination, an advance before arrival, and a Marine ordered TAD while in TLA. Each holds sample data, and the tests hold each lodging total to one worked by hand.

### Fixed

- TLA Packet: an advance no longer asks for a housing log before the Marine has arrived.

### Changed

- The boxed form drawing moved out of the Counseling Worksheet generator into `src/services/pdf/boxedFormSheet.ts`, so both documents draw with the same parts. The worksheet prints as before.

## [0.13.20] - 2026-10-23

### Fixed

- Every drop-down list in the app (handoff of 22 Oct 26, D-04, the grade select). The list library moved keyboard focus on an arrow key inside a zero-delay timer, so an Enter already queued behind the ArrowDown was handled by the option that still had focus and the entry above the chosen one was committed. A key queue drained after a long frame delivers that pair on a slow phone or a loaded machine, which is where the report and the CI failure came from; the browser test for the grade select caught it on the first run on a loaded runner. Focus now moves in the same task as the key. The list's open and close animation fades only, where it zoomed and slid by up to 8px before, so a click in the first 150ms after opening lands on the row under the pointer.

### Added

- Counseling Worksheet, the handoff's retest runs 1 to 4 (22 Oct 26) as browser tests against the built export. Run 1: the 30-day rule sets the next session for a LCpl and a PFC, and a reservist LCpl is on the quarterly rule. Run 2: a follow-on session prints Section VII with the prior targets and their results, and Section VIII keeps its number. Run 3: a Sgt on an initial session has no JEPES block and the 90-day post-ICS interval, a follow-on moves to the 6-month interval, and a GySgt and a WO have no JEPES block either. Run 4: a PDF, a DOCX and an encrypted share link from a worksheet carrying a name and an EDIPI leave no request off the application's origin; each path meets the pre-export scan prompt on the EDIPI first, and the link holds the ciphertext envelope and nothing of the draft in the clear. Run 5 landed in 0.13.19.

## [0.13.19] - 2026-10-23

### Added

- GunnyBot and the Counseling Worksheet (handoff of 22 Oct 26, D-10). The assistant panel now states under its title what leaves the browser from it: the typed text only, never the open document, and on a Counseling Worksheet it names the worksheet. The proofreading review is closed on a Counseling Worksheet, with the reason shown in place of the Run button, so paragraphs left in state from a letter cannot go out under the counseling label; the worksheet's own fields were never part of any GunnyBot payload. The Privacy and Security Notice and the privacy posture document say the same. A browser test drafts a worksheet with a name and an EDIPI, opens the panel, sends without a key, opens the checklist, and holds that no request leaves the application's origin.

## [0.13.18] - 2026-10-22

### Changed

- CI, browser tests: the e2e job runs in the Playwright image of the installed Playwright version, pinned by digest, so the browsers and their system packages are already present and the job installs nothing through apt. Four e2e jobs in a row had died at the job limit inside the dependency install while the Ubuntu mirror served WebKit's packages at a crawl. A pin rule holds the image tag to the installed version.

### Added

- Counseling Worksheet, grade select (handoff of 22 Oct 26, D-04). A browser test selects every grade from Pvt through CWO2 by mouse, by arrow keys and by typeahead, with the list opening above and below the field, at desktop and phone widths, and checks the field shows the grade chosen each time. The reported mis-selection does not reproduce under any of those paths; the test stays in the suite so a regression in the select would be caught.

## [0.13.17] - 2026-10-22

### Added

- Counseling Worksheet, duties and the standard tag (handoff of 22 Oct 26, D-05 and D-06). Step 2 takes the Marine's primary duties and collateral duties, one per line, and the record prints them on page 1 under the billet in block 12; objective 7 of an initial session is that the junior understands them (NAVMC 2795 para 2001.1.b), so an initial session with objective 7 ticked and no duties recorded raises a step 2 suggestion. A target that states a standard but carries no quantity, quality, timeliness or manner tag printed a blank STD column in block 26; it now raises a step 6 suggestion, with a one-click Tag quantity when the standard holds a number.

## [0.13.16] - 2026-10-22

### Fixed

- Counseling Worksheet, initial session (handoff of 22 Oct 26, D-01 to D-03, D-07, D-08). Block 4, Date of ICS, printed empty on an initial session because its field is shown only on later occasions; it now takes the session date, and step 1 says so. Section VII, the review of targets from last session, printed with blank rows on an initial session; it is left out there and kept on every other occasion, with the section numbers after it unchanged. The Fidelity prompt, the step 3 and step 5 guidance and block 5 named a last session on an initial session; they now say "since assignment to this senior" and "Prior session: none", and no initial-session screen or page names a last session. The JEPES 2.5 benchmark item no longer appears in the open suggestions on an initial session, where the senior has had no period to observe; the block stays available and marked optional, and marks entered there still get the band rules. An empty component (active or reserve) now raises a step 2 suggestion with a one-click Set active, so block 14 is never silently blank.

## [0.13.15] - 2026-10-22

### Fixed

- A share link cut by a mail or chat client opened an empty document in silence. The payload is LZ-string, which yields nothing for a truncated stream, so the page saw no link at all. The page now says the link is damaged or incomplete, that nothing was loaded, and to ask the sender to copy it again or send the .nldp file; the cut payload is cleared from the address bar. The copy step now warns when a link passes 2,000 characters, the length at which mail and chat apps start cutting one, instead of only at the 8,000-character browser cap.

## [0.13.14] - 2026-10-22

### Fixed

- On phones and tablets (any window under 1280 px) the preview sheet showed the NAVMC 10274 as the "Please wait..." placeholder page instead of the form. The sheet received only the blob URL and put it in an iframe, and a browser's own PDF viewer cannot lay out a dynamic XFA form; the desktop pane had gone through pdf.js's XFA engine since 0.13.9, the sheet had not. The sheet now takes the same route: the official form is laid out by pdf.js, read-only, three pages, scaled to the sheet, and the flattened redraw appears once a signature field is placed, exactly as on the desktop. A phone-width browser test pins it.

## [0.13.13] - 2026-10-22

### Fixed

- Deploy to cloud.gov was refused whole by GitHub since 0.13.11: the deploy job's `env` read `runner.temp`, a context that exists only inside steps, so every run failed at parse time with no job started (run #7). The isolated `CF_HOME` is now set from the job's first step. The workflow test gains a rule: a workflow-level or job-level `env` block never reads the `runner`, `steps`, `job` or `env` contexts, which fails on the 0.13.11 file and passes on this one.

## [0.13.12] - 2026-10-22

### Security

- Two dependency pins clear every moderate advisory from the tree. `postcss-selector-parser` is held at its patched 7.1.x under Tailwind 3 (GHSA-rj75-hqrm-r3gf, quadratic selector parsing); the built stylesheet is byte-identical before and after. `argparse` is held at 2.x under `mammoth`, which removes `sprintf-js` (GHSA-hp3w-g68c-fv3c, no fixed release): the app imports mammoth's browser library, which never loads argparse; only mammoth's own command-line binary did, and that binary is not used here. The production tree now audits clean at every severity. The one advisory left, `braces` 3.0.3 in build tooling, has no fixed release upstream.

## [0.13.11] - 2026-10-21

### Changed

- GunnyBot refuses a proxy off this machine in every mode, not only in EDMS mode. The proxy receives the API key and the draft, and by the owner's ruling of 2026-10-21 no key goes to a remote URL. The Settings acknowledgement that let a remote host be saved is gone; a remote address typed there is named and refused, and one planted in storage by hand or by an older build is shown as refused and blocked at send time.
- Opening a data package (.nldp or .json) now checks it before anything reaches the editor: a size cap of 10 MB, the shapes the app writes (full package, bare data block, legacy form record), and the integrity block when the file carries one. A file the app cannot read as a letter is refused with the reason. A file changed since export opens on the user's consent, never a refusal.
- Deploy to cloud.gov now builds in one job, hands the export to a second as an artifact, and that second job, main only, inside the `cloudgov` environment, never checks the repository out or runs anything from npm: it downloads the export, pushes it, and logs out in every case. The live header check and the browser smoke run in a third job with no credential. The GitLab mirror runs on pushes to main and tags, nightly, on deletions and on dispatch from main, no longer on every branch push, since a branch push ran that branch's copy of the workflow with the mirror token. The release job runs on main only, reads the version through the environment and refuses one that is not a semver string. The workflow test now holds these rules for every job which touches a secret. (Owner action: move `CF_USERNAME`, `CF_PASSWORD` and the GitLab token from repository secrets to the `cloudgov` and `gitlab-mirror` environments.)
- The I-Type cover's date line reads an ISO date as a local date. The three copies of the month-year helper parsed it as UTC midnight, so the first of a month west of Greenwich printed the month before. One shared helper now serves the preview, the PDF and the DOCX.
- The privacy posture document (version 2.1) and the privacy notice (version 1.3) describe the application as built: PII entered at the user's discretion and scanned on every export path, the three browser stores plus the optional backup folder, and the delete path with what it does not reach.

## [0.13.10] - 2026-10-21

### Changed

- The sensitive-data prompt now runs on every path that writes a document out of the browser: the data package (.nldp) export, the AMHS message copy and download, the NAVMC 10132 unit diary, rights election, item 21 continuation, Page 11 and proceeding script sheets, the package merge, and the backup-folder copy (once per letter per session). It asks and never blocks, by the owner's ruling of 2026-10-21. A static test fails when a new download site skips it. README and SECURITY.md now describe the scan and the dependency audit as they stand.
- Counseling worksheet step links take their accessible name from their visible text ("1 Occasion and timing", with a hidden "done" suffix) instead of an aria-label that rephrased it, which axe-core 4.14 reports as a WCAG 2.5.3 label-content mismatch and which held back the dependency updates.

### Removed

- The unused `useNLDP` hook, a second data-package export path with no sensitive-data prompt that nothing mounted.

## [0.13.9] - 2026-10-21

### Changed

- NAVMC 10274 (AA Form) live preview shows the official form itself being filled, as the NAVMC 10132 preview does: the pane lays out the export's own bytes, the government's fillable form with the app's datasets, through pdf.js's XFA engine, three pages, read-only, scaled to the pane. Placing a signature field, or binding an enclosure file, switches the preview to the flattened redraw, the same two facts that route the export, so the preview stays the export. Print is off for the official form in the pane; Download is the export as before.
- NAVMC 10274: when the typed name alone spills past block 12, it keeps its three blank lines at the top of block 13, so it sits three lines under the text there too, on the official export and in the preview alike (owner's ruling of 2026-10-21, second round). The owner's Acrobat check of the v3 request passed at the 30-line safe capacity, which stands.

## [0.13.7] - 2026-10-21

### Added

- NAVMC 10274 parity proof: a test exports the owner's request through the official form, re-wraps the fields it carries with the layout module's own metrics, and requires the same lines the preview drew, box by box, block 12 and block 13 included. A browser test opens the file the app downloads and reads the date picture and the typed name out of its datasets. Every shipped AA Form template runs through the fit check: no small box overflows anywhere in the pack; the Reserve O6-level SgtMaj slate request fills block 12 and runs twelve lines into block 13.

## [0.13.6] - 2026-10-21

### Fixed

- NAVMC 10274 (AA Form) preview drawn from the shared layout module: every box at the official form's own position, width, face size (9 pt or 10 pt) and line pitch, the Via wrapped inside block 6, the body laid out by the same block 12 then block 13 flow the official export fills, and the typed name three blank lines under the text at the box's centre line. The preview is the form's three pages, always, and no longer appends a continuation sheet the official form does not have.
- NAVMC 10274 preview clips nothing in silence: a box whose text does not fit shows the lines that fit and a red count of the lines past the box, and text past block 13 shows the same mark. A character outside WinAnsi (an arrow, a ligature) draws as "?" instead of taking the whole preview down, and a newline pasted inside a paragraph collapses to a space on both paths instead of throwing.
- NAVMC 10274 export gate: text past block 13 blocks the export with the line count (the official form has no further page); block 13 in use and a small box that overflows are warnings in the Compliance Issues dialog, each naming the block, and the PDF export says the same in a toast as the Page 11 note does.
- NAVMC 10274: a date naming a day its month does not have ("31 Feb 26") stays as typed instead of becoming a picture no calendar holds.
- NAVMC 10274: the small boxes (date picture, via numbering, reference letters, enclosure numbers, copy to) are built once for the official export, the preview and the validator, so no box holds different words on different paths.

## [0.13.5] - 2026-10-21

### Fixed

- NAVMC 10274 (AA Form) official export: the date is written in the form's own picture, YYYY-MM-DD, as the preview already showed it; the typed name of the originator now goes three blank lines under the text, starting at the box's centre line, where the export used to drop it; a blank paragraph no longer renumbers the paragraphs after it, and a title-only paragraph prints under its number as the preview always did; the starting reference letter and enclosure number follow the shared helpers (past (z) reads "aa" in the preview too, and a stray enclosure start no longer prints "(NaN)").
- NAVMC 10274: the date text is read by hand in the app's own "D Mon YY" form and in the form's picture, so no engine date parser and no time zone touches the day written; a string carrying its own zone is read in that zone. Via numbering lives in the shared layout module and both renderers call it.
- NAVMC 10274: text that overruns block 12 continues in block 13 (Processing Action) on the official export, by the owner's ruling of 2026-10-21; the processing chain endorses on a separate page. The new src/lib/navmc10274-layout.ts holds the measured geometry of every field on the official blank, and both renderers are being moved onto it (the preview follows in the next release).

### Security

- Production dependencies cleared of the four advisories at or above high severity reported by `npm audit` on 2026-10-21: Next.js 16.3.6 to 16.4.2 (six advisories, GHSA-3w37-wq28-93x7 and five others), sharp 0.35.4 to 0.35.5 (GHSA-wq5f-xc86-pv6w), proxy-addr 2.0.7 to 2.0.8 (GHSA-jqcg-44mw-7w3h) and source-map-js 1.2.1 to 1.2.2 (GHSA-68fv-2mgg-jv7q). hono, ip-address, fast-uri and the MCP SDK move with them. The three moderate findings left are sprintf-js, reached only through mammoth's command-line parser, which the app does not load.

## [0.13.4] - 2026-09-26

### Added

- NAVMC 10132: the Figure 14-1 notice of intent to vacate a suspended punishment opens from the vacation record. "Draft the Figure 14-1 notice letter" on a record saves the UPB to the document library under its Marine's name, then opens the notice as a standard naval letter seeded from it: From, To, Subj, reference (a) MCO 5800.16, the three numbered paragraphs, and Copy to Files and IPAC. The blanks the form cannot fill stay as the figure prints them. The hand-off module had existed since 2026-08-25 with no button.

### Fixed

- Save resolves only once the library write lands, so a flow that replaces the document afterwards cannot outrun it.

## [0.13.3] - 2026-09-26

### Changed

- Page 11 signature lines are stacked by default: each rule on its own line with its label under it, the Marine's pair first and the commanding officer's last. The NJP Page 11 hand-off and the nine shipped Page 11 templates with two signers use it. The side-by-side arrangement remains available to the NJP builder as the official-form option.

### Fixed

- EDIPI inputs take ten digits and nothing else: the Page 11 details, NAVMC 10922 member and spouse, NAVMC 10132 accused, DD 368 item 1.c, and both Counseling Worksheet fields strip non-digits as typed and stop at ten. The Page 11 schema now requires the ten-digit form.
- Browse Templates on a phone: the dialog is reachable from File (the header button is hidden under md), sizes to the dynamic viewport so browser bars do not cover its foot, and is itself the scroll region so the list scrolls under a touch.

## [0.13.2] - 2026-09-26

### Fixed

- Page 11 entries longer than one column no longer lose their tail.
  Measured on the official NAVMC 118(11) blank: each Remarks column
  is Times New Roman 9 pt on a 10 pt line, about 41 lines, with
  scrolling off and no growth, and the app's redraw clipped at the
  same place. The four MARADMIN 192/26 shaving-accommodation entries
  run 45 to 50 lines each, so every one was cut off (owner's
  screenshot, 2026-09-26). The entry now flows left column, right
  column, then a continuation page carrying the same name and DoD
  ID (`src/lib/page11-flow.ts`). The official-form export splits the
  entry across Remarks1 and Remarks2 by the same flow, and an entry
  which runs past two columns exports as the redraw with continuation
  pages, with a toast saying so, since the official fillable form is
  a single page and the XFA renderer ignores appended pages. The
  redraw now uses Times-Roman 9 pt like the official fields instead of
  Courier, so the preview breaks where the filled form breaks. A
  typed right-column entry follows the left one as a second entry.
  The compliance panel warns when an entry needs a continuation page.

## [0.13.1] - 2026-09-26

### Added

- Four Page 11 templates for the 6105 counseling entries on a
  clean-shaven medical accommodation under MCO 1020.34H: the six-month
  entry and the final twelve-month entry, each for an enlisted Marine
  and for an officer. MARADMIN 348/26 (Uniform and Grooming Standards
  for Medical Conditions Update, 30 Jul 2026) para 3.b.3.a requires the
  six-month entry and points to MARADMIN 192/26 for its wording; 348/26
  itself carries no entry text. Text as supplied by the owner on
  2026-09-26. The final entries carry the MEB referral,
  the NAVMC 10274 extension request, and the separation authority for
  the grade (MCO 1900.16 para 6203.2 or SECNAVINST 1920.6D encl (3)
  para 3005) with RE-3P. Listed under the Page 11 type and in the
  remarks "Insert template" picker.

## [0.13.0] - 2026-09-07

Remediation of the 2026-09-07 findings report (docs/AUDIT_2026-09-07.md).
Every item carries a regression test written before the fix.

### Fixed

- NAVMC 10132: the signed base file is keyed per document, the incremental
  write runs only for a document which loaded that file, and a fresh
  document never writes into another Marine's signed UPB. A fill failure
  is an export failure, not a placeholder page with a success toast, in
  the browser and the companion. Refused field writes are named in the
  toast. Save carries the base with the document (P6-1, P6-5, P6-6, P6-7).
- NJP money: one dollar parser for every forfeiture field ($ and thousands
  separators accepted, exponent and hex refused); V-20 and W-07 BLOCK on an
  unreadable non-empty amount instead of skipping; item 6 prints one
  dollar sign; the pay-facts inputs keep the decimal point (150.00 no
  longer stores 15000); suspension periods must be whole months and days;
  PRIUM fields refuse cents and six digits; negative and fractional day
  counts are flagged (P5-1, P5-3, P5-6, P5-7, P5-12).
- Dates: ISO dates parse as local calendar days, so 15 Jan prints 15 Jan
  west of Greenwich and a 1 July cancellation prints July; counseling
  intervals clamp to month ends (31 Aug plus six months is 28 Feb);
  rolled dates such as 31 Feb are rejected; NAVMC 10922 day counts are
  DST-safe; two-decimal JEPES marks band. The test suite runs pinned to
  America/Los_Angeles (P5-2, P5-4, P5-9, P5-10, P5-11).
- Validators: the SSIC change-annotation strip, the acronym definition
  scan and the rich-text tokenizer are linear; 200 000 spaces or 40 000
  distinct acronyms complete in milliseconds where they took 20 to 66
  seconds on the main thread and in the companion (P4-1, P4-2, P4-3).
- Save Draft reports success only after the write; a failed write keeps
  the working copy and the header stays Unsaved. Escape or a click
  outside the recovery dialog keeps the copy; Discard asks once inside
  the dialog. Working copies are per tab, a stale write is refused, and a
  second tab's Discard deletes only its own copy and files. Loading a
  draft, importing or picking a template over unsaved work prompts first
  and starts from a blank document, so no signature fields, host or NAVMC
  base ride into the new one. AMHS copy and library rename, duplicate and
  delete report failures (P6-2, P6-3, P6-4, P6-9, P6-10, P6-17).
- The live preview drops superseded renders and shows a notice when the
  last render failed. Concurrent export scans settle the earlier prompt.
  A failed File System Access write is aborted so no empty file is left.
  IndexedDB version changes and blocked opens are reported; a new service
  worker prompts for reload and never caches an error page as the offline
  shell (P6-11, P6-12, P6-13, P6-15, P6-16).

### Security

- The signature request link is encrypted (#es=) with a password of at
  least 12 characters, refused in EDMS mode when unprotected, and gated by
  the sensitive-data scan, as is the sign-ready PDF and every share link.
  Share passwords are 12 characters minimum with a passphrase generator.
  Share payloads are size-capped before decoding (P2-1, P2-6, P2-11, P3-2).
- GunnyBot proxy URLs are loopback-only unless the user acknowledges a
  named remote host in Settings; EDMS mode refuses a remote proxy at send
  time; the destination host is shown beside Send (P2-2).
- Companion: Host and Origin checks (403 on rebinding), an optional bearer
  token which becomes mandatory for a non-loopback bind, own-property
  document-type lookup, EDMS context validated in both skins, atomic
  temp-and-rename output writes, no output path in error bodies
  (P2-3, P2-4, P2-9, P2-10, P6-14, P6-20).
- Uploaded PDFs are stripped of OpenAction, page and annotation actions of
  the Launch, JavaScript, SubmitForm, ImportData, GoToR and GoToE kinds
  before they are merged into an export (P4-4). Document import refuses
  files over 10 MB before reading them (P4-5). An unseparated nine-digit
  SSN is reported by the export and GunnyBot scans (P2-8).
- Settings, Data, "Delete all local data" clears every IndexedDB store,
  every app key in localStorage and sessionStorage, then reloads (P2-5).
  Auto-backup keeps the newest five snapshots per document, deletes them
  with the document, and warns when the folder looks synced (P3-3).

### Accessibility

- Signature placement is keyboard-operable: Add signature field, arrow
  keys move, Alt+arrows resize, Delete removes, each field named. Every
  select, input and textarea across the forms carries an accessible name.
  DynamicForm checkboxes are named. The command palette has a title,
  valid listbox children and returns focus. Dark-theme header text,
  preview placeholders, tab labels, the wordmark and the footer meet
  4.5:1. Heading order is fixed and the h1 survives at phone width. The
  axe suite covers every editor, the Settings and Share dialogs, the
  command palette, dark theme, header and footer, and passes with no
  serious or critical violation (P8-1 to P8-12).

### Changed

- Privacy and Security Notice: a name or an EDIPI is not CUI on its own.
  Whether a completed record about a real Marine is CUI in the Privacy
  category (PRVCY) is the user's command's determination, and where it
  is, the authorizing-official condition applies to it. New Section 6A states what is kept, that
  nothing expires on its own, and how to delete it (P9-1, P9-4).
- LICENSES.md names @axe-core/playwright as the MPL-2.0 direct
  devDependency; the typescript pin carries its reason and a Dependabot
  ignore (P7-2, P7-4).

### Fixed, 2026-09-10

- cloud.gov on iPhone Safari: the PDF preview stayed blank. `frame-ancestors
  'none'` was inherited by the blob: preview document and WebKit enforced
  it on the preview iframe ("Refused to load blob:... frame-ancestors");
  Chromium does not, which is why desktop passed. Now `frame-ancestors
  'self'` and `X-Frame-Options: SAMEORIGIN`: own-origin framing only,
  third parties still refused. Measured with Playwright WebKit against
  the local server with and without the headers. The e2e suite gains a
  WebKit project for `tests/e2e/csp-pdfjs.spec.ts` and a live-preview
  iframe test, so an engine-specific CSP break fails in CI.

- Pages deploy: bundle budgets raised to 3,000,000 B initial and
  8,000,000 B total (`deploy.yml`), from 2,810,000 and 7,490,000. The
  09-06 to 09-07 features put the build at 2,862,484 and 7,453,802 B;
  the lazy-load guard in `smoke.spec.ts` stays the control on what
  reaches the first paint.

### Fixed, 2026-09-09

- cloud.gov: the signature-field preview and the position-paper page
  count reported "Failed to load PDF file." The 2026-09-08 CSP set no
  `blob:` on `connect-src`, and pdfjs loaded a `URL.createObjectURL`
  string through XHR, which CSP governs under `connect-src`. Measured
  live with a `securitypolicyviolation` listener (`connect-src`, `blob`,
  enforce). An interim build added `blob:` to `connect-src` to pass;
  this change removes it again, passing the Blob object itself to both
  pdfjs `<Document>` consumers instead (`SignaturePlacementModal.tsx`,
  and `PageCountIndicator.tsx` via a new `previewBlob` from
  `useLivePreview`), which react-pdf reads through FileReader with no
  fetch, so `connect-src` keeps no `blob:`. The 09-08 smoke test covered
  `@react-pdf/renderer` only, not pdfjs.
- The e2e suite now runs under the production response headers:
  `scripts/serve-out.mjs` mirrors `security-headers.conf` on every
  response, so a CSP that breaks the app fails locally instead of only
  on cloud.gov. A new `tests/e2e/csp-pdfjs.spec.ts` drives both pdfjs
  consumers - the signature placement modal and the position-paper
  page count - under that policy, and `E2E_BASE_URL` runs the same
  specs against a deployed URL as the post-`cf push` check.
- A Windows build of Next 16.3.4 writes a nested route's RSC prefetch
  payload as a DIRECTORY (`out/privacy/__next.privacy/__PAGE__.txt`)
  instead of the FILE the browser requests
  (`out/privacy/__next.privacy.__PAGE__.txt`). Measured 2026-09-09 on a
  Windows build, against `privacy` and `dynamic-forms` (the root-level
  `out/__next.__PAGE__.txt` came out correct). The App Router falls
  back to a hard navigation on a failed prefetch, so the defect never
  showed up while clicking around; the live cloud.gov site, pushed
  from such a build, 404s on those prefetches. `scripts/check-export.mjs`
  (`npm run check:export`) now refuses an export with the defect and is
  wired into both deploy paths - the new "Deploy to cloud.gov" GitHub
  Actions workflow (`.github/workflows/deploy-cloudgov.yml`, builds on
  Linux and pushes with a cloud.gov space-deployer service account, not
  an SSO user) and `.github/workflows/deploy.yml` - plus a hard stop in
  `scripts/deploy-cloudgov.ps1` step 6 for a manual Windows push.

- CI e2e, two failures present since the 2026-09-06 merge and first seen
  green-gated on 2026-09-09: pdf-lib was back on the initial load because
  `useDocumentImport.ts` imported `navmc10132-pdf-load` statically (since
  2026-08-26); it is a dynamic import at the point of use again, initial
  JS 3,310,405 B to 2,862,484 B. And `smoke.spec.ts` read the autosave
  working copy at the pre-1816a37 key `workingCopy`; it now reads the
  per-tab `workingCopy:<sessionId>` key the app has written since
  2026-09-07.

### Security, 2026-09-08

- Response security headers on cloud.gov through the staticfile
  buildpack: a Content-Security-Policy with `frame-ancestors 'none'`,
  X-Frame-Options DENY, nosniff, one-year HSTS, no-referrer, a
  Permissions-Policy denying unused device APIs, and COOP same-origin
  (`public/Staticfile`, `public/nginx/conf/includes/security-headers.conf`).
  Closes the 2026-09-08 review's top finding for that host. GitHub Pages
  cannot set headers; SECURITY.md records the limit. A test guards the
  config against a silent drop.
- Share-link generated passphrase raised from four words to six
  (`ShareLinkDialog.tsx`), about 34 bits to about 51.5 bits against the
  600k-round PBKDF2, and the strength comment corrected. The manual
  password check now rejects a long single-character run.

### Rulings applied 2026-09-07

- P5-5: the 5.d(4) combination cap is the extra-duty maximum the
  imposing grade may award (`extraDutyMaximumFor`: 14 at company grade,
  45 at field grade), not the imposed code's own ceiling.
- P6-8: every save owns its own copy of its attached files
  (`fileCopyForSave`). Deleting a save cascades to its copies alone.
- P9-1: a name or an EDIPI is not CUI on its own; whether a completed
  record is CUI (Privacy) is the user's command's determination.
- P2-7, P7-1, P7-3, P9-2: recorded as accepted risks in
  `docs/RMF_READINESS.md` Section 9. eslint 10 measured as blocked by
  eslint-config-next's plugin set.

- P5-8: a vacation offence dated before the item 6 punishment date
  blocks (V-29). The same date warns under new W-23, "confirm the
  offence followed the imposition", because dates carry no time and the
  suspension runs from the date of the punishment.

## [0.12.0] - 2026-09-07

### Added

- Word export of the same-page endorsement written from scratch
  (`generateSamePageCompositeDocxBlob`). The letter half is built as
  the basic letter and the endorsement half as the bare block, and the
  two are joined in the letter's section with Figure 9-1's rule between
  them, an empty line carrying a 0.75 pt bottom border, so the block
  follows the letter's last line, the continuation header and page
  numbers run on, and Word paginates the pair as one document. When the
  block does not fit under the signature, Word carries it to the next
  page. Measured through LibreOffice: Figure 9-1 lands on one page with
  both signers, as the PDF does. Reverses the 0.10.0 note.
- A same-page endorsement onto an ATTACHED letter exports to Word as
  the endorsement on a page of its own, since Word takes no PDF host,
  and the toast says so. Before this the export was refused outright.
- Counseling Worksheet: a provisional JEPES benchmark under Step 5 for
  Marines in the grades Pvt through Cpl (docs/COUNSELING_JEPES_BENCHMARK_PLAN.md),
  with the MCO 1616.1 Figure 1-2 rubric, the para 3.a band rules as
  suggestions, a Start at 2.5 control, prior marks with a delta, and
  Section VI-A on the record. Hidden for E-5 and above. Descriptors are
  editor-only.
- Counseling Worksheet: the occasion "JEPES evaluation (formerly
  proficiency and conduct marks)", citing MCO 1616.1.

### Fixed

- Counseling Worksheet PDF: a word wider than its cell breaks inside the
  cell; a check label wider than its column wraps under its box; a row
  taller than a page splits across pages with "(continued)" labels
  instead of running through the footer marking.

### Changed

- `generateDocxBlob` is a thin wrapper over `buildDocxParts`, which
  returns the section and any structural sections rather than the
  packed document, so a composer assembles more than one render into
  one file.

## [0.11.1] - 2026-09-06

### Changed

- The Counseling Worksheet prints as a boxed, numbered form (mock-up A
  of the owner's request, 2026-09-06): a title block, ten sections in
  session order, 32 numbered items with the label in the top left of
  each box, check boxes for occasion, life events, component, ICS
  objectives, the six areas and prior-target results, a six-area table
  with a legend, a five-row target table with standard-kind codes, a
  two-signer certification block with signature cells, the handling
  paragraph of NAVMC 2795 para 3005.1.i as the privacy block, PRIVACY
  SENSITIVE top and bottom of every page, and page numbers. Section IV
  follows the occasion: the seven ICS objectives for an initial
  session, the event for an event-related one, the review agenda
  otherwise. No form identifier prints (owner decision). Section bars
  and tables keep together across page breaks.

## [0.11.0] - 2026-09-06

### Added

- Counseling Worksheet, phase 1 of docs/COUNSELING_FORM_PLAN.md, under
  its own "Counseling Worksheets" group (owner decision: not a form, so
  not under Forms). A guided seven-step session in the order NAVMC 2795
  chapter 3 runs one: occasion and timing, who, agenda, the six
  functional areas of MCO 1500.61 para 4.a(1)(d) with the order's own
  definitions as prompts, performance, targets, close and record.
- No hard requirements. Every rule is a suggestion keyed to the
  situation (occasion, life events, grade, component, dates, prior
  targets, area status, targets), with its cite and, where the app has
  enough to act, a one-click action: the computed next-session date
  (NAVMC 2795 para 2001), the ICS objectives still open (2001.1.b), a
  missed prior target carried forward (2001.2.b), open areas marked
  "not this session", life-event subjects (MCO 1500.61 para 4.b(1)(b)),
  the 30-day topics for a lance corporal (2001.3.e), and target count,
  form and due date (4002). Suggestions are dismissible per session and
  show once more on the close step. The compliance panel lists them as
  warnings.
- Targets built as action, object, standard (quantity, quality,
  timeliness, manner), due date and area, read back as one sentence.
- The record: the app's own layout, PRIVACY SENSITIVE top and bottom,
  both EDIPIs, "Strengths and deficiencies" and "Senior's comments" in
  place of the unit worksheet's titles, the Marine's comments as an
  option, two signature lines, and the handling statement of NAVMC 2795
  para 3005.1.i. Grades E-1 through O-6 with warrant officers on the
  corporal-through-colonel interval. PDF only.
- Three templates: Initial Counseling Session (Cpl and above), 30-Day
  Counseling (LCpl and below), Follow-On Session.

## [0.10.1] - 2026-09-06

### Changed

- The "Same-Page Endorsement" template is an appointment letter from
  the commanding officer to a Marine, no Via, acknowledged by the
  Marine in a first endorsement on the same page: two signers, the
  From and To reversed as the no-Via case derives them (owner's
  request, 2026-09-06). Figure 9-1 of the manual stays as a second
  entry under the same option, "Same-Page Endorsement, Figure 9-1
  (manual example)".

## [0.10.0] - 2026-09-06

Phase E.5: the same-page endorsement written from scratch. The
owner's model, stated 2026-09-06: one document, two halves, two
signers. The top half is the letter, signed by its writer. The bottom
half is the endorsement, from the person the letter went to, signed by
the endorser. Figure 9-1 of SECNAV M-5216.5 is that page.

### Added

- The same-page option is now the two-half document. The main sections
  are the letter: unit, identification, From, To, Via, subject,
  references, enclosures, body and signer 1. A new card, "Endorsement
  (second half)", holds the endorsement's level line, From and To,
  remaining Vias, Ser line and date, its own body, signer 2 with a
  delegation line, Copy to, and any references and enclosures it adds,
  lettered and numbered after the letter's (9-2.3, 9-2.4).
- Addressing follows 9-2.2 and the figure until edited. With a Via
  chain, the first Via endorses: From is the first Via, To stays the
  letter's addressee, the remaining Vias carry forward. With no Via,
  the addressee endorses back to the writer. A button derives again
  after an edit. Endorsing back to the writer carries a warning citing
  9-1, since that paragraph says not to reply to a routine letter by
  endorsement; approving a request this way is common practice, so it
  is not blocked.
- The render draws the letter, draws the endorsement as the block, and
  composes the two with the Figure 9-1 rule between them, in the
  preview, the export, the companion and package assembly. When the
  endorsement does not fit, it goes to a new page with the SSIC, the
  subject and the "on ..." line restored, the letter in reference
  style derived from the top half. The fit line sits in the
  endorsement card.
- A received letter still attaches as a PDF. Then it is the top half,
  the letter sections hide, and the endorsement card is the whole form.
- The "Same-Page Endorsement" template is Figure 9-1 as one document:
  the NAS Meridian letter of 22 Apr 15 signed G. L. SLAUGHTER, JR, and
  the first endorsement of 23 Apr 15 signed R. L. GABEL.
- Documents saved before this release kept the endorsement in the main
  fields. They migrate on load: the endorsement moves into its card and
  the letter sections open empty for the letter.
- `src/lib/same-page-composite.ts` and its tests: the derivation, the
  two render contexts, the migration, the rules, and the render of
  Figure 9-1 measured with both signers on one page and the fallback
  on two.

### Changed

- Word export is not offered for the two-half document, since Word
  takes no PDF host and the DOCX emitter renders one document. The
  export says so.

## [0.9.2] - 2026-09-06

### Fixed

- A same-page endorsement whose composition onto the attached letter
  failed (the pdfjs worker did not load, the attached file is not a
  readable PDF) kept the last render on screen with no word from the
  card, so a page of its own passed for the endorsed document. The
  card now reports the failure and its message, and says the preview
  is the last render that succeeded.

## [0.9.1] - 2026-09-06

### Added

- Figure 9-1's rule. The figure draws a horizontal rule between the
  basic letter's last line and the first endorsement's identification
  block, the full width of the text. The text of 9-2 does not mention
  it; the app's owner ruled on 2026-09-06 that the figure governs. The
  composer now draws the rule on every composed page, one line below
  the letter's last line and one line above the endorsement's first,
  across the text width at three quarters of a point. That covers the
  attached-letter preview and export and package assembly, which share
  the composer. A same-page endorsement on a page of its own carries no
  rule, since there is no letter above it. The measured E.1 test reads
  the stroke back off the composed page.

## [0.9.0] - 2026-09-06

Phase 1 of docs/INTERSERVICE_TRANSFER_DD368_SPEC.md: DD Form 368,
Request for Conditional Release, as a form option.

### Added

- "Conditional Release (DD 368)" under Forms. Five sections follow the
  form's own: Section I item 1 (the member), items 2 to 4 (recruiter
  and acknowledgement), Section II (approval or disapproval), Section
  III (notification of enlistment or appointment) and Section IV
  (remarks). The pay grade in 1.b decides whether the officer's tender
  of resignation (3.b) or the enlisted discharge acknowledgement (3.c)
  applies, so the 3.b blanks print for an officer only. The empty
  state names the six member-side required fields.
- The render: the form's two faces from its own artwork (AUG 2011
  edition updated 20241126) with the values placed at the printed
  labels, an X in the item 5 box marked, and the remarks on the
  reverse above the Privacy Act statement. The supplied edition has no
  fillable fields, so this is the preview and the export until the
  fillable blank is available; then the official-form export fills it
  by field name and this stays the preview and the fallback, the NAVMC
  10922 arrangement.
- Validators from the form's instructions, each cited: dates in YYMMDD
  (block), names in Last, First, Middle Initial order (warn), Service
  and component from the twelve short titles (block), a ten-digit
  EDIPI (block), a classifiable pay grade (block), ZIP codes (warn), an
  approval's valid-until date (block), a disapproval's reason in
  Section IV referencing item 5.b (block), a valid-until date without
  an approval (warn), the officer's resigned-from component against
  item 1.d (warn), and a release into the member's own component
  (block, item 3.a).
- A sample template, "Conditional Release (DD 368), sample", with
  Section I filled for a Marine sergeant requesting release to the
  Navy Reserve. Sample data, replace before use.
- `tests/dd368.test.ts`: the vocabulary, every validator, the
  registration, the printed-value rules and the render measured by
  item position.

## [0.8.1] - 2026-09-06

Audit of the same-page endorsement chain (0.6.1 to 0.8.0) and the
analysis for the next form option.

### Added

- A browser test for the chain against the built export:
  `tests/e2e/same-page-endorsement.spec.ts` picks the same-page option,
  loads Figure 9-1's first endorsement from the templates picker
  filtered to that option, attaches a short letter built in the test,
  reads the fit line, exports the PDF and reads the composed page back
  off disk: one page, the letter's own lines above, the endorsement
  line below the letter's signature, zero console errors. It runs in
  the e2e job with the smoke and axe suites.
- `docs/INTERSERVICE_TRANSFER_DD368_SPEC.md`: analysis of DD Form 368
  and MCO 1001.65 enclosure (4), the item-by-item data model and value
  rules of the form, what the order adds for an officer transferring
  into the Marine Corps, a design for a "Conditional Release (DD 368)"
  option with an endorsement recommendation grade and three inbound
  templates, the four decisions the build needs, and the phases.

### Fixed

- The endorsement details card now says when the attached letter cannot
  be read: a PDF missing from this browser's store (another browser,
  cleared storage, an imported .nldp or a share link) or a library
  letter since deleted. Before, the card showed the file name with no
  status while the preview and the export quietly fell back to the
  endorsement on a page of its own.

## [0.8.0] - 2026-09-05

Phase E.4: the same-page endorsement on its own page, and the two
endorsement templates taken from Figure 9-1 of SECNAV M-5216.5 and
kept apart in the picker.

### Changed

- A same-page endorsement with no letter attached now previews and
  exports as a page of its own: letterhead, seal, the identification
  block in its usual place, page numbering as any letter, with the
  9-2.1.a omission still taken, so the endorsement line reads FIRST
  ENDORSEMENT alone and there is no Subj line. The bare block, with no
  letterhead and no page number, is what the composer draws onto the
  signature page of the letter being endorsed (Figure 9-1), and it is
  rendered only when a letter is attached or the package is assembled.
  A render-time flag carries that instruction; it is never saved.
- The Word export of a same-page endorsement is the page, letterhead
  included. Word takes no PDF host, so there is no block to export.
- The "Same-Page Endorsement" template is Figure 9-1's first
  endorsement: Ser 019/870 of 23 Apr 15, from Commander, Sea Based
  Anti-Submarine Warfare Wing, Atlantic, via Commander, Naval Air
  Force, U.S. Atlantic Fleet, to Commander, Fleet Forces Command, the
  figure's own paragraph, signed R. L. GABEL, copy to NAS Meridian
  (Code 11).
- The "New-Page Endorsement" template is Figure 9-1's second
  endorsement: 5216, Ser N72/420 of 28 Apr 15, "SECOND ENDORSEMENT on
  NAS Meridian ltr 5216 Ser 11/273 of 22 Apr 15", the subject repeated,
  enclosure (2), the figure's two paragraphs, signed J. T. CHILDRESS by
  direction, copy to the prior endorser and the originator (9-2.5).
- Template index entries name the picker option they belong to. The
  same-page template shows under "Same-Page Endorsement" and the
  new-page template under "Endorsement"; picking either from the other
  option switches the option first, the way every cross-type template
  pick does.

## [0.7.0] - 2026-09-05

Phase E.3: the letter being endorsed. SECNAV M-5216.5 9-1 puts a
same-page endorsement on the signature page of the basic letter or the
preceding endorsement, and Figure 9-1 draws it there: below the
signature, under that page's own letterhead and seal. The endorsement
adds no letterhead of its own. Until now the app could only show the
block alone, floating at the top of a blank page, because it had no
letter to put it on. Now the drafter attaches the letter and the
preview and the export show the page Figure 9-1 shows.

### Added

- "Letter being endorsed" under Endorsement Details for a same-page
  endorsement. Attach the signed letter as a PDF, or pick a letter from
  the library. An attached PDF is kept in the browser's file store the
  way enclosure files are, follows the document when it is saved, and
  is offered again when the draft is reopened. A library letter is
  rendered through its own export pipeline when the endorsement is
  previewed or exported.
- The endorsed document. With the letter attached, the preview and the
  PDF export are the letter with the endorsement on it: composed onto
  the signature page two lines below its last line when 9-1's fit test
  passes, and, when it does not, appended as a new-page endorsement
  numbered after the letter's pages with the SSIC, the subject and the
  "on ..." clause restored, which is the assembly Figure 9-1 shows for
  its second endorsement. The details card and the export toast say
  which happened and on which page.
- `src/lib/same-page-host.ts`, the resolver and the renderer, pure
  over bytes and callbacks like the composer under it, with tests that
  measure both branches against rendered geometry.
- An endorsement opens as a FIRST endorsement unless a level is
  already set, so the endorsement line is present from the first
  render.

### Changed

- The placement radio is gone from Endorsement Details. Placement is
  chosen in the document-type picker since 0.6.2, and one control for
  one setting is enough. The 9-2.1.a omission checkbox stays.
- The same-page export warning fires only when no letter is attached,
  and now says how to attach one.
- Signature fields are drawn on the block's own page coordinates, so a
  composed same-page endorsement does not carry them onto the letter's
  page. The block alone still takes them.

## [0.6.2] - 2026-09-05

The same-page endorsement as its own option. 0.6.0 put the two
placements of M-5216.5 9-1 behind a radio inside the endorsement's
details, so a drafter picked "Endorsement" and then found the
placement further down the form. The picker now offers the two forms
side by side. The document type underneath is unchanged: the schema,
the emitters, the validators and every saved document still carry one
endorsement type with a placement field, so nothing written before
this release reads differently.

### Added

- "Same-Page Endorsement" in the sidebar, the command palette and the
  header above the form, listed directly after "Endorsement". Picking
  it sets the endorsement type with same-page placement and the
  9-2.1.a omission; picking "Endorsement" sets new-page placement. The
  selected option follows the form, so a document loaded with
  same-page placement highlights the same-page option, and the
  placement radio in the endorsement details stays in step with the
  sidebar.
- `src/lib/document-type-options.ts`, the one mapping between picker
  ids and form fields, with tests in both directions.
- The sidebar's type buttons carry `aria-pressed`, so a screen reader
  announces which type is selected.

### Changed

- The endorsement type's description now reads "on a page of its own",
  since the same-page form has its own entry.
- The "New-Page Endorsement" template's sample body no longer ships a
  subdivision with one member. Its sub-paragraph (a) had no (b) and its
  (1) had no (2), so the template opened with the compliance banner red
  on the rule it is meant to illustrate.

## [0.6.1] - 2026-09-05

A template for the same-page endorsement 0.6.0 added. The library's
endorsement entry ships the new-page form only, so a drafter who wants
the 9-1 form has to open that template, change the placement and take
the 9-2.1.a omission by hand, three steps for the form the manual
says to use whenever the endorsement fits.

### Added

- "Same-Page Endorsement" in the template library, listed next to
  "New-Page Endorsement" under the endorsement type. It opens with the
  same-page placement set, the 9-2.1.a omission taken, a FIRST
  endorsement line, and a two-paragraph body, the first "Forwarded,
  recommending approval." It adds no references or enclosures of its
  own. The subject and the basic letter reference stay filled, because
  the block does not print them but the fallback to a new page does.
- `tests/template-same-page-endorsement.test.ts`. Reads the shipped
  file, merges it over a form the way the loader does, and checks the
  placement fields survive, the schema accepts the result, and the
  rendered block composes onto a short letter's signature page without
  adding a page.

## [0.6.0] - 2026-09-05

Phase E.1 of the 2026-09-05 UX and policy plan: the same-page
endorsement. Paragraph 9-1 of SECNAV M-5216.5 says that if the
endorsement "will completely fit on the signature page of the basic
letter or the preceding endorsement", it goes on that page, and if not
it goes on a new page. The app offered the new-page form
only, so every endorsement, short ones included, started a page of its own
and pushed the page count of the package by one. The fit is a
measurement, not a preference, and this phase makes the app take it.

### Added

- Endorsement placement. An endorsement carries a placement of new page
  or same page. Same page draws the endorsement onto the signature page
  of the document it endorses when it fits there, which is the test
  9-1 states. Unset placement reads as new page, so every saved
  document, .nldp package and share link keeps the placement it was
  written with.
- The same-page block. A same-page endorsement renders with no
  letterhead, no seal, no page number and no continuation header,
  because the page it lands on already carries all four. Figure 9-1
  gives the order: identification symbols flush right, a blank line,
  the endorsement line at the left margin on the second line below the
  date line (9-2.1.a), From, To, Via, the body, the signature four
  lines below the last line of text (7-2.14), and Copy to on the second
  line below the signature (7-2.15.b).
- The 9-2.1.a omission, on by default. When preparing a same-page
  endorsement, as long as "the entire page will be photocopied", the
  SSIC, the subject and the basic letter's identification symbols are
  omitted. With the omission taken, the identification block is the
  Ser line and the date alone, the endorsement line reads FIRST
  ENDORSEMENT with nothing after it, and there is no Subj, which is
  what Figure 9-1 draws. A checkbox clears the omission and the SSIC,
  the subject and the "on ..." clause come back.
- `src/lib/same-page-endorsement.ts`, the fit arithmetic, pure over PDF
  bytes. It reads the last line of content on the host's last page, the
  extent of the block's text, and composes the two when the block plus
  two blank lines clears the one inch bottom margin. The browser, the
  headless companion and the tests run the same code, and the PDF
  engines load on demand so the module costs the first load nothing.
- Package assembly measures and reports the fit. A same-page member is
  composed onto the member before it; when it fits it adds no page and
  the next member continues from the host's count, and the dialog says
  which page it landed on. When it does not fit it exports as a
  new-page endorsement with the SSIC, the subject and the "on ..." line
  restored, which is Figure 9-1's second endorsement, and the dialog
  and the export toast say so. Two package rules follow: a same-page
  endorsement as the first member fails, because there is no signature
  page under it, and an unmeasured same-page member warns.
- A warn on the single-document export. Placement is settled against a
  page that is not present when the endorsement is exported by itself,
  so the export gate reports that the file is the block only and cites
  9-1. It does not refuse: the block is the right file to hand a
  drafter who will add it to a signed page.

### Changed

- The document type is named Endorsement rather than New-Page
  Endorsement, and described as forwarding correspondence on the
  signature page when it fits, or on a new page. The landing card, the
  template and the guidance entry follow.
- The Page Numbering inputs are hidden for a same-page endorsement,
  which adds no page and so has none to number. The Identifier
  Sequencing inputs stay: 9-2.3 and 9-2.4 apply to added references and
  enclosures under either placement.

### Decisions

- No horizontal rule between the basic letter and the endorsement.
  Figure 9-1 draws one, and the text of 9-2 prescribes none. The
  figure's rule separates two documents printed on one illustrated
  page, so nothing is drawn.
- Two blank lines between the host's last line of content and the
  block's first, the spacing the manual uses wherever it says "on the
  second line below". Measured on the golden fixture letter with a two
  paragraph body: last content baseline 339.43 pt, so 267.43 pt of the
  page remain above the one inch margin. The shortest endorsement block
  measures 220.79 pt from its Ser line to its Copy to entry, is placed
  with its first line at 311.83 pt, and ends at 91.04 pt, clear of the
  bottom margin by 19.04 pt. The same fixture with its full body ends
  146.24 pt up, leaving 74.24 pt, which is the everyday case 9-1 sends
  to a new page. Keeping the identification costs the block 41.40 pt
  (262.19 pt in all); Courier measures 218.94 pt.
- Text within the bottom margin band is not content. The page-number
  footer, the classification banner and the distribution statement all
  sit there, so the last line the fit measures against is the lowest
  baseline above one inch.

## [0.5.10] - 2026-09-05

Renderer 4.9.0, and the test harness it broke. The owner merged the
Dependabot bump of `@react-pdf/renderer` from 4.5.1 to 4.9.0 (#59) and
the main deploy went red: forty-six PDF layout tests read an empty text
layer. The app itself was never wrong. Every Playwright path passes
against the built export on 4.9.0, and every golden snapshot matches to
the point, so the new renderer lays out the same letter.

### Fixed

- The twelve PDF layout suites run under the Node test environment
  instead of jsdom. 4.8 replaced the `@react-pdf/pdfkit` fork with
  upstream pdfkit, and under jsdom the seal PNG, a Node Buffer, fails
  pdfkit's `instanceof Uint8Array` check against jsdom's own global and
  is handed to `fs.readFileSync` as a path, while the deflate streams
  come out with headers pdf.js rejects ("Bad FCHECK"). Under the Node
  environment, where the companion and the same-page tests already run,
  the same renders produce valid streams and full text. None of the
  twelve suites ever touched the DOM. Resolver aliases and export
  conditions were tried first and changed nothing, since the fault is
  the realm, not the build selected.
- No snapshot moved. The basic-letter PDF and DOCX goldens, the
  continuation header, the signature offsets, the directive ladders and
  the copy-to spacing all measure the same on 4.9.0 as on 4.5.1.

## [0.5.9] - 2026-09-05

Phase D.8 of the 2026-09-05 UX and policy plan: first run and the
accessibility close-out. The app opened on a scrollable catalogue of
every warning it emits, then on a blank preview rectangle under a red
compliance strip, and the required SSIC field took no keyboard
input at all. This phase is the brand-new join's first ten
minutes and the assistive-technology surface underneath it.

### Changed

- First run is a short consent modal. What the drafter acknowledges
  stays on screen and stays word for word: the responsibility statement
  and the no-warranty terms are the same strings as before, unedited.
  The four sections of contextual warnings move behind "Read the full
  guidance", an expander which carries them in the same words.
- The nine form section headers are heading elements. Unit Information,
  Header Information, Via, References, Enclosures, Body Paragraphs,
  Closing Block, Distribution and Copy To were plain divs, so a
  screen-reader user had no way to move through the editor by heading.
  Every form section card in the editor now renders an h3, one level
  under the document-type h2 above the form, and the visual style is
  unchanged. `CardTitle` takes an `as` prop to make that possible.
- The SSIC picker and the dictionary auto-suggest are WAI-ARIA
  comboboxes. Both were plain div lists selecting on `onPointerDown`
  alone, with no role, no expanded state and no keyboard path to an
  option. Each input now carries role combobox, `aria-expanded`,
  `aria-controls` and `aria-activedescendant` over a listbox of options;
  arrow keys move with wrap at both ends, Enter selects, Escape closes,
  and a click selects as well as a pointer down. SSIC is required on
  every naval letter and the picker is the only lookup, so this was the
  required field no keyboard-only drafter reached.
- Five visible form controls gained an accessible name. The Header Type,
  Body Font and Header Color selects carried labels with no association,
  so a screen reader announced three buttons with no name; each label
  now points at an id on its trigger. The sidebar search and the SSIC
  search were named by their placeholder, which disappears the moment
  anything is typed.
- The icon buttons in the editor chrome are 44 px on a phone. The audit
  counted 49 targets under 44 px tall at 390 px, Undo and Redo among
  them at 32 by 32. A minimum height and width below the sm breakpoint
  raises the header actions, the mobile menu button, the paragraph
  controls, the unit info controls and the sidebar clear-search button,
  and leaves desktop density where it was.
- The two aside landmarks carry names, "Document types and search" and
  "Live preview", so a screen reader tells them apart.
- The shipped example package moves to `public/examples/` so the app
  serves it, and its data was corrected until the validators pass it
  clean: the SSIC is the training code 1500 rather than 0000, the
  originator's code is filled, the signature line drops the rank per
  7-2.14, both references are cited in the text per 7-2.10, and the
  undefined PT acronym is spelled out.

### Added

- A "Start from a filled example" card on the landing page. It loads the
  shipped example package through the same fetch, parse and import path
  the File menu uses for a .nldp off disk, and lands in the editor with
  the compliance banner clear. The first run taught the warning system
  and never showed a letter.
- An empty state in the preview. A chosen type with nothing typed showed
  a blank grey rectangle; it now names the required fields of that type,
  read out of the same document-type definition the schema validators
  run against, with the pre-filled date marked done and a line about the
  body paragraph and the signature name. On a basic letter the six are
  SSIC, Originator Code, Date, From, To and Subject.
- An axe pass in the e2e suite. `@axe-core/playwright` scans the landing
  page and a basic-letter editor at 1280 and 390 px and fails on any
  serious or critical violation. It found three unnamed buttons and one
  landmark collision, all fixed above, plus eight contrast failures in
  the persistent header and footer which belong to the theme rather than
  to this phase. Those eight are recorded with their measured ratios in
  `docs/SECTION_508_FINDINGS.md` and the header and footer are excluded
  from the gate until the palette decision is made.
- Component tests for the consent modal, the example card and the
  example's compliance, the preview empty state, the heading structure
  queried by role, and the keyboard behaviour of both comboboxes.

### Removed

- `src/components/ModernParagraphEditor.tsx` and
  `src/components/ui/SimpleCombobox.tsx`, orphaned with zero referencing
  modules. Neither was ever mounted, and the bundle is unchanged by
  their deletion.

## [0.5.8] - 2026-09-05

Phase D.7 of the 2026-09-05 UX and policy plan: reuse for the daily
driver. The admin corporal drafting the same three letters weekly is why
the template library exists, and the audit measured what reached that
person. 69 templates ship. From a basic letter the picker read "Standard
Templates (1)", because it filtered to the current document type with no
control on screen and no way to clear it. The library empty state named
Save Draft without offering it. The command palette had answered
Ctrl+K since it shipped with nothing anywhere naming the key. And the
import pipeline read Word and PDF files only, though its extraction step
was already separate from its file reading.

### Fixed

- Every template is reachable from every document. The picker carries a
  "Matches this document type" chip, on by default when the current type
  has templates of its own and off when it has none, so a type with
  nothing of its own opens on the full index rather than on an empty
  list. A label beside it states the filter and the count, "Showing 12
  of 69, filtered to basic", and each card is badged as a match or as a
  switch to its own type. The hard filter at `useTemplates.ts:79-81` is
  gone. `templateMatches` stays pure and takes the document type only
  while the chip is on, so the count the label prints and the list the
  dialog renders come from one predicate.
- Picking a template of another document type switches the type first,
  through the same `handleDocumentTypeChange` the sidebar uses. Loading
  the template alone set `formData.documentType` from the template's own
  payload and skipped the type change, so an MCO or a staffing paper
  arrived under its own type with a basic letter's single empty
  paragraph instead of its paragraph template. On a document which
  already holds body text or any of the SSIC, subject, From or To
  fields, the switch asks first, the same `window.confirm` Clear Form
  and paragraph deletion use.
- The library empty state offers the action it names. "No saved
  documents yet. Use File, Save Draft." gains a "Save this document now"
  button on the same Save Draft path the File menu calls. It is held
  back on an untouched document, where saving would file an empty draft
  under "Untitled", and it never appears over a search which matched
  nothing.

### Added

- A command palette hint in the header: the word Commands and a `kbd`
  printing the shortcut, Ctrl K on Windows and Linux and Cmd K on macOS,
  matching the modifiers the palette's own listener reads. Clicking it
  opens the palette, so a pointer or a touch screen reaches R8 for the
  first time. The label resolves after hydration, so the static export's
  markup and the first client render agree.
- Paste-to-import (roadmap R11). File, Paste Text to Import opens the
  import modal on a paste box beside the Word and PDF entry. Pasted text
  is normalised by `linesFromText`, the same normaliser the .docx and
  .pdf extractors run over their own output, then goes through the same
  `docTypeDetector` and `correspondenceParser` calls and lands on the
  same review-fields step. `useDocumentImport` gains `importFromText`
  and `startPasteImport`, and the detect-parse-review half of the file
  path is now one function both sources call. Blank text is refused
  rather than opening an empty review.
- Tests for the filter on and off with the counts either way, the picker
  chip and its label, the card badges and the type carried back with a
  pick, the library empty-state action and the two states holding it
  back, the shortcut label on both platform families and the hint
  rendering, and a pasted basic letter parsing into From, To, Subj,
  SSIC, two Via lines, two references, two enclosures and two body
  paragraphs, from the fixture the parser tests use.

## [0.5.7] - 2026-09-05

Hold zod at 4.4.3. The weekly dependency group (#49) raised the
initial-load JavaScript from 2,556,529 B to 2,666,990 B. A source-map
attribution of the eighteen initial chunks before and after the merge
puts 83,410 B of the 105,465 B package delta on zod 4.4.3 to 4.5.4,
which added a schema-compilation engine to the classic import path the
app uses in every schema. Nothing in the app asked for it, and the
hardening program spent five PRs removing less. The report is at
`docs/audits/2026-09-05/bundle-attribution.md`.

### Changed

- `zod` is an exact pin at 4.4.3 with the reason recorded in
  `package.json`, and Dependabot ignores it, the same treatment as
  `pdfjs-dist` and `mammoth`. The other thirty-two updates in the group
  stay. Every consumer in the tree (`@hookform/resolvers`, the MCP SDK,
  the eslint react-hooks plugin) accepts 4.4.x, so the lockfile dedupes
  to one copy.
- Lifting the hold means either a `zod/mini` migration of the schemas,
  which does not pull the compiler, or a later zod release which makes
  it opt-in. Recorded under "Later" in the UX and policy plan.

## [0.5.6] - 2026-09-05

Phase D.4 of the 2026-09-05 UX and policy plan: messages that teach the
rule, and gates that hold. Three things the validators were doing wrong.
They cited a TypeScript path where a paragraph of the manual belongs.
Four items on the SECNAV M-5216.5 2-19.b proofreading list reported a
pass with no measurement behind them, one of them asserting a 1 inch top
margin the generator does not produce. And `block` severity, documented
as "export must refuse", was enforced in exactly one place, the signature
ceremony, so the PDF and DOCX downloads and the batch generator shipped a
document the app had already judged non-compliant.

### Changed

- Schema-field messages state the requirement and cite the paragraph it
  comes from. "SSIC fails its document schema", cited to "Basic Letter
  schema (src/lib/schemas.ts)", now reads "An SSIC is required on every
  naval letter" against 7-2.3.a(1), with the detail carrying what the
  manual asks for. The map covers the required header fields for both
  branches: SSIC, originator's code and date as the three parts of the
  sender's symbol (7-2.3.a(1) to (3), with the date formats at 2-16),
  From (7-2.6.a), To (7-2.7.a), Via (7-2.8.a), Subj (7-2.9.a) and the
  signature line (7-2.14.a(1)); and for a business or executive letter
  the same three identification symbols in the upper left (11-2.1.a to
  .c), the inside address (11-2.2.a) and the signer's name (11-2.9.a(1)).
  A field outside the map cites its document type's own authority. No
  message names a file in this repository. Issue ids are unchanged.
- The four hardcoded passes in the proofreading panel either measure or
  say they do not. Margins (b.(2)) and the header margin (b.(10)) report
  the generator's real figures: 0.61 inches at the top by the recorded
  2026-06-10 ruling against the 1 inch at 7-2.1, 1 inch at the sides and
  bottom, and 2 inches at the sides in Short Letter mode, which is the
  allowance at 12-4.2.b. Paragraph numbering (b.(6)) measures the
  paragraph level ladder and warns when a document opens below level 1 or
  skips a level, which leaves the app generating a designator figure 7-8
  has no reading for. Page numbers (b.(3)), paragraph alignment (b.(5))
  and the footer margin (b.(11)) report as manual items with what to
  check by eye, because the geometry they ask about lives in the PDF
  component rather than in the values the checklist reads.
- The proofreading panel passes the real Via addressees into the
  validators. It passed an empty array, so every rule which reads a Via,
  the window-envelope block at figure 7-3 among them, was inert in that
  surface and the drafter met the refusal for the first time at the
  export gate.
- A blocked export opens the compliance dialog instead of a native
  `alert()`. The SECNAV five page cap reports there too. Each issue which
  belongs to one field carries the field name, and the dialog gives it a
  jump-to-field action which scrolls the field into view and focuses it.
  The header form marks every field wrapper for the lookup.
- The reference re-lettering fixer letters a list from the same starting
  letter the validator reads. On an endorsement continuing the basic
  letter's sequence at (c), per 9-2.3, it used to walk from (a) and
  reletter a correct list into a wrong one.

### Added

- Subject line rules at warn severity. An acronym in the subject line is
  reported against 7-2.9.a and 12-3.2.c(4), which allow an acronym in the
  text once it is spelled out but never in the subject or the title. A
  token is reported only when the military dictionary carries it as an
  abbreviation and only at three letters or more: the whole subject is
  upper case by format, so flagging every capitalised word would flag
  every subject ever written. The dictionary arrives as an argument, the
  way the first-use rule takes it, so the table stays off the initial
  load. Terminal punctuation is reported against figure 7-1, which writes
  the subject in normal word order with all letters capitalised and no
  punctuation.
- An enclosure-order rule against 7-2.11.a, "List enclosures in the
  enclosure line in the order they appear in the text". It mirrors the
  reference-order rule at 7-2.10.a and carries the same severity, and it
  reads an endorsement against the numbering it continues (9-2.4), so a
  list starting at enclosure 3 is checked against 3 and 4.
- A warning when a naval signature line carries a rank or a grade.
  Paragraph 7-2.14.b lists four forms, name, name and title, name and
  title with "Acting", and name with "By direction", and none of them
  carries a rank. The Marine abbreviations come from the app's own rank
  table, with the other services and the pay grades added beside it.
- `getExportBlockers` gates the PDF and DOCX download paths and the batch
  generator, which is where the documented refusal was missing. The batch
  gate runs over the template, since the window-envelope controls, the
  addressee counts and the classification are all template state a merge
  row cannot change.
- Tests for every rule above, for the four proofreading statuses, for the
  endorsement re-lettering fixer, for the dialog's jump-to-field action,
  and for the download and batch paths refusing a blocking document and
  proceeding on a clear one.

## [0.5.5] - 2026-09-05

The spell check stops crying wolf. The paragraph editor carried its own
English dictionary, a hand-typed list of 341 words, and reported every
word outside it as unknown. On the forty-eight word paragraph the UX
audit sampled, the pass produced six false positives and zero true
positives, among them "approval", "third", "eighty-two", "sourced" and
"organically". A bar which is wrong six times out of six teaches the
drafter to ignore it. English spelling is now the browser's job, and the
custom pass keeps the one rule the browser has no view of: SECNAV
M-5216.5 paragraph 2-17.c, spell an acronym out at first use and put the
acronym in parentheses.

### Changed

- The paragraph textarea carries `spellCheck={true}` and `lang="en-US"`
  explicitly, so the platform dictionary underlines misspellings in the
  text where the drafter is typing and offers the platform's own
  corrections. The shadcn `Textarea` sets no such attribute, so the
  behavior rested on a browser default until now.
- `useSpellCheck` reports acronym suggestions and nothing else. A token
  has to be written the way the acronym table spells it before it
  matches, so lowercase prose draws no suggestion, and an acronym the
  paragraph already spells out with the expansion in parentheses is left
  alone.
- `SpellCheckBar` is labelled "Acronyms" and reads as reference material
  rather than a warning. The alert icon and the amber warning color are
  gone, the tooltip gives the expansion to write, and the bar stays
  hidden when it has nothing to show. The per-word dismiss still works.
- One place per rule: the document-level checker in
  `src/lib/acronym-validators.ts` is unchanged and stays the only place a
  first-use violation is reported, because first use is a property of the
  whole document and a single paragraph has no view of it. The per-paragraph
  bar states no rule and cites no policy. It supplies the expansion to
  write, which is the material the drafter needs to satisfy the rule.

### Removed

- The `COMMON_ENGLISH` allowlist and the `unknown` branch of the custom
  pass, along with the `unknown` member of `SpellIssue`. Initial-load JS
  drops 3,940 bytes, from 2,554,573 to 2,550,633.
- The military word set load from `useSpellCheck`. The set is a flat list
  of recognized terms with no record of a preferred spelling, so it
  supports an allowlist and no correction, and the allowlist it fed is
  gone. `loadMilitaryWordSet` stays in `src/lib/reference-data.ts` for
  other callers, and the word set is no longer fetched while a drafter
  edits a paragraph.

## [0.5.4] - 2026-09-05

Phase D.5 of the 2026-09-05 UX and policy plan: civilian letter
layout. The business letter and executive correspondence share one
render branch, and five of its geometry rules departed from SECNAV
M-5216.5 chapters 11 and 12. Every position below was measured by
rendering both emitters through `extractPdfTextLayout`, the helper the
audit used, at 12 point Times on letter paper with one inch side
margins. One line is 13.8 points.

### Fixed

- Business-letter identification symbols block at the upper LEFT
  (11-2.1, Fig 11-2). The SSIC, the originator code and the date
  measured x=460.3pt in the preview and sat in a right-anchored table
  in the export. Both now start at x=72.0pt, the left margin. The
  window-envelope variant keeps the right anchor, which is where Fig
  11-4 sets those symbols so they clear the address window. Executive
  correspondence keeps its right block: chapter 12 states no placement
  for it and Fig 12-2 shows the date to the right.
- The signer's name renders in capitals on the civilian branch
  (11-2.9.a(1)). The preview printed "j. q. public" as typed while the
  export and the naval branch both capitalised it.
- Main paragraphs indent half an inch. 11-2.6 indents a main paragraph
  "four spaces (or set margin at half inch)" and 12-3.2.c(2) has "Each
  paragraph must be indented 1/2 inch". The preview measured x=72.0pt,
  no indent at all, because react-pdf reads `textIndent` on the Text
  node and ignores it on the enclosing View. The first line now starts
  at x=108.0pt and the wrapped line returns to x=72.0pt. The DOCX
  first-line indent moves from 360 twips to 720. The old quarter inch
  cited the "eight spaces" of Fig 11-1, which governs subdivisions.
  Subdivision indents are unchanged.
- The complimentary close sits on the second line below the text
  (11-2.8, 12-3.4) and the name on the fourth line below the close
  (11-2.9.a, 12-3.2.e(3)(a)). Measured on a business letter before:
  last body line y=441.4, close y=400.0, a gap of 41.4pt or three
  lines. The name measured y=317.2, 82.8pt or six lines below the close. After:
  close y=413.8 at 27.6pt or two lines, name y=358.6 at 55.2pt or four.
  The executive letter moves the same two lines. The enclosure line
  stays on the second line below the signature line (11-2.10.a), and
  the DOCX already spaced both correctly, so the two surfaces now agree.
- Business-letter enclosure entries are numbered (11-2.10.a, "number
  and describe them briefly"): "(1) Widget report", "(2) Cost sheet".
  Chapter 12 states no enclosure-line form, so the executive letter
  keeps its plain list.

### Added

- Eleven cases in `tests/emitter-parity.test.ts` pinning the five rules
  on the business letter and the executive letter across both emitters:
  identification-block position, capitalised name, first-line indent
  and wrapped-line return, the close and name line offsets, and the
  numbered enclosures. Line offsets are asserted as measured points in
  the PDF and as counted blank paragraphs in the DOCX.
- A no-change assertion for the DLA business letter. The DLA plan makes
  the DLA ruleset a separate, parallel ruleset under the DLA
  Correspondence Manual, so it does not move with chapters 11 and 12.
  Every block this phase touches already excludes the DLA types, and
  the case pins the pre-D.5 measurement: date at x=460.3 y=675.2, body
  at the left margin, subdivision at x=108.0, the attachment line above
  the body, the close at x=306.0 with the name six lines below it.

## [0.5.3] - 2026-09-05

Phase D.3 of the 2026-09-05 UX and policy plan: endorsement
correctness. SECNAV M-5216.5 9-2.3 has an endorser "assign a letter to all
references you add by continuing the sequence of letters from the basic
letter and previous endorsements", and 9-2.4 says the same of enclosure
numbers. Both emitters honoured the continuation. The validator did
not, and the two emitters disagreed on which documents it applies to.

### Fixed

- A correct FIRST endorsement whose references continue the basic
  letter at (c) and (d) reports nothing. `validateReferences` takes the
  starting letter and letters the list from it, so the cited-not-listed,
  listed-not-cited and first-citation-order rules read the list the
  drafter sees. Before this the same endorsement drew five failures in
  the compliance dialog: `ref-not-cited-a`, `ref-not-cited-b`,
  `ref-cited-not-listed-c`, `ref-cited-not-listed-d` and
  `ref-citation-order`. Five wrong failures on a right document teach a
  drafter to close the dialog unread.
- The Word export applies the starting reference letter and the
  starting enclosure number only to an endorsement, which is the rule
  the preview already applied. A stale starting letter of "c" on a
  basic letter, as a saved draft or a shared link carries, lettered
  Word (c) and (d) against a preview reading (a) and (b).
- The 27th reference letters as (aa) in the preview, in the Word export
  and in the validator. The emitters walked character codes from the
  starting letter and printed "{" past (z), where the validator and the
  package assembler read "aa". The walk now lives in one module,
  `src/lib/reference-letters.ts`, and all three call it. The preview's
  reference-letter column widens by one character for a two-letter
  reference, which react-pdf used to wrap to "(-" and "aa)".

### Added

- A warning when an endorsement carries enclosures and still starts
  their numbering at 1, citing 9-2.4, and the matching warning when an
  endorsement lists references and still starts their lettering at (a),
  citing 9-2.3. Both stay at warn severity rather than fail: a basic
  letter which listed no references leaves its first endorsement
  starting at (a) correctly, and the same holds for enclosure 1.
  `runLetterValidators` reads the enclosure lines from its options
  argument, and the editor and the proofread panel both supply them.

## [0.5.2] - 2026-09-05

Phase D.2 of `docs/UX_POLICY_PLAN_2026-09.md`: the editor is usable at
every width and honest about saving. No change to any exported document.

### Fixed

- The paragraph body takes keyboard focus and text without a mouse
  click. It was a plain div with a click handler, and no textarea
  existed in the page until a pointer landed on it, so the primary input
  of the app failed WCAG 2.1.1 Level A. The read view stays, because it
  carries the rendered bold, italic and underline, and it is now a real
  control: Tab reaches it, Enter or Space opens the editor, Escape
  leaves it, and it names itself after the paragraph it holds
  ("Paragraph 1 body"). The textarea carries the same name.
- Compliance failures render above the editor at every viewport width.
  The banner sat inside the preview aside, hidden below 1280 px, so a
  drafter on a laptop or a phone validated nothing and exported letters
  missing required header elements with nothing on screen saying so
  (SECNAV M-5216.5 2-3, 7-2.9). The mobile preview sheet receives the
  same issues. One copy announces, so a screen reader hears the failures
  once.
- The header save indicator reports the real state. `isDirty` and
  `lastSavedAt` were declared on the shell and read by its header, and
  no caller ever passed them, so the indicator read "Draft" forever. The
  page counts edits from the moment the initial load settles and records
  the count each Save Draft wrote: "Draft" before the first edit,
  "Unsaved changes" after it, and "Saved 14:31" after an explicit save.
  The autosaved working copy does not read as saved, because the drafter
  did not choose to keep it.

### Changed

- The compliance banner lives in
  `src/components/layout/ComplianceBanner.tsx`, shared by the shell and
  the preview sheet. `LivePreview` no longer takes `issues`, and the
  `PreviewIssue` type keeps its old import path.

## [0.5.1] - 2026-09-05

Standard-letter output correctness in the PDF. The DOCX emitter is not
touched and its golden file is unchanged.

### Fixed

- "Copy to:" lands on the second line below the signature line in the
  PDF. SECNAV M-5216.5 7-2.15.b reads "Type 'Copy to:' at the left
  margin on the second line below the signature line." The PDF put the
  label on the first line below, so the on-screen preview and the PDF
  export disagreed with the DOCX export, which has always pushed the
  blank line. Measured on the golden fixture letter, whose signature
  block ends with a "By direction" delegation line at y 201.4 pt: the
  label moved from y 187.6 to y 173.8, a gap of 13.8 pt before and
  27.6 pt after, which is two 12 point line heights. The two copy-to
  addressees moved with it, from y 173.8 and y 160.0 to y 160.0 and
  y 146.2. A first endorsement measures the same, 491.2 pt to 463.6 pt.
  In Courier the gap is 27.4 pt, one 13.6 pt text line plus one 13.8 pt
  spacer. A letter with no copy-to addressees is unchanged, and so is
  every line above the signature block in a letter with them.

### Changed

- The Courier paragraph branch and the Times branch which serves the
  formats carrying no indent spec declare `orphans={2} widows={2}`, the
  two-line floor the correspondence branch already declared. SECNAV
  M-5216.5 Fig 7-1 para 3.a: "Do not start a paragraph at the bottom of
  the page unless at least two lines of text will remain on that page
  and at least two lines of text will carry over to the next page." The
  Courier branch serves every Courier letter and every USMC directive.
  In `@react-pdf/renderer` 4.5.1 the layout engine falls back to two
  when the props are absent, so today's output does not move. The engine
  does read them: raising both to four moves the same split from nine
  lines and two lines to seven lines and four lines. Declaring the value
  states the rule where the branch renders and holds it if the engine
  default ever changes.

### Tests

- `tests/copy-to-spacing.test.ts` measures the copy-to gap in the PDF
  for the basic letter in Times and in Courier, for a first endorsement,
  for an MCO directive, and for a letter with no copy-to addressees. It
  also walks a page break one line at a time across the long final
  paragraph of a Courier letter and holds at least two lines on each
  side of every split.
- The basic-letter PDF golden file records the three moved lines and
  nothing else.

## [0.5.0] - 2026-09-05

Companion, part 2 of 2: the headless process. SemperScribe now runs
without a browser. A `companion/` directory at the repository root holds
an HTTP server and an MCP stdio server over one set of operations: list
the document types, describe the fields a type takes, validate an NLDP
package, and render it to PDF or DOCX. It is built for EDMS integration
and for agent callers, and the PDF it produces is byte-for-byte the
layout the browser pipeline produces, which a parity test against the
committed golden snapshot proves. Nothing in the directory reaches the
web application: it sits outside `src/`, so `next build` never bundles
it, and the initial-load JS is unchanged.

### Added

- `companion/handler.ts` holds the four operations as pure functions.
  `renderDocument` runs the same sequence the editor runs before a
  download: NLDP structure and integrity, the letter validators, the
  export sensitive-data gate, the SECNAV five page cap, and the same
  pipeline selection, official NAVMC form fills and the I-Type route
  included. Sensitive-data findings refuse the render with a 422 naming
  them until the caller sets `acknowledgeSensitive`, which is the
  headless form of the dialog the browser shows. A document type is
  rendered only in a format it declares in its own features.
- `companion/server.ts` serves `GET /health`, `GET /document-types`,
  `POST /validate`, and `POST /render` on `127.0.0.1:7719`. A render
  returns the file as the response body with its export filename in
  Content-Disposition, or a JSON path when `out` was given. Errors are
  one JSON shape with the status the failure warrants: 400, 413, 415,
  422, 504. No CORS headers are sent.
- `companion/mcp.ts` exposes `list_document_types`,
  `get_document_schema`, `validate_document`, and `render_document` over
  stdio with `@modelcontextprotocol/sdk`, tool inputs described in zod.
  A render answers with the written path when `out` was given, otherwise
  base64 with a warning once the file passes 256 KB.
- `companion/limits.ts` caps request bodies at two megabytes
  (`COMPANION_MAX_BODY`) and bounds each operation with a real forty five
  second timer race (`COMPANION_TIMEOUT_MS`).
- `companion/output.ts` writes a rendered file only under
  `COMPANION_OUT_DIR` and only where realpath puts it inside that
  directory. Traversal, absolute paths, planted symlinks, and symlinked
  subdirectories are refused. With the variable unset there are no writes.
- `companion/assets.ts` points the C.1 asset seam at `public/` on disk,
  so fonts, seals, and the official form blanks are read from the
  checkout rather than fetched from an origin the process does not have.
- Scripts `companion` and `companion:mcp`, both run with `tsx`.
- `docs/COMPANION.md`: every route with request and response examples,
  the MCP client configuration, the environment variables, the security
  posture, and the list of what the companion does not do.
- Sixty tests in six files under `tests/companion/`, all under the plain Node
  environment: the handler operations, the limits, output confinement,
  the HTTP routes against a real listener on an ephemeral port, the MCP
  server spawned over stdio with the SDK's own client, and the golden
  parity check.

### Changed

- `@modelcontextprotocol/sdk` added as a production dependency and `tsx`
  as a development dependency. Audit is clean in both trees.

## [0.4.8] - 2026-09-05

Companion, part 1 of 2: the asset seam. Every file the export pipelines
read from `public/` (fonts, seals, form blanks, NAVMC template pages) now
goes through one module, `src/lib/assets.ts`, so a Node process can point
the pipelines at a directory on disk. This is the precondition for the
headless HTTP and MCP companion (part 2) which serves EDMS and other
integrations without a browser. No user-visible change in the app.

### Changed

- `src/lib/assets.ts` (new) owns asset access: `loadAssetBytes` and
  `loadOptionalAssetBytes` for byte consumers, `resolveAssetPath` for
  path consumers, and `registerAssetLoader` and
  `registerAssetPathResolver` to replace the same-origin fetch under Node.
  With nothing registered, the browser behaviour is unchanged.
- Font registration, the letterhead seals, the NAVMC 10274, 118(11), and
  10922 template loaders, the XFA and AcroForm official-form exports, and
  the I-Type DOCX cover seal read through the seam. The seal module's
  private loader hook is replaced by the shared one.
- `officialFormAsset(type)` returns the blank's path relative to
  `public/`; `officialFormPath` is unchanged for URL consumers.
- The test suite registers the disk loader once in `tests/setup.ts` and
  the fourteen per-file font mocks are gone with the mock module.

### Fixed

- The I-Type DOCX cover seal was fetched from `/USMC.png` without the
  deployment base path, so on GitHub Pages it silently rendered without
  the seal. It now resolves under the base path like every other asset.

### Added

- `tests/node-render.test.ts` runs under the plain Node environment (no
  window, no document) and renders the fixture letter to PDF and DOCX,
  the I-Type cover with its seal, and both official-form fills from disk.
  A hidden browser dependency in a pipeline fails here before it fails in
  the companion.
- `tests/assets.test.ts` pins the seam contract: leading-slash tolerance,
  fetch fallback under the base path, error text, and the optional loader.

## [0.4.7] - 2026-09-05

Security review. `npm audit` reports zero advisories in both trees and
CodeQL reports no alerts on the code it scans. The changes below close
the gaps the review found in the inputs the app accepts and in the
supply chain around the build. No user-visible change.

### Changed

- Share links are shape-checked before anything reaches the editor. A
  `?share=` link is attacker-constructable and an `#es=` payload is only
  as trustworthy as the password holder; both now pass through a zod
  schema which requires every field the app iterates or indexes to be
  the type it expects. A failing payload is reported as damaged.
- Every third-party GitHub Action is pinned to a full commit SHA with
  its version noted, and a test keeps it that way, along with declared
  permissions on every workflow and no `pull_request_target`.
- Dependabot files weekly grouped updates for npm (minor and patch, with
  the two deliberate exact pins excluded) and for GitHub Actions.
- CI and the documented minimum move to Node.js 22. Node 20 reached end
  of life in April 2026 and the runner had started warning on it.
- `SECURITY.md` no longer cites the two postcss findings which the 0.2.0
  lockfile refresh cleared.

## [0.4.6] - 2026-09-05

Editor commit timing. No change to any document's content.

### Fixed

- Leaving a field or a paragraph editor now commits its text to the
  document at once. Both editors debounce their commit by 500 ms while
  typing; before this, an export or save issued inside that window read
  the previous text. Seen as a CI failure (run 149) where a fast runner
  exported a letter with an empty body, and reproducible by a user who
  types and exports within half a second.

## [0.4.5] - 2026-09-05

Phases B.5 and B.6 of `docs/HARDENING_PLAN_2026-09.md`: the military
dictionary on demand, and the bundle budgets re-measured. No
user-visible change beyond timing. First-load JavaScript drops from
2,655,337 B to 2,553,227 B.

### Changed

- `validateAcronyms` takes the military dictionary as an optional
  argument instead of importing the 148 KB table. Detection is
  unchanged without it; the dictionary only adds the suggested
  expansion to each warning. `runLetterValidators` accepts it through
  a new options argument.
- The page fetches the dictionary once there is body text to scan,
  through `useMilitaryDictionary(enabled)`, and the compliance issues
  re-derive when it arrives. The proofread report and the export gate
  run without it and list the same acronyms, unsuggested.
- Deploy's initial-load budget lowered to 2,810,000 B. The total budget
  stays at 7,490,000 B against 6,887,587 B measured.
- The smoke test's first-load marker check now covers the dictionary
  alongside pdf-lib and jszip.

## [0.4.4] - 2026-09-05

Phase B.4 of `docs/HARDENING_PLAN_2026-09.md`: pdf-lib out of the
initial load. No user-visible change. First-load JavaScript drops from
3,139,817 B to 2,655,337 B.

### Changed

- The enclosure row model, the file reader and the merge schedule live
  in `src/lib/enclosure-rows.ts`, which has no pdf-lib dependency. The
  page and the Enclosures section import that module; the pdf-lib merge
  in `enclosure-attachments.ts` is loaded on demand at export time, as
  it already was at its three call sites.
- jszip loads with the first batch run instead of with the page.
- Deploy's initial-load budget lowered to 2,920,000 B (measured plus
  ten percent). The total budget is unchanged.
- The smoke test asserts that no chunk referenced by `index.html`
  carries pdf-lib or jszip, and that both still exist in a lazy chunk.

## [0.4.3] - 2026-09-05

Phases A.5 and A.6 of `docs/HARDENING_PLAN_2026-09.md`: the dependency
warnings and the memoization warnings. No user-visible change. Lint
warnings 14 to 0.

### Changed

- New `useLatestRef` hook (`src/hooks/useLatestRef.ts`): a ref holding
  the value from the latest commit, for effects which keep a fixed
  schedule but read current props. AMHSEditor uses it so the DTG is
  generated once at first load and never refilled under the user's
  cursor when the field is cleared or the callback prop changes.
- `getUiCitation` and `validateParagraphNumbering` are pure module
  functions exported from `src/hooks/useParagraphs.ts`; the hook still
  returns them under the same names. With them out of the closure the
  React Compiler compiles the hook, which removes the five memoization
  warnings as well.
- `templateMatches` is the pure, exported filter behind `useTemplates`.
- ITypePreview memoises its Components Affected row source so the
  cover and overflow lists key on a stable input.
- page.tsx lists the two dependencies its callbacks already read.

### Removed

- DistributionSection's initialise-if-undefined mount effect. Its only
  parent always passes a distribution object, so it never ran.

## [0.4.2] - 2026-09-05

Phase A.4 of `docs/HARDENING_PLAN_2026-09.md`: async loads and one-time
initialisation. No user-visible change. Lint warnings 24 to 14, and the
`set-state-in-effect` rule reaches zero.

### Changed

- New `useSyncedUpdate` in `src/hooks/useSyncedState.ts`: runs a callback
  during the render in which a source value changes, for state the
  component owns but a single `useSyncedState` cannot hold. Used for
  today's date (applied on the first client render, gated by
  `useHydrated` so the prerendered markup still matches), the profile
  defaults once the profile loads, the reports-to-admin-subsection sync,
  and the legacy level 0 paragraph migration.
- `useShareLinkLoader` reads the inbound link (EDMS handoff, encrypted
  fragment, legacy share param, in that order) once on the first client
  render. The EDMS latch, callback and hash clear stay in an effect
  which runs once per link.
- `useSpellCheck` clears its issue list in the render where the text
  empties or the check is disabled, and keeps the previous list while
  text is edited until the debounced check replaces it, as before.
- `useVoiceInput` creates one speech recogniser on the first mic press
  and reads the latest paragraphs and update callback through refs. The
  previous version created a recogniser at mount and another each time
  the update callback changed identity.
- Page 11 remarks: the template list loads from the button which opens
  the picker instead of an effect watching the open flag. A failed load
  still toasts and retries on the next open.
- The smoke test asserts the exported letter carries the run date in
  navy format, so a build-time date baked into the export fails CI.

### Removed

- A write-only EDMS context state in `page.tsx` whose value was never
  read.

## [0.4.1] - 2026-09-05

Phase A.3 of `docs/HARDENING_PLAN_2026-09.md`: state reset when an input
changes. No user-visible change. Lint warnings 31 to 24.

### Changed

- PageCountIndicator, DocumentImportModal and RevisionCompareDialog reset
  their local state during render through `useSyncedState`, keyed on the
  preview URL, the parse result and the dialog phase, instead of in an
  effect after the first paint. The revision dialog keeps its
  two-most-recent default once per open and re-arms it on close.
- ShareLinkDialog and GunnyBotSettings derive the EDMS lock and the saved
  proxy URL from `useHydrated`, so the first client render already shows
  the locked state. The GunnyBot mount effect now holds only the store
  side effects (provider, model, key presence) and no local state.
- SignaturePlacementModal is a wrapper plus a body. The body is remounted
  by key on every open and whenever the last letter page changes while
  open, so page, boxes and selection start fresh without an effect. The
  preview object URL is created once per blob in the wrapper and revoked
  when the blob changes or the modal unmounts.

### Added

- Component tests for all six dialogs and indicators above
  (`tests/components/*-dialog.test.tsx`, `page-count-indicator`,
  `signature-placement-modal`) plus an EDMS case for GunnyBotSettings.

## [0.4.0] - 2026-09-05

Phase B.1 of `docs/HARDENING_PLAN_2026-09.md`: the letterhead seals leave
the JavaScript bundle. Same pixels, same PDF and DOCX output.

### Changed

- The DoD and Navy seals are static files under `public/seals/`,
  byte-identical to the base64 data they replace, fetched on first use and
  cached (`src/lib/seal-assets.ts`). The PDF path still receives a data
  URL and the DOCX path an ArrayBuffer, both from one shared byte load per
  seal. The service worker serves them under its network-first stable-asset
  rule, so offline export keeps working after the first load.
- Total JavaScript shipped: 10,654,691 B to 6,809,010 B. Initial load is
  unchanged at 3,138,848 B. The seal transfer itself shrinks from 3.85 MB
  of base64 text to 2.9 MB of PNG, decoded once by the browser.
- Deploy's total-JS budget lowered to 7,490,000 B (measured plus ten
  percent). The initial-load budget is unchanged.
- The smoke test now asserts the exported letter carries an image
  XObject, so a broken seal fetch fails CI as a missing image and as a
  same-origin 4xx.

### Removed

- `src/lib/dod-seal-data.ts`, the 3.85 MB base64 module.

## [0.3.4] - 2026-09-05

Phase B.3 of `docs/HARDENING_PLAN_2026-09.md`: dependency hygiene. No
runtime change; the bundler already tree-shook the removed packages.

### Removed

- `recharts`, `file-saver` (and `@types/file-saver`), and
  `embla-carousel-react` from the dependency tree. Nothing under `src/`
  imported them; the carousel component which used embla went in 0.3.2.

### Changed

- `autoprefixer`, `postcss`, `tailwindcss`, and `tailwindcss-animate` moved
  to devDependencies. They run at build time only. The production SBOM
  now lists 232 components instead of 340, so the supply-chain surface
  reported to reviewers matches what the app ships.

## [0.3.3] - 2026-09-05

Phase A.7 of `docs/HARDENING_PLAN_2026-09.md`: the four image lint
warnings. Lint baseline 35 to 31. No runtime change.

### Changed

- The two `<img>` elements (header seal, I-type seal preview) carry a
  documented `no-img-element` disable: the export runs with
  `images.unoptimized`, so `next/image` would render the same element with
  no optimisation.
- `jsx-a11y/alt-text` is switched off for `src/components/pdf/**`: it
  matched @react-pdf's `Image` drawing primitive by name, which has no alt
  prop. The PDFs are untagged either way (SECTION_508_FINDINGS F1).

## [0.3.2] - 2026-09-05

Phase A.2 of `docs/HARDENING_PLAN_2026-09.md`: mount and media flags. No
user-visible change. Lint warnings 41 to 35.

### Changed

- New `useHydrated` hook (`src/hooks/useHydrated.ts`): false on the server
  and hydration render, true from the first client render, through
  `useSyncExternalStore`. Replaces the mounted-flag effect in ThemeToggle
  and gates the browser-only reads in DisclaimerModal (stored
  acknowledgement) and PlatformSettings (parked install prompt, standalone
  display mode), which now derive through `useSyncedState` and stay
  settable by their handlers.
- `useIsMobile` rewritten on `useSyncExternalStore` with a matchMedia
  subscription; same values, read during render.
- GuidanceDialog preselects the active document type through
  `useSyncedState` keyed on open state and type, instead of an effect.

### Removed

- `src/components/ui/carousel.tsx`, an unused shadcn component carrying
  one of the warnings. Nothing imported it.

## [0.3.1] - 2026-09-05

Phase A.1 of `docs/HARDENING_PLAN_2026-09.md`: derived state mirrored from
props. No user-visible change. Lint warnings 51 to 41.

### Changed

- New `useSyncedState` hook (`src/hooks/useSyncedState.ts`): local state
  which re-derives from a source value whenever the source changes
  identity, done during render rather than in a post-commit effect. Same
  observable behaviour as the `useEffect(() => setFlag(derive(source)))`
  pattern it replaces, minus the extra render and the first-paint flash.
- Ten effects replaced with it: the show/hide flag in ReferencesSection,
  ViaSection, CopyToSection, EnclosuresSection, ManualDistributionSection
  and ClosingBlockSection, and the visible-row count in the NAVMC 10922
  dependent and dissolution sections and the NAVMC 10132 offense and
  victim sections.
- Stateful component tests (`tests/components/list-sections-stateful.test.tsx`)
  pin the radio-and-list interplay in a parent holding real state, so the
  quirks of the old behaviour (clearing the only typed entry collapses the
  section, a form clear collapses a manually opened one) are kept on
  purpose.

## [0.3.0] - 2026-09-05

Phase 0 of `docs/HARDENING_PLAN_2026-09.md`: the safety net every later
refactor and bundle change runs behind.

### Added

- Browser smoke test on the built static export (`tests/e2e/smoke.spec.ts`,
  Playwright). Loads the app with zero console errors and zero same-origin
  4xx responses, types a basic letter and exports it as PDF and DOCX with
  the subject verified in both files, and exports an AA Form through the
  official NAVMC 10274 form path. Runs in CI after the build.
- Lint ratchet (`scripts/lint-ratchet.mjs`, `.lint-baseline.json`). CI
  fails when any rule's warning count rises above the committed baseline.
- Coverage floor (`npm run test:coverage`) with thresholds in
  `vitest.config.ts` set just below the measured baseline.
- Bundle report (`scripts/bundle-report.mjs`) splitting initial-load from
  lazy JavaScript. Deploy enforces both an initial-load and a total budget.
- Forty component tests pinning the show/hide and row-collapse behaviour
  of the nine sections Phase A.1 will refactor.

### Fixed

- The header seal requested `/logo.png` at the origin root on first paint
  and only corrected the path in an effect, a live 404 on GitHub Pages.
  The base path is now inlined at build time so the first request is
  right. Caught by the new smoke test. One lint warning fewer.

## [0.2.0] - 2026-09-05

First versioned release. Baseline established by the DonDocs comparison audit
in `docs/DONDOCS_COMPARISON_2026-09-05.md`.

### Added

- Pre-export sensitive-data check. Every PDF, DOCX, official-form, and batch
  ZIP download scans for SSN and EDIPI patterns and PHI keyword clusters and
  prompts for acknowledgement before the file is written
  (`src/lib/export-gate.ts`, `src/components/ExportScanGate.tsx`).
- Versioning. `CHANGELOG.md`, semantic version in `package.json`, a release
  workflow creating a GitHub release on version bump, and the running
  version shown in the app's Privacy and Security Notice.
- CI gates. `npm audit --omit=dev --audit-level=high` on every test run.
  Deploy now waits on a validated SBOM, asserts no test file reaches the
  static export, and enforces a bundle-size budget on `out/_next/static`.

### Changed

- README now states the GunnyBot data flow next to the local-first claim
  instead of only in `SECURITY.md`, corrects the document-type count to 27,
  and replaces the stale zero-vulnerability claim with the CI audit gate.
- `docs/COMPLIANCE.md` no longer cites git tags lost in the 2026-07-15
  history reset.
- `docs/README.md` rewritten as an index. Package name is now `semperscribe`.
- `tests/golden/page-parity.test.ts` skips with a loud message when
  LibreOffice is absent outside CI. On CI, or when `SOFFICE_PATH` is set, a
  missing binary still fails. When `soffice` runs but writes no PDF (Writer
  module not installed), the failure now quotes the converter's output
  instead of a bare file-not-found.

### Fixed

- One high-severity advisory (browserslist) and two lower advisories in the
  production dependency tree, via lockfile refresh.
- Two unused eslint-disable directives.

## [0.1.0] - 2026-07-15

Unversioned baseline at the start of the DonDocs parity program. See
`docs/DONDOCS_PARITY_PLAN.md` and `docs/USER_DRIVEN_ROADMAP.md` for the
feature history before this changelog existed.
