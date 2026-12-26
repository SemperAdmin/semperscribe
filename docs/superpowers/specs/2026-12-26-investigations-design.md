# Investigations: letters and IO report builder (design spec)

**Date:** 2026-12-26
**Status:** Approved by the owner, 26 Dec 2026. No code written.
**Plans:** [PR 1, letters](../plans/2026-12-26-investigation-letters.md); [PR 2, report](../plans/2026-12-26-investigation-report.md)
**Type:** Architectural (new document type, new sidebar group, letter engine extension).

## 1. Purpose

Help a Marine Corps command run a JAGMAN preliminary inquiry (PI) or command
investigation, and help the investigating officer (IO) write a correctly
formatted report.

**In scope:** preliminary inquiries and command investigations, with a line of
duty (LOD) option.

**Out of scope:** litigation-report investigations (0210: supervised by a judge
advocate, privileged, no IO opinions), courts and boards of inquiry (governed by
JAGINST 5830.1), R.C.M. 303 inquiries, and tracking or routing investigations.

### Owner decisions

| Decision | Ruling |
|---|---|
| Where the category appears | Sidebar and Browse Templates |
| Where the letters live | Existing types: appointments under Standard Letter, endorsements under Endorsement |
| Report format | Start from the JAGMAN baseline, then develop our own layout so the formatting is correct |
| Same-page endorsement | Not used for any report. Used for extension requests |
| Citing enclosures | A button on each paragraph adds enclosures, formats the citation and updates the enclosure list |

## 2. Sources

| Source | Used for | Status |
|---|---|---|
| JAGINST 5800.7G CH-1 (14 Feb 22), Chapter II and Appendix A-2 | All content rules | Read from the owner's copy |
| JAGINST 5800.7G CH-2 (1 Dec 23) | Currency | Current change. An unofficial change history lists only Chapter I and Appendix A-1 as revised. **Not confirmed officially** |
| MCO 5800.16 Vol 11 (8 Aug 18), 0103 and 0105 | SJA and LSST roles | Read. Cites the superseded 5800.7F, so never copy its JAGMAN citation |
| SECNAV M-5216.5 | Letter format | Already implemented in the app |

Printed documents cite `JAGINST 5800.7G`, matching how the app cites it elsewhere.

## 3. Letters

Six published templates in a new `src/lib/templates/investigations.ts`, all
SSIC 5830. They use existing document types and need no new letter format.

| Template | Type | Basis |
|---|---|---|
| Preliminary Inquiry Appointment | `basic` | 0203c. No JAGMAN sample, so written from the section text |
| Command Investigation Convening Order | `basic` | A-2-d and 0206c |
| Preliminary Inquiry Report | `basic` | A-2-c |
| Preliminary Inquiry Endorsement | `endorsement`, new-page | A-2-c endorsement block, 0204d(1) |
| Convening Authority Endorsement | `endorsement`, new-page | 0209f and 0209g(6). No JAGMAN sample |
| Investigation Extension Request | `endorsement`, same-page | 0206d(3). No JAGMAN sample |

A-2-c prints its endorsement on the report. By owner decision ours is a separate
new-page endorsement, with the "Concur / Other" lines as paragraph text.

The extension request is one page with two signers: the IO's request, and the
CA's approval or disapproval below it. The app's same-page type already holds
both halves.

### 3.1 Required content

**PI appointment:** purpose and scope; written report in the A-2-c format; due
date (normally three calendar days after the commander learned of the incident,
0203e); preserve evidence (0203c); consult a judge advocate; stop and report if
criminal misconduct is suspected.

**Extension request:** the convening order and current due date, the reason, work
completed and remaining, and the requested date. The endorsement approves or
disapproves and states the new date. JAGMAN does not require extensions in
writing, but the preliminary statement or endorsement must record them
(0206d(3)). In death cases the next reviewing authority must be coordinated with
(0225e), so the template carries a deletable paragraph for that.

**Convening order:** the A-2-d text, plus these 0206c items the sample omits:
- findings that explain who, what, where, when, how and why
- opinions and recommendations, as a paragraph the drafter can delete
- Privacy Act, HIPAA, Article 31 and section 0212 compliance
- coordination with NCIS, with conflicts reported to the convening authority (CA)
- the command SJA as legal advice contact
- the due date, normally within 30 calendar days. In death cases, normally 20
  days from the death or its discovery (0225e)

**CA endorsement:** action on findings, opinions and recommendations; corrective
action and timeline; punitive or nonpunitive action statement; location of
original evidence with the custodian's name and telephone number; LOD paragraph
when applicable; forwarding to the GCMCA. The LOD paragraph has two versions:
- **Injury or disease:** the CA states the determination (0223a). If it may be
  adverse, the member first gets notice and up to 10 calendar days to respond,
  and the endorsement records the response or its absence.
- **Death:** the CA states a recommendation only. The GCMCA with an assigned
  judge advocate makes the determination in writing (0229d).

Text added beyond a JAGMAN sample is marked in code comments with its section
number. Template descriptions say when no sample exists. Names and units are
sample placeholders.

## 4. Investigation Report document type

Type id `investigation-report`, name "Investigation Report".

### 4.1 Report format

This is the app's own layout. The baseline is A-2-e; the letter format rules
come from SECNAV M-5216.5.

1. Letterhead, SSIC 5830, originator code, date, From, To, Subj, Ref, Encl.
2. Centered section headings, in this order: **Preliminary Statement**,
   **Findings of Fact**, **Opinions**, **Recommendations**.
3. Numbering restarts at 1 in each section.
4. Citations end the paragraph they support: `[Encls (2), (3)]`, `[Encl (4)]`,
   `[FF (1), (6)]`.
5. A heading never sits alone at the bottom of a page.
6. IO signature block. Subject and page number continue on later pages, as in
   any naval letter.

Differences from A-2-e, all deliberate:
- A reference line citing JAGMAN Chapter II is added.
- The sample's instructional notes appear as on-screen help and never print.
- An empty Recommendations section is omitted, heading included.

### 4.2 Data model

Stored in `formData.investigationReport`, so autosave, the document library and
`.nldp` files carry it.

```
InvestigationReport {
  incidentType: 'general' | 'line-of-duty'   // deathCase also offers the LOD step
  deathCase: boolean
  recommendationsRequested: boolean
  preliminaryStatement: { id, text, enclosureIds[] }[]
  enclosures: { id, title, kind }[]        // kept in cited order; position gives the number
  findings: { id, text, enclosureIds[] }[]
  opinions: { id, text, findingIds[] }[]
  recommendations: { id, text }[]
  lineOfDuty?: { determination, findingIds[] }
  checklist: { [itemId]: 'done' | 'not-applicable' }
}
kind = 'appointing-order' | 'statement' | 'document' | 'photo' | 'physical' | 'other'
```

- **Links use ids. Numbers are computed at render time and never stored.**
- The report owns its enclosure list. The page's enclosure rows, which hold file
  attachments, are matched to it by position. This matters because `.nldp`
  import gives rows new keys.
- Deleting a linked enclosure or finding asks first, names what cites it, then
  removes those links.

### 4.3 Editor

One guided form, in the order an IO works:

1. **Setup:** incident type, death case, whether recommendations were requested.
2. **Header:** the standard letter fields.
3. **Preliminary statement:** prompts drawn from 0208c and A-2-e (nature of the
   investigation, judge advocate consulted, extensions, difficulties, NCIS
   referral, location of original evidence).
4. **Findings of fact:** text plus **Add enclosures** (4.3.1).
5. **Opinions:** text plus **Add findings**, which works the same way.
6. **Enclosures:** the full list in number order, showing which paragraphs cite
   each one. Rename, attach a file, or delete here.
7. **Recommendations:** shown only when requested (0208f).
8. **Line of duty:** see 4.4.
9. **Interview forms:** see section 5.

#### 4.3.1 The Add enclosures button

Every preliminary statement paragraph and every finding has the button. It opens
a picker where the IO can:
- tick one or more enclosures already on the list, or
- add a new one in place: title, kind, and an optional file (PDF, JPG or PNG).

On confirm, in one step that a single undo reverses:
1. The citation appears at the end of the paragraph, correctly formatted:
   `[Encl (2)]` for one, `[Encls (2), (4)]` for several, in number order.
2. New enclosures join the report's enclosure list and the letter's Encl block.
3. Enclosures are put in the order they are first cited (0208g(1)). Enclosure (1)
   stays the appointing order, and uncited enclosures go last.
4. Every other citation renumbers to match, and attached files move with their
   enclosure.

The citation shows as a chip beside the text, not as typed characters, so it
cannot be mistyped or go stale. Opening the picker again, or removing a chip,
changes it. If renumbering changed other citations, a short notice says so.

If the IO types a citation by hand, such as "encl (3)", a warning suggests using
the button because typed numbers do not renumber.

### 4.4 Line of duty

The IO picks one of the three combinations 0217b allows. It prints as an opinion
with its own findings links. The A-2-k items appear as a checklist that never
prints. Help text states that adverse findings need clear and convincing
evidence (0214). It also states that the IO gives an opinion, not the
determination, and that in death cases the GCMCA decides (0229d).

### 4.5 Rendering

The structured report is projected into the existing letter engine, which gives
PDF and Word output from one source.

- New pure module `src/lib/investigation-report.ts`: numbering, citations and
  `projectReport()`, which returns paragraphs and enclosure titles.
- `ParagraphData` gains an optional `section` field. Numbering restarts when
  `section` changes, and both renderers print the heading at that point.
- Projection happens at the shared PDF and Word entry points, so preview,
  export, companion and package assembly agree.
- Documents without `section` must render exactly as they do today.

## 5. Interview forms

Generated from the report editor as PDFs, one per person interviewed:

- **Privacy Act statement (A-2-h).** The IO picks the authorities, purposes and
  disclosure statement that apply.
- **Injury statement warning (A-2-j).** Offered when incident type is line of
  duty (0212c).

Wording is extracted verbatim from the instruction by script, following the
existing Appendix A-1 process, with the source edition recorded. Bracketed
choices and blanks are the only editable parts. Interviewee details are used to
produce the PDF and are not saved.

## 6. Checks

Added to the existing validators. None blocks export, so a draft always prints.

| Severity | Check | Basis |
|---|---|---|
| fail | A finding cites no enclosure | 0208d |
| fail | An opinion cites no finding | 0208e |
| fail | Enclosure (1) is not the appointing order | 0208g(1) |
| fail | Recommendations present but not requested | 0208f |
| fail | LOD selected with no determination | 0217b |
| warn | A finding appears to state more than one fact | 0208d |
| warn | An enclosure is never cited | 0208g(1) |
| warn | An enclosure or finding number is typed by hand | Typed numbers do not renumber |
| warn | Enclosure title suggests an NCIS report of investigation, polygraph material, safety-investigation statement or nonpunitive letter | 0207d, 0208g(2), 0209f |
| warn | Death case with no LOD opinion | 0212b |
| warn | Text mentions refusal of a polygraph | 0208g(2) |
| warn | Text contains a Social Security number pattern | 0207e |
| warn | Preliminary statement is empty | 0208c |

Text matching can misfire, so those checks stay warnings and say what to verify.

## 7. Finding it in the app

- **Sidebar:** new accordion group **Investigations** after Technical
  Publication, containing Investigation Report. Existing groups keep their order.
  `document-groups.ts` changes with it, as the drift test requires.
- **Browse Templates:** index rows gain an optional `category`. An Investigations
  filter shows the six letters and a starter report whatever document type is
  open. The letters also appear under their own types.
- **Report editor:** a link opens Browse Templates with that filter on.
- Recorded how-to videos will not show the new group.

## 8. Privacy

Reports hold names, medical facts and statements. Data stays where the app
already keeps documents. Nothing new is sent off the device. The editor reminds
the IO to include only the personal information needed (0207e) and to set
markings in the existing Classification section. No marking is preset.
Retired FOUO wording is never generated.

## 9. Testing

- Existing PDF and Word golden tests pass with no snapshot changes.
- Unit tests: numbering, citation text, automatic ordering, delete, projection,
  each check.
- Add enclosures: one, several, new with a file, removal, undo, and a new
  enclosure cited earlier than existing ones, with files staying attached to the
  right enclosure.
- PDF and Word show the same numbers and citations for the same report.
- Save, reload and `.nldp` round trips keep every link and file attachment.
- Appendix text matches the extracted source.
- Template tests: published files match code, sample identities, JAGMAN citations.
- Page-break test for section headings.
- Manual check of a long report in the running app, in PDF and Word.

## 10. Delivery

1. **PR 1:** six letters, `category` and the Browse Templates filter.
2. **PR 2:** report type, sidebar group, engine extension, checks, interview forms.

The sidebar group waits for PR 2 because its only item is the report.

## 11. Before release

- Confirm officially that CH-2 left Chapter II and Appendix A-2 unchanged.
- Judge advocate review of the three templates with no JAGMAN sample, the added
  convening order text, and the report layout.

## 12. Possible later work

Required-facts checklists for other incidents (motor vehicle A-2-u, firearm
A-2-x, fire A-2-s, funds or property A-2-v), litigation reports, and a
convening order amendment letter.
